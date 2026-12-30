import fs from 'node:fs';
import path from 'node:path';
import { synthesizeSpeech } from './ai/geminiTtsService.ts';
import { getWavDurationSeconds, processAudioWithFfmpeg } from './audio.ts';
import { db, logActivity, STORAGE_AUDIO_DIR } from './db.ts';
import { resolveSafePath, safeId } from './security.ts';
import { addCredits } from './services/creditService.ts';

interface QueueJobPayload {
  audioId: string;
  userId: string;
  voiceKey: string;
  voiceKeyRef: string;
  voiceId: string | null;
  userVoiceId: string | null;
  text: string;
  speakingStyle: string;
  speakingSpeed: number;
  pitchMode: 'low' | 'normal' | 'high';
  languageCode: string;
  modelId: string;
  outputFormat: 'wav' | 'mp3';
  creditsCharged: number;
}

const pendingQueue: QueueJobPayload[] = [];
let activeWorkers = 0;
const MAX_CONCURRENCY = 2;

export function enqueueTtsJob(job: QueueJobPayload): void {
  pendingQueue.push(job);
  drainQueue();
}

function drainQueue(): void {
  while (activeWorkers < MAX_CONCURRENCY && pendingQueue.length > 0) {
    const job = pendingQueue.shift();
    if (!job) break;
    activeWorkers += 1;
    processJob(job)
      .catch((err) => {
        console.error('[TTS Queue] Unhandled error:', err);
      })
      .finally(() => {
        activeWorkers -= 1;
        drainQueue();
      });
  }
}

function recordVoiceUsage(params: {
  userId: string;
  voiceKeyRef: string;
  voiceId: string | null;
  userVoiceId: string | null;
}): void {
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM user_voice_usage WHERE user_id = ? AND voice_key_ref = ?')
    .get(params.userId, params.voiceKeyRef) as { id: string } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE user_voice_usage
      SET use_count = use_count + 1, last_used_at = ?, voice_id = COALESCE(?, voice_id), user_voice_id = COALESCE(?, user_voice_id)
      WHERE id = ?
    `).run(now, params.voiceId, params.userVoiceId, existing.id);
  } else {
    db.prepare(`
      INSERT INTO user_voice_usage (id, user_id, voice_key_ref, voice_id, user_voice_id, use_count, is_favorite, last_used_at)
      VALUES (?, ?, ?, ?, ?, 1, 0, ?)
    `).run(safeId('uvu'), params.userId, params.voiceKeyRef, params.voiceId, params.userVoiceId, now);
  }
}

async function processJob(job: QueueJobPayload): Promise<void> {
  const nowStart = new Date().toISOString();
  db.prepare(`UPDATE generated_audios SET status = 'processing', updated_at = ? WHERE id = ?`).run(
    nowStart,
    job.audioId
  );

  const userDirRel = job.userId;
  const userDirAbs = resolveSafePath(STORAGE_AUDIO_DIR, userDirRel);
  fs.mkdirSync(userDirAbs, { recursive: true });

  const rawWavRel = path.join(userDirRel, `${job.audioId}_raw.wav`);
  const rawWavAbs = resolveSafePath(STORAGE_AUDIO_DIR, rawWavRel);

  const finalExt = job.outputFormat === 'mp3' ? 'mp3' : 'wav';
  const finalRel = path.join(userDirRel, `${job.audioId}.${finalExt}`);
  const finalAbs = resolveSafePath(STORAGE_AUDIO_DIR, finalRel);

  try {
    const result = await synthesizeSpeech({
      text: job.text,
      voiceKey: job.voiceKey,
      style: job.speakingStyle,
      pitchMode: job.pitchMode,
      languageCode: job.languageCode,
      modelId: job.modelId,
      userId: job.userId,
      generatedAudioId: job.audioId,
      operation: 'tts_generate',
    });

    fs.writeFileSync(rawWavAbs, result.wavBuffer);

    let fileSize = result.wavBuffer.length;
    let durationSeconds = getWavDurationSeconds(result.wavBuffer);
    const needsFfmpeg = Math.abs(job.speakingSpeed - 1.0) > 0.01 || job.outputFormat === 'mp3';

    if (needsFfmpeg) {
      const processed = await processAudioWithFfmpeg({
        inputPath: rawWavAbs,
        outputPath: finalAbs,
        speed: job.speakingSpeed,
        format: job.outputFormat,
      });
      fileSize = processed.fileSize;
      durationSeconds = processed.durationSeconds;
      if (fs.existsSync(rawWavAbs)) fs.unlinkSync(rawWavAbs);
    } else {
      fs.renameSync(rawWavAbs, finalAbs);
    }

    const doneAt = new Date().toISOString();
    db.prepare(`
      UPDATE generated_audios
      SET status = 'completed', file_path = ?, file_size = ?, duration_seconds = ?, output_format = ?, error_message = NULL, updated_at = ?
      WHERE id = ?
    `).run(finalRel, fileSize, durationSeconds, finalExt, doneAt, job.audioId);

    recordVoiceUsage({
      userId: job.userId,
      voiceKeyRef: job.voiceKeyRef,
      voiceId: job.voiceId,
      userVoiceId: job.userVoiceId,
    });

    logActivity({
      userId: job.userId,
      actorRole: 'user',
      action: 'tts.completed',
      targetType: 'generated_audio',
      targetId: job.audioId,
      summary: `Audio berhasil dibuat (${job.text.length} karakter, ${finalExt.toUpperCase()}).`,
    });
  } catch (err) {
    if (fs.existsSync(rawWavAbs)) {
      try { fs.unlinkSync(rawWavAbs); } catch { /* ignore */ }
    }
    if (fs.existsSync(finalAbs)) {
      try { fs.unlinkSync(finalAbs); } catch { /* ignore */ }
    }

    const message = err instanceof Error ? err.message : 'Gagal membuat audio.';
    const failedAt = new Date().toISOString();

    db.prepare(`
      UPDATE generated_audios
      SET status = 'failed', error_message = ?, updated_at = ?
      WHERE id = ?
    `).run(message, failedAt, job.audioId);

    // Refund credits atomically & idempotently
    try {
      addCredits({
        userId: job.userId,
        amount: job.creditsCharged,
        type: 'refund',
        referenceType: 'generated_audio',
        referenceId: job.audioId,
        idempotencyKey: `refund:${job.audioId}`,
        description: `Pengembalian kredit otomatis (gagal generate audio)`,
        createdBy: null,
      });
    } catch (refundErr) {
      console.error('[TTS Queue] Refund failed:', refundErr);
    }

    logActivity({
      userId: job.userId,
      actorRole: 'user',
      action: 'tts.failed',
      targetType: 'generated_audio',
      targetId: job.audioId,
      summary: `Pembuatan audio gagal, ${job.creditsCharged} kredit dikembalikan.`,
    });
  }
}

export function getQueueStatus() {
  return {
    activeWorkers,
    pendingCount: pendingQueue.length,
    maxConcurrency: MAX_CONCURRENCY,
  };
}
