import { GoogleGenAI } from '@google/genai';
import { db, getSetting } from '../db.ts';
import { safeId } from '../security.ts';

// Dedicated module-scope audioAi client configured on v1beta for Gemini 3.8 TTS
let audioAiClient: GoogleGenAI | null = null;
let cachedKeySignature = '';

let cooldownUntilMs = 0;
let lastProviderStatus: 'connected' | 'rate_limited' | 'invalid' | 'cooldown' | 'unconfigured' = 'unconfigured';
let lastErrorMessage: string | null = null;
let lastSuccessAt: string | null = null;

function getAudioClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    lastProviderStatus = 'unconfigured';
    return null;
  }
  const sig = `${apiKey.slice(0, 4)}:${apiKey.length}`;
  if (!audioAiClient || cachedKeySignature !== sig) {
    audioAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKeySignature = sig;
  }
  return audioAiClient;
}

export const SPEAKING_STYLE_INSTRUCTIONS: Record<string, string> = {
  Natural: 'Natural, conversational, clear and authentic Indonesian speech',
  Professional: 'Clear, polished, calm, professional broadcast presenter tone',
  Friendly: 'Warm, approachable, smiling, friendly conversational tone',
  Enthusiastic: 'Energetic, bright, expressive, upbeat and motivating delivery',
  Storytelling: 'Engaging narrator tone with natural pauses and emotional pacing',
  Advertisement: 'Crisp, persuasive, energetic commercial voiceover delivery',
  Formal: 'Measured, authoritative, respectful formal announcement tone',
  Dramatic: 'Deep, cinematic, emotionally resonant dramatic narration',
};

const PITCH_STYLE_HINTS: Record<string, string> = {
  low: 'slightly deeper and lower vocal register',
  normal: 'natural balanced pitch register',
  high: 'slightly brighter and higher vocal register',
};

export function getProviderHealth() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  const now = Date.now();
  const inCooldown = cooldownUntilMs > now;

  let status: string = lastProviderStatus;
  if (!configured) {
    status = 'unconfigured';
  } else if (inCooldown) {
    status = 'cooldown';
  } else if (lastProviderStatus === 'unconfigured') {
    status = 'connected';
  }

  return {
    provider: 'Google Gemini TTS',
    configured,
    status,
    inCooldown,
    cooldownRemainingSeconds: inCooldown ? Math.ceil((cooldownUntilMs - now) / 1000) : 0,
    lastSuccessAt,
    lastErrorMessage,
    models: [
      {
        id: 'gemini-3.8-flash-lite-tts',
        label: 'Gemini 3.8 Flash-Lite TTS',
        purpose: 'Utama · Cepat, hemat, cocok untuk narasi artikel, edukasi, dan layanan suara',
      },
      {
        id: 'gemini-3.8-flash-tts',
        label: 'Gemini 3.8 Flash TTS',
        purpose: 'Ekspresif · Voice Design persona kustom, dialog, dan intonasi mendalam',
      },
    ],
    capabilities: {
      nativeStyleDirection: true,
      nativeVoiceSelection: true,
      speedProcessing: 'server_ffmpeg_atempo',
      pitchControl: 'style_prompt_guidance',
      extendedVoiceLibrary: false,
      voiceReplication: false,
    },
  };
}

