export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  walletBalance: number;
  totalUsed?: number;
  totalPurchased?: number;
}

export interface AppSettings {
  creditsPerChar: number;
  minCreditsPerGen: number;
  maxCharsPerGen: number;
  defaultModelId: string;
  voiceReplicationEnabled: boolean;
  extendedLibraryEnabled: boolean;
}

export interface SystemVoice {
  id: string;
  provider: string;
  voice_key: string;
  display_name: string;
  gender: 'female' | 'male';
  description: string;
  recommended_style: string;
  language_support: string;
  accent_note: string;
  model_compatibility: string;
  is_default: number;
  use_count: number;
  is_favorite: number;
  last_used_at: string | null;
}

export interface UserVoice {
  id: string;
  name: string;
  base_voice_id: string | null;
  base_voice_name?: string | null;
  base_voice_key?: string | null;
  gender: 'female' | 'male';
  description: string;
  speaking_style: string;
  speaking_speed: number;
  pitch_mode: 'low' | 'normal' | 'high';
  source_type: 'persona' | 'replication';
  status: 'active' | 'pending_provider' | 'unavailable' | 'deleted';
  reference_mime?: string | null;
  reference_size?: number;
  consent_owner_name?: string | null;
  consented_at?: string | null;
  use_count: number;
  is_favorite: number;
  last_used_at: string | null;
  created_at: string;
}

export interface VoicePreset {
  id: string;
  name: string;
  voice_id: string | null;
  user_voice_id: string | null;
  category: 'female' | 'male' | 'mine';
  speaking_style: string;
  speaking_speed: number;
  pitch_mode: 'low' | 'normal' | 'high';
  model_id: string;
  system_voice_name?: string | null;
  user_voice_name?: string | null;
  last_used_at: string | null;
  created_at: string;
}

export interface StudioConfig {
  category: 'female' | 'male' | 'mine';
  voiceId: string | null;
  userVoiceId: string | null;
  voiceName: string;
  speakingStyle: string;
  speakingSpeed: number;
  pitchMode: 'low' | 'normal' | 'high';
  languageCode: 'id-ID' | 'en-US';
  modelId: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
  outputFormat: 'wav' | 'mp3';
}

export interface GeneratedAudioItem {
  id: string;
  title: string;
  source_text?: string;
  character_count: number;
  voice_name: string;
  category?: string;
  model_id?: string;
  speaking_style?: string;
  speaking_speed?: number;
  pitch_mode?: string;
  language_code?: string;
  output_format: string;
  file_size?: number;
  duration_seconds: number;
  credits_charged: number;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  error_message?: string | null;
  created_at: string;
}

export type AppPage =
  | 'dashboard'
  | 'studio'
  | 'voices'
  | 'presets'
  | 'history'
  | 'credits'
  | 'account'
  | 'admin';

export const SPEAKING_STYLES = [
  'Natural',
  'Professional',
  'Friendly',
  'Enthusiastic',
  'Storytelling',
  'Advertisement',
  'Formal',
  'Dramatic',
] as const;

export function formatNumber(n: number): string {
  return Number(n || 0).toLocaleString('id-ID');
}

export function formatRupiah(n: number): string {
  return `Rp ${Number(n || 0).toLocaleString('id-ID')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
