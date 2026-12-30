import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Loader2,
  SlidersHorizontal,
  Trash2,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  formatNumber,
  type AppSettings,
  type GeneratedAudioItem,
  type StudioConfig,
  type VoicePreset,
} from '../types';
import { AudioMiniPlayer } from './AudioMiniPlayer';

interface TtsStudioViewProps {
  config: StudioConfig;
  settings: AppSettings;
  walletBalance: number;
  presets: VoicePreset[];
  onOpenSettingsModal: () => void;
  onApplyPreset: (preset: VoicePreset) => void;
  onRefreshUser: () => void;
  onGoHistory: () => void;
}

const SAMPLE_SCRIPTS = [
  {
    label: 'Narasi Bisnis',
    title: 'Sambutan AZoice Studio',
    text: 'Selamat datang di AZoice Studio. Dengan teknologi kecerdasan buatan terbaru, Anda dapat mengubah naskah menjadi narasi profesional berbahasa Indonesia hanya dalam hitungan detik.',
  },
  {
    label: 'Promosi Produk',
    title: 'Iklan Promo Akhir Tahun',
    text: 'Jangan lewatkan penawaran spesial minggu ini! Tingkatkan kualitas konten video, podcast, dan presentasi bisnis Anda dengan suara yang jernih, hangat, dan penuh energi.',
  },
  {
    label: 'Storytelling',
    title: 'Pengantar Cerita Malam',
    text: 'Di sebuah sudut kota yang tenang menjelang senja, hujan mulai turun perlahan. Lampu jalan menyala satu per satu, membawa suasana hangat yang sulit dilupakan.',
  },
];