function logApiCall(params: {
  userId?: string | null;
  generatedAudioId?: string | null;
  modelId: string;
  operation: string;
  httpStatus: number | null;
  latencyMs: number;
  charactersProcessed: number;
  status: 'success' | 'error' | 'rate_limited' | 'cooldown';
  errorCode?: string | null;
  errorSummary?: string | null;
}): void {
  db.prepare(`
    INSERT INTO google_api_usage_logs (
      id, user_id, generated_audio_id, provider, model_id, operation,
      http_status, latency_ms, characters_processed, status, error_code, error_summary, created_at
    ) VALUES (?, ?, ?, 'google_gemini_tts', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    safeId('log'),
    params.userId ?? null,
    params.generatedAudioId ?? null,
    params.modelId,
    params.operation,
    params.httpStatus,
    params.latencyMs,
    params.charactersProcessed,
    params.status,
    params.errorCode ?? null,
    params.errorSummary ?? null,
    new Date().toISOString()
  );
}

function extractHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as Record<string, unknown>;
  if (typeof e.status === 'number') return e.status;
  if (typeof e.statusCode === 'number') return e.statusCode;
  if (typeof e.message === 'string') {
    const match = e.message.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (match) return Number(match[1]);
  }
  return null;
}

function toUserFriendlyError(httpStatus: number | null, rawMessage: string): string {
  if (httpStatus === 429) {
    return 'Layanan suara sedang mencapai batas permintaan sementara. Silakan tunggu beberapa saat lalu coba kembali.';
  }
  if (httpStatus === 401 || httpStatus === 403) {
    return 'Koneksi ke penyedia Google Gemini TTS ditolak atau izin API belum aktif. Hubungi administrator.';
  }
  if (httpStatus === 400) {
    return 'Permintaan audio tidak valid. Periksa kembali teks atau pengaturan suara yang dipilih.';
  }
  if (httpStatus && httpStatus >= 500) {
    return 'Server Google Gemini TTS sedang mengalami gangguan sementara. Silakan coba lagi sebentar lagi.';
  }
  if (/GEMINI_API_KEY|belum dikonfigurasi/i.test(rawMessage)) {
    return 'Layanan Google Gemini TTS belum dikonfigurasi pada server (Settings > Secrets).';
  }
  return 'Gagal memproses audio dengan layanan Google Gemini TTS. Silakan coba lagi.';
}

export interface SynthesizeSpeechInput {
  text: string;
  voiceKey: string;
  style: string;
  pitchMode: 'low' | 'normal' | 'high';
  languageCode: string;
  modelId: string;
  userId?: string | null;
  generatedAudioId?: string | null;
  operation?: string;
}

export async function synthesizeSpeech(input: SynthesizeSpeechInput): Promise<{
  wavBuffer: Buffer;
  modelId: string;
  latencyMs: number;
}> {
  const client = getAudioClient();
  if (!client) {
    throw new Error('Layanan Google Gemini TTS belum dikonfigurasi pada server (Settings > Secrets).');
  }

  const now = Date.now();
  if (cooldownUntilMs > now) {
    const remaining = Math.ceil((cooldownUntilMs - now) / 1000);
    logApiCall({
      userId: input.userId,
      generatedAudioId: input.generatedAudioId,
      modelId: input.modelId,
      operation: input.operation ?? 'tts_generate',
      httpStatus: 429,
      latencyMs: 0,
      charactersProcessed: input.text.length,
      status: 'cooldown',
      errorCode: 'COOLDOWN_ACTIVE',
      errorSummary: `Provider dalam masa cooldown (${remaining}s tersisa).`,
    });
    throw new Error(`Layanan suara sedang masa jeda pemulihan (${remaining} detik). Silakan coba sesaat lagi.`);
  }

  const validModel =
    input.modelId === 'gemini-3.8-flash-tts' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

  const baseStyle = SPEAKING_STYLE_INSTRUCTIONS[input.style] ?? SPEAKING_STYLE_INSTRUCTIONS.Natural;
  const pitchHint = PITCH_STYLE_HINTS[input.pitchMode] ?? PITCH_STYLE_HINTS.normal;
  const combinedStyle = `${baseStyle}, ${pitchHint}`;

  const autoRetry = getSetting('auto_retry_enabled', 'true') === 'true';
  const maxRetries = autoRetry ? Math.min(3, Math.max(0, Number(getSetting('max_retries', '2')) || 2)) : 0;
  const cooldownSeconds = Math.max(15, Math.min(300, Number(getSetting('cooldown_seconds', '60')) || 60));

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const started = Date.now();
    try {
      const interaction = await client.interactions.create({
        model: validModel,
        input: [
          {
            type: 'text',
            text: input.text,
            annotations: [
              {
                type: 'speech_metadata',
                style: combinedStyle,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: input.languageCode || 'id-ID',
              voice: input.voiceKey,
            },
          ],
        },
        store: false,
      });

      const latencyMs = Date.now() - started;
      const audioBase64 = interaction.output_audio?.data;
      if (!audioBase64) {
        throw new Error('Respons penyedia tidak mengandung data audio.');
      }

      const wavBuffer = Buffer.from(audioBase64, 'base64');
      lastProviderStatus = 'connected';
      lastErrorMessage = null;
      lastSuccessAt = new Date().toISOString();

      logApiCall({
        userId: input.userId,
        generatedAudioId: input.generatedAudioId,
        modelId: validModel,
        operation: input.operation ?? 'tts_generate',
        httpStatus: 200,
        latencyMs,
        charactersProcessed: input.text.length,
        status: 'success',
      });

      return { wavBuffer, modelId: validModel, latencyMs };
    } catch (err) {
      lastError = err;
      const latencyMs = Date.now() - started;
      const httpStatus = extractHttpStatus(err);
      const rawMessage = err instanceof Error ? err.message : 'Unknown error';
      // Redact any accidental key-like fragments from stored error summary
      const safeSummary = rawMessage.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]').slice(0, 260);

      if (httpStatus === 429) {
        cooldownUntilMs = Date.now() + cooldownSeconds * 1000;
        lastProviderStatus = 'rate_limited';
        lastErrorMessage = 'Batas permintaan sementara tercapai (HTTP 429).';
        logApiCall({
          userId: input.userId,
          generatedAudioId: input.generatedAudioId,
          modelId: validModel,
          operation: input.operation ?? 'tts_generate',
          httpStatus,
          latencyMs,
          charactersProcessed: input.text.length,
          status: 'rate_limited',
          errorCode: 'HTTP_429',
          errorSummary: safeSummary,
        });
        throw new Error(toUserFriendlyError(httpStatus, safeSummary));
      }

      if (httpStatus === 401 || httpStatus === 403) {
        lastProviderStatus = 'invalid';
        lastErrorMessage = `Akses API ditolak (HTTP ${httpStatus}).`;
        logApiCall({
          userId: input.userId,
          generatedAudioId: input.generatedAudioId,
          modelId: validModel,
          operation: input.operation ?? 'tts_generate',
          httpStatus,
          latencyMs,
          charactersProcessed: input.text.length,
          status: 'error',
          errorCode: `HTTP_${httpStatus}`,
          errorSummary: safeSummary,
        });
        throw new Error(toUserFriendlyError(httpStatus, safeSummary));
      }

      // Error 400 must NOT retry
      if (httpStatus === 400) {
        logApiCall({
          userId: input.userId,
          generatedAudioId: input.generatedAudioId,
          modelId: validModel,
          operation: input.operation ?? 'tts_generate',
          httpStatus,
          latencyMs,
          charactersProcessed: input.text.length,
          status: 'error',
          errorCode: 'HTTP_400',
          errorSummary: safeSummary,
        });
        throw new Error(toUserFriendlyError(httpStatus, safeSummary));
      }

      // Transient 5xx retry with exponential backoff
      if (httpStatus && httpStatus >= 500 && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
        continue;
      }

      lastErrorMessage = safeSummary;
      logApiCall({
        userId: input.userId,
        generatedAudioId: input.generatedAudioId,
        modelId: validModel,
        operation: input.operation ?? 'tts_generate',
        httpStatus,
        latencyMs,
        charactersProcessed: input.text.length,
        status: 'error',
        errorCode: httpStatus ? `HTTP_${httpStatus}` : 'TTS_ERROR',
        errorSummary: safeSummary,
      });
      throw new Error(toUserFriendlyError(httpStatus, safeSummary));
    }
  }

  throw new Error(
    toUserFriendlyError(extractHttpStatus(lastError), lastError instanceof Error ? lastError.message : '')
  );
}
