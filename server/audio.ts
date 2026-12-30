import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export function getWavDurationSeconds(buffer: Buffer): number {
  if (buffer.length < 44) return 0;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    return 0;
  }
  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ' && offset + 8 + 16 <= buffer.length) {
      byteRate = buffer.readUInt32LE(offset + 8 + 8);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      break;
    }
    offset += 8 + chunkSize;
    if (chunkSize % 2 === 1) offset += 1;
  }

  if (byteRate <= 0 || dataSize <= 0) return 0;
  return Number((dataSize / byteRate).toFixed(2));
}

export function detectAudioMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WAVE') {
    return 'audio/wav';
  }
  if (buffer.toString('ascii', 0, 3) === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) {
    return 'audio/mpeg';
  }
  if (buffer.toString('ascii', 0, 4) === 'OggS') {
    return 'audio/ogg';
  }
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return 'audio/webm';
  }
  if (buffer.toString('ascii', 4, 8) === 'ftyp') {
    return 'audio/mp4';
  }
  return null;
}

export async function processAudioWithFfmpeg(params: {
  inputPath: string;
  outputPath: string;
  speed: number;
  format: 'wav' | 'mp3';
}): Promise<{ fileSize: number; durationSeconds: number }> {
  const safeSpeed = Math.max(0.7, Math.min(1.5, Number(params.speed) || 1.0));
  const args: string[] = ['-y', '-i', params.inputPath];

  if (Math.abs(safeSpeed - 1.0) > 0.01) {
    args.push('-filter:a', `atempo=${safeSpeed.toFixed(2)}`);
  }

  if (params.format === 'mp3') {
    args.push('-codec:a', 'libmp3lame', '-b:a', '128k', '-ar', '24000', '-ac', '1');
  } else {
    args.push('-codec:a', 'pcm_s16le', '-ar', '24000', '-ac', '1');
  }

  args.push(params.outputPath);

  await execFileAsync('ffmpeg', args, { timeout: 30000 });

  const stat = fs.statSync(params.outputPath);
  let durationSeconds = 0;
  if (params.format === 'wav') {
    durationSeconds = getWavDurationSeconds(fs.readFileSync(params.outputPath));
  } else {
    // Approximate MP3 128kbps duration fallback if wav not inspected
    durationSeconds = Number(((stat.size * 8) / 128000).toFixed(2));
  }

  return { fileSize: stat.size, durationSeconds };
}

export async function convertWavToMp3Buffer(wavPath: string, tmpMp3Path: string): Promise<Buffer> {
  await execFileAsync(
    'ffmpeg',
    ['-y', '-i', wavPath, '-codec:a', 'libmp3lame', '-b:a', '128k', '-ar', '24000', '-ac', '1', tmpMp3Path],
    { timeout: 30000 }
  );
  const buffer = fs.readFileSync(tmpMp3Path);
  fs.unlinkSync(tmpMp3Path);
  return buffer;
}