export function TtsStudioView({
  config,
  settings,
  walletBalance,
  presets,
  onOpenSettingsModal,
  onApplyPreset,
  onRefreshUser,
  onGoHistory,
}: TtsStudioViewProps) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [languageCode, setLanguageCode] = useState<'id-ID' | 'en-US'>(config.languageCode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<GeneratedAudioItem | null>(null);

  const charCount = text.length;
  const maxChars = settings.maxCharsPerGen || 3000;
  const estimatedCredits =
    charCount > 0
      ? Math.max(settings.minCreditsPerGen || 10, Math.ceil(charCount * (settings.creditsPerChar || 1)))
      : 0;

  useEffect(() => {
    setLanguageCode(config.languageCode);
  }, [config.languageCode]);

  useEffect(() => {
    if (!activeJob || (activeJob.status !== 'queued' && activeJob.status !== 'processing')) {
      return;
    }

    const timer = window.setInterval(async () => {
      try {
        const res = await apiFetch<{ audio: GeneratedAudioItem }>(`/api/audios/${activeJob.id}`);
        setActiveJob(res.audio);
        if (res.audio.status === 'completed' || res.audio.status === 'failed') {
          onRefreshUser();
        }
      } catch {
        // keep polling quietly
      }
    }, 1200);

    return () => window.clearInterval(timer);
  }, [activeJob, onRefreshUser]);

  async function handleGenerate() {
    setError(null);
    if (text.trim().length < 3) {
      setError('Masukkan minimal 3 karakter teks terlebih dahulu.');
      return;
    }
    if (charCount > maxChars) {
      setError(`Panjang teks melebihi batas maksimal ${formatNumber(maxChars)} karakter.`);
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `gen_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await apiFetch<{
        id: string;
        title: string;
        status: 'queued';
        creditsCharged: number;
        balanceAfter: number;
      }>('/api/tts/generate', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          text: text.trim(),
          voiceId: config.voiceId,
          userVoiceId: config.userVoiceId,
          speakingStyle: config.speakingStyle,
          speakingSpeed: config.speakingSpeed,
          pitchMode: config.pitchMode,
          languageCode,
          modelId: config.modelId,
          outputFormat: config.outputFormat,
          idempotencyKey,
        }),
      });

      setActiveJob({
        id: res.id,
        title: res.title,
        character_count: text.trim().length,
        voice_name: config.voiceName,
        output_format: config.outputFormat,
        duration_seconds: 0,
        credits_charged: res.creditsCharged,
        status: res.status,
        created_at: new Date().toISOString(),
      });
      onRefreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim permintaan audio.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Main Composer Card (Pure Bright White ala Facebook Post Composer) */}
      <section className="fb-card rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E4E6EB]">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#050505]">
              TTS Studio
            </h1>
            <p className="mt-0.5 text-sm text-[#65676B]">
              Tulis naskah Anda, pilih karakter suara, lalu hasilkan audio siap pakai.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenSettingsModal}
            className="px-4 py-2 rounded-lg bg-[#E7F3FF] hover:bg-[#DCEAFE] text-sm font-semibold text-[#1877F2] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Pengaturan Suara</span>
          </button>
        </div>

        {/* Active Voice Summary Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F0F2F5] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#050505]">
            <Volume2 className="h-4 w-4 text-[#1877F2] shrink-0" />
            <span className="font-bold">{config.voiceName}</span>
            <span className="text-[#8A8D91]" aria-hidden="true">·</span>
            <span className="text-[#65676B]">{config.speakingStyle}</span>
            <span className="text-[#8A8D91]" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#65676B]">{config.speakingSpeed.toFixed(1)}×</span>
            <span className="text-[#8A8D91]" aria-hidden="true">·</span>
            <span className="text-[#65676B]">
              Pitch {config.pitchMode === 'low' ? 'Rendah' : config.pitchMode === 'high' ? 'Tinggi' : 'Normal'}
            </span>
            <span className="text-[#8A8D91]" aria-hidden="true">·</span>
            <span className="font-mono text-[#65676B]">{config.outputFormat.toUpperCase()}</span>
          </div>

          <select
            value={languageCode}
            onChange={(e) => setLanguageCode(e.target.value as 'id-ID' | 'en-US')}
            aria-label="Pilih bahasa naskah"
            className="rounded-md bg-white border border-[#DDDFE2] px-2.5 py-1 text-xs font-medium text-[#050505] focus:outline-none focus:border-[#1877F2]"
          >
            <option value="id-ID">Bahasa Indonesia</option>
            <option value="en-US">English (US)</option>
          </select>
        </div>

        {/* Title & Script Input */}
        <div className="mt-4 space-y-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            placeholder="Judul audio (opsional, otomatis diambil dari awal teks)"
            className="w-full rounded-lg bg-[#F0F2F5] border border-transparent px-4 py-2.5 text-sm text-[#050505] placeholder-[#65676B] focus:outline-none focus:bg-white focus:border-[#1877F2]"
          />

          <div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              placeholder="Tulis naskah bahasa Indonesia yang ingin diubah menjadi suara..."
              className="w-full rounded-xl bg-[#F0F2F5] border border-transparent p-4 text-[15px] leading-relaxed text-[#050505] placeholder-[#65676B] focus:outline-none focus:bg-white focus:border-[#1877F2] focus:ring-2 focus:ring-[#E7F3FF] resize-y"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2.5 text-[#65676B]">
                <span className={`font-mono tabular-nums ${charCount > maxChars ? 'text-rose-600 font-bold' : ''}`}>
                  {formatNumber(charCount)} / {formatNumber(maxChars)} karakter
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Estimasi: {formatNumber(estimatedCredits)} kredit
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#050505] font-semibold">
                  Saldo: {formatNumber(walletBalance)}
                </span>
              </div>

              {text.length > 0 && (
                <button
                  type="button"
                  onClick={() => setText('')}
                  className="text-[#65676B] hover:text-rose-600 flex items-center gap-1 font-medium transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Teks</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Sample Scripts */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-[#65676B]">Contoh naskah:</span>
            {SAMPLE_SCRIPTS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setTitle(s.title);
                  setText(s.text);
                  setError(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-xs font-semibold text-[#050505] transition-colors cursor-pointer whitespace-nowrap"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Action Row */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E4E6EB]">
          <div className="text-xs text-[#65676B]">
            Model aktif: <span className="text-[#050505] font-semibold">{config.modelId}</span>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={submitting || charCount > maxChars}
            className="px-6 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? 'Mengirim ke antrean...' : 'Generate Audio'}</span>
          </button>
        </div>
      </section>

      {/* Active Generation Result */}
      {activeJob && (
        <section className="fb-card rounded-xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#050505] truncate">{activeJob.title}</h2>
              <p className="text-xs text-[#65676B] mt-0.5">
                {activeJob.voice_name} · {formatNumber(activeJob.character_count)} karakter ·{' '}
                {formatNumber(activeJob.credits_charged)} kredit
              </p>
            </div>
            <div className="text-xs font-bold flex items-center gap-1.5 whitespace-nowrap">
              {(activeJob.status === 'queued' || activeJob.status === 'processing') && (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#1877F2]" />
                  <span className="text-[#1877F2]">
                    {activeJob.status === 'queued' ? 'Dalam Antrean' : 'Sedang Memproses'}
                  </span>
                </>
              )}
              {activeJob.status === 'completed' && (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-emerald-700">Selesai</span>
                </>
              )}
              {activeJob.status === 'failed' && (
                <>
                  <AlertCircle className="h-4 w-4 text-rose-600" />
                  <span className="text-rose-700">Gagal</span>
                </>
              )}
            </div>
          </div>

          {activeJob.status === 'completed' && (
            <AudioMiniPlayer
              audioId={activeJob.id}
              title={activeJob.title}
              outputFormat={activeJob.output_format}
              durationSeconds={activeJob.duration_seconds}
            />
          )}

          {activeJob.status === 'failed' && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700">
              {activeJob.error_message || 'Pembuatan audio gagal.'} Kredit telah dikembalikan otomatis ke saldo Anda.
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={onGoHistory}
              className="text-xs font-bold text-[#1877F2] hover:underline cursor-pointer"
            >
              Lihat semua di Riwayat Audio →
            </button>
          </div>
        </section>
      )}

      {/* Quick Presets Row */}
      {presets.length > 0 && (
        <section className="fb-card rounded-xl p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Bookmark className="h-4 w-4 text-[#1877F2]" />
            <h2 className="text-sm font-bold text-[#050505]">Preset Cepat Anda</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {presets.slice(0, 6).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onApplyPreset(p)}
                className="text-left rounded-lg bg-[#F0F2F5] hover:bg-[#E7F3FF] border border-transparent hover:border-[#BFDBFE] p-3.5 transition-colors cursor-pointer"
              >
                <div className="text-sm font-bold text-[#050505] truncate">{p.name}</div>
                <div className="mt-1 text-xs text-[#65676B]">
                  {p.user_voice_name || p.system_voice_name || 'Voice'} · {p.speaking_style} ·{' '}
                  <span className="font-mono tabular-nums">{p.speaking_speed.toFixed(1)}×</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
