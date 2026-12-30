import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Play, Search, Square, Star, X } from 'lucide-react';
import { apiFetch, fetchProtectedBlobUrl } from '../lib/api';
import {
  SPEAKING_STYLES,
  type StudioConfig,
  type SystemVoice,
  type UserVoice,
} from '../types';

interface VoiceSettingsModalProps {
  open: boolean;
  onClose: () => void;
  config: StudioConfig;
  systemVoices: SystemVoice[];
  myVoices: UserVoice[];
  onApply: (next: StudioConfig) => void;
  onPresetSaved: () => void;
  onVoicesChanged: () => void;
}

export function VoiceSettingsModal({
  open,
  onClose,
  config,
  systemVoices,
  myVoices,
  onApply,
  onPresetSaved,
  onVoicesChanged,
}: VoiceSettingsModalProps) {
  const [draft, setDraft] = useState<StudioConfig>(config);
  const [category, setCategory] = useState<'female' | 'male' | 'mine'>(config.category);
  const [characterFilter, setCharacterFilter] = useState<'all' | 'berwibawa' | 'indonesia'>('all');
  const [search, setSearch] = useState('');
  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetFeedback, setPresetFeedback] = useState<string | null>(null);
  const [showPresetForm, setShowPresetForm] = useState(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setCategory(config.category);
      setCharacterFilter('all');
      setSearch('');
      setPresetFeedback(null);
      setShowPresetForm(false);
      setPreviewError(null);
    }
  }, [open, config]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const filteredSystemVoices = useMemo(() => {
    if (category === 'mine') return [];
    const q = search.trim().toLowerCase();
    return systemVoices
      .filter((v) => v.gender === category)
      .filter((v) => {
        if (characterFilter === 'berwibawa') {
          return (
            v.accent_note.toLowerCase().includes('berwibawa') ||
            v.description.toLowerCase().includes('berwibawa')
          );
        }
        if (characterFilter === 'indonesia') {
          return (
            v.language_support.trim().toLowerCase() === 'id-id' ||
            v.accent_note.toLowerCase().includes('indonesia asli')
          );
        }
        return true;
      })
      .filter(
        (v) =>
          !q ||
          v.display_name.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.accent_note.toLowerCase().includes(q)
      );
  }, [systemVoices, category, characterFilter, search]);

  const filteredMyVoices = useMemo(() => {
    if (category !== 'mine') return [];
    const q = search.trim().toLowerCase();
    return myVoices
      .filter((v) => v.status === 'active')
      .filter(
        (v) =>
          !q ||
          v.name.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q)
      );
  }, [myVoices, category, search]);

  if (!open) return null;

  async function handlePreview(voiceId: string) {
    setPreviewError(null);
    if (previewingId === voiceId && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewingId(null);
      return;
    }

    try {
      setLoadingPreviewId(voiceId);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      const url = await fetchProtectedBlobUrl(
        `/api/voices/${encodeURIComponent(voiceId)}/preview`,
        'POST'
      );
      setPreviewUrl(url);
      setPreviewingId(voiceId);
      setLoadingPreviewId(null);
      requestAnimationFrame(() => {
        if (previewAudioRef.current) {
          previewAudioRef.current.play().catch(() => {
            setPreviewingId(null);
            setPreviewError('Browser mencegah pemutaran otomatis preview.');
          });
        }
      });
    } catch (err) {
      setLoadingPreviewId(null);
      setPreviewError(err instanceof Error ? err.message : 'Preview suara gagal dimuat.');
    }
  }

  async function toggleFavorite(kind: 'sys' | 'usr', id: string) {
    try {
      await apiFetch('/api/voices/favorite', {
        method: 'POST',
        body: JSON.stringify({ kind, id }),
      });
      onVoicesChanged();
    } catch {
      // ignore quietly
    }
  }

  async function handleSavePreset() {
    if (presetName.trim().length < 2) {
      setPresetFeedback('Nama preset minimal 2 karakter.');
      return;
    }
    setSavingPreset(true);
    setPresetFeedback(null);
    try {
      await apiFetch('/api/presets', {
        method: 'POST',
        body: JSON.stringify({
          name: presetName.trim(),
          category: draft.category,
          voiceId: draft.voiceId,
          userVoiceId: draft.userVoiceId,
          speakingStyle: draft.speakingStyle,
          speakingSpeed: draft.speakingSpeed,
          pitchMode: draft.pitchMode,
          modelId: draft.modelId,
        }),
      });
      setPresetName('');
      setShowPresetForm(false);
      setPresetFeedback('Preset berhasil disimpan ke koleksi Anda.');
      onPresetSaved();
    } catch (err) {
      setPresetFeedback(err instanceof Error ? err.message : 'Gagal menyimpan preset.');
    } finally {
      setSavingPreset(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white text-[#050505] rounded-2xl border border-[#E4E6EB] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4E6EB] shrink-0">
          <div>
            <h2 id="voice-modal-title" className="text-lg font-bold text-[#050505]">
              Pengaturan Suara
            </h2>
            <p className="text-xs text-[#65676B] mt-0.5">
              Urutan suara diurutkan berdasarkan favorit dan frekuensi penggunaan Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal pengaturan suara"
            className="h-9 w-9 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-[#050505] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Voice Selection */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#F0F2F5] rounded-lg">
                {(
                  [
                    { key: 'female', label: 'Wanita' },
                    { key: 'male', label: 'Pria' },
                    { key: 'mine', label: 'Suara Saya' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setCategory(item.key)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      category === item.key
                        ? 'bg-white text-[#1877F2] shadow-sm'
                        : 'text-[#65676B] hover:text-[#050505]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 min-w-[180px]">
                <Search className="h-4 w-4 text-[#65676B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau karakter suara..."
                  className="w-full rounded-full bg-[#F0F2F5] border border-transparent pl-9 pr-3.5 py-2 text-xs text-[#050505] placeholder-[#65676B] focus:outline-none focus:bg-white focus:border-[#1877F2]"
                />
              </div>
            </div>

            {category !== 'mine' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { key: 'all', label: 'Semua Karakter' },
                      { key: 'berwibawa', label: 'Berwibawa' },
                      { key: 'indonesia', label: 'Indonesia Asli' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setCharacterFilter(f.key)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        characterFilter === f.key
                          ? 'bg-[#E7F3FF] text-[#1877F2]'
                          : 'bg-[#F0F2F5] text-[#65676B] hover:text-[#050505]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-[#65676B] tabular-nums">
                  {filteredSystemVoices.length} suara
                </span>
              </div>
            )}

            {previewError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {previewError}
              </div>
            )}

            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {category !== 'mine' &&
                filteredSystemVoices.map((voice) => {
                  const selected = draft.userVoiceId === null && draft.voiceId === voice.id;
                  return (
                    <div
                      key={voice.id}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          category: voice.gender,
                          voiceId: voice.id,
                          userVoiceId: null,
                          voiceName: voice.display_name,
                        }))
                      }
                      className={`rounded-xl border p-4 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#E7F3FF] border-[#1877F2]'
                          : 'bg-white border-[#E4E6EB] hover:bg-[#F7F8FA]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#050505]">
                              {voice.display_name}
                            </span>
                            {selected && <Check className="h-4 w-4 text-[#1877F2] shrink-0" />}
                          </div>
                          <p className="mt-1 text-xs text-[#65676B] leading-relaxed">
                            {voice.description}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#65676B]">
                            <span>{voice.accent_note}</span>
                            <span aria-hidden="true">·</span>
                            <span>{voice.recommended_style}</span>
                            {voice.use_count > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">Dipakai {voice.use_count}×</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavorite('sys', voice.id);
                            }}
                            aria-label={voice.is_favorite ? 'Hapus dari favorit' : 'Tandai favorit'}
                            className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                              voice.is_favorite
                                ? 'bg-amber-100 text-amber-600'
                                : 'bg-[#F0F2F5] text-[#65676B] hover:text-[#050505]'
                            }`}
                          >
                            <Star className={`h-4 w-4 ${voice.is_favorite ? 'fill-amber-500' : ''}`} />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePreview(voice.id);
                            }}
                            disabled={loadingPreviewId === voice.id}
                            className="h-8 px-3 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            {loadingPreviewId === voice.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : previewingId === voice.id ? (
                              <Square className="h-3 w-3 fill-current" />
                            ) : (
                              <Play className="h-3 w-3 fill-current" />
                            )}
                            <span>{previewingId === voice.id ? 'Stop' : 'Preview'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

              {category === 'mine' && filteredMyVoices.length === 0 && (
                <div className="rounded-xl border border-dashed border-[#CED0D4] bg-[#F7F8FA] p-8 text-center">
                  <p className="text-sm font-semibold text-[#050505]">
                    Belum ada Voice Persona aktif
                  </p>
                  <p className="mt-1 text-xs text-[#65676B]">
                    Tambahkan Voice Persona di menu Voice Library untuk langsung menggunakannya di sini.
                  </p>
                </div>
              )}

              {category === 'mine' &&
                filteredMyVoices.map((uv) => {
                  const selected = draft.userVoiceId === uv.id;
                  return (
                    <div
                      key={uv.id}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          category: 'mine',
                          voiceId: uv.base_voice_id,
                          userVoiceId: uv.id,
                          voiceName: uv.name,
                          speakingStyle: uv.speaking_style,
                          speakingSpeed: uv.speaking_speed,
                          pitchMode: uv.pitch_mode,
                        }))
                      }
                      className={`rounded-xl border p-4 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#E7F3FF] border-[#1877F2]'
                          : 'bg-white border-[#E4E6EB] hover:bg-[#F7F8FA]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#050505]">{uv.name}</span>
                            {selected && <Check className="h-4 w-4 text-[#1877F2] shrink-0" />}
                          </div>
                          <p className="mt-1 text-xs text-[#65676B]">
                            {uv.description || `Basis suara ${uv.base_voice_name || 'Google Gemini'}`}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#65676B]">
                            <span>Voice Persona</span>
                            <span aria-hidden="true">·</span>
                            <span>{uv.speaking_style}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{uv.speaking_speed.toFixed(1)}×</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite('usr', uv.id);
                          }}
                          className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                            uv.is_favorite
                              ? 'bg-amber-100 text-amber-600'
                              : 'bg-[#F0F2F5] text-[#65676B] hover:text-[#050505]'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${uv.is_favorite ? 'fill-amber-500' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Right: Speaking Style, Speed, Pitch, Format */}
          <div className="lg:col-span-5 space-y-5 lg:border-l lg:border-[#E4E6EB] lg:pl-6">
            <div>
              <label className="block text-xs font-bold text-[#050505] mb-2">
                Intonasi / Gaya Bicara
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {SPEAKING_STYLES.map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, speakingStyle: style }))}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold text-left transition-colors cursor-pointer border ${
                      draft.speakingStyle === style
                        ? 'bg-[#E7F3FF] border-[#1877F2] text-[#1877F2]'
                        : 'bg-[#F0F2F5] border-transparent text-[#050505] hover:bg-[#E4E6EB]'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-[#65676B]">
                Dikirim melalui instruksi native <span className="font-mono">speech_metadata.style</span> Gemini 3.8 TTS.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="speed-slider" className="text-xs font-bold text-[#050505]">
                  Kecepatan Bicara
                </label>
                <span className="text-xs font-mono tabular-nums font-bold text-[#1877F2]">
                  {draft.speakingSpeed.toFixed(1)}×
                </span>
              </div>
              <input
                id="speed-slider"
                type="range"
                min="0.7"
                max="1.5"
                step="0.1"
                value={draft.speakingSpeed}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, speakingSpeed: Number(e.target.value) }))
                }
                className="w-full studio-slider"
              />
              <div className="mt-1 flex justify-between text-[10px] font-mono tabular-nums text-[#65676B]">
                <span>0.7×</span>
                <span>1.0× (Normal)</span>
                <span>1.5×</span>
              </div>
              <p className="mt-1 text-[11px] text-[#65676B]">
                Diproses menggunakan FFmpeg <span className="font-mono">atempo</span> di server setelah sintesis audio.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#050505] mb-2">
                Nuansa Pitch
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F0F2F5] rounded-lg">
                {(
                  [
                    { key: 'low', label: 'Rendah' },
                    { key: 'normal', label: 'Normal' },
                    { key: 'high', label: 'Tinggi' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, pitchMode: p.key }))}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      draft.pitchMode === p.key
                        ? 'bg-white text-[#1877F2] shadow-sm'
                        : 'text-[#65676B] hover:text-[#050505]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-[#65676B]">
                Diarahkan melalui instruksi gaya vokal (bukan parameter numerik native API).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#050505] mb-1.5">
                  Model Gemini TTS
                </label>
                <select
                  value={draft.modelId}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      modelId: e.target.value as StudioConfig['modelId'],
                    }))
                  }
                  className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3 py-2 text-xs text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
                >
                  <option value="gemini-3.8-flash-lite-tts">Flash-Lite TTS (Cepat)</option>
                  <option value="gemini-3.8-flash-tts">Flash TTS (Ekspresif)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#050505] mb-1.5">
                  Format Ekspor
                </label>
                <select
                  value={draft.outputFormat}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      outputFormat: e.target.value as 'wav' | 'mp3',
                    }))
                  }
                  className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3 py-2 text-xs text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
                >
                  <option value="wav">WAV (24kHz PCM)</option>
                  <option value="mp3">MP3 (128kbps)</option>
                </select>
              </div>
            </div>

            {/* Summary */}
            <div className="rounded-xl bg-[#F0F2F5] p-3.5 text-xs space-y-1">
              <div className="font-bold text-[#050505]">Ringkasan Pengaturan</div>
              <div className="text-[#65676B]">
                {draft.voiceName} · {draft.speakingStyle} · {draft.speakingSpeed.toFixed(1)}× · Pitch{' '}
                {draft.pitchMode === 'low' ? 'Rendah' : draft.pitchMode === 'high' ? 'Tinggi' : 'Normal'} ·{' '}
                {draft.outputFormat.toUpperCase()}
              </div>
            </div>

            {showPresetForm && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Nama preset (mis: Narasi Berita)"
                  className="flex-1 rounded-lg bg-white border border-[#DDDFE2] px-3 py-2 text-xs text-[#050505] placeholder-[#8A8D91] focus:outline-none focus:border-[#1877F2]"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  disabled={savingPreset}
                  className="px-3.5 py-2 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-xs font-bold text-[#050505] whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {savingPreset ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            )}
            {presetFeedback && (
              <p className="text-xs text-[#1877F2] font-medium">{presetFeedback}</p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[#E4E6EB] bg-[#F7F8FA] shrink-0">
          <button
            type="button"
            onClick={() => setShowPresetForm((v) => !v)}
            className="px-4 py-2 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-xs font-bold text-[#050505] transition-colors cursor-pointer whitespace-nowrap"
          >
            Simpan sebagai Preset
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-[#65676B] hover:text-[#050505] transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="px-5 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Gunakan Pengaturan
            </button>
          </div>
        </div>

        {previewUrl && (
          <audio
            ref={previewAudioRef}
            src={previewUrl}
            onEnded={() => setPreviewingId(null)}
            className="hidden"
          />
        )}
      </div>
    </div>
  );
}
