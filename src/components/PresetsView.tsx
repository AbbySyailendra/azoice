import { useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateId, type VoicePreset } from '../types';

interface PresetsViewProps {
  presets: VoicePreset[];
  onRefresh: () => void;
  onUsePreset: (preset: VoicePreset) => void;
  onGoStudio: () => void;
}

export function PresetsView({
  presets,
  onRefresh,
  onUsePreset,
  onGoStudio,
}: PresetsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    try {
      await apiFetch(`/api/presets/${encodeURIComponent(id)}`, { method: 'DELETE' });
      onRefresh();
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-4">
      <div className="fb-card rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#050505]">Voice Presets</h1>
          <p className="mt-0.5 text-sm text-[#65676B]">
            Simpan dan panggil kembali kombinasi suara, intonasi, kecepatan, dan pitch favorit Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoStudio}
          className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white cursor-pointer whitespace-nowrap"
        >
          Buat di TTS Studio
        </button>
      </div>

      {presets.length === 0 ? (
        <div className="fb-card rounded-xl p-10 text-center">
          <Bookmark className="h-8 w-8 text-[#1877F2] mx-auto mb-3" />
          <p className="text-base font-bold text-[#050505]">Belum ada preset suara tersimpan</p>
          <p className="mt-1.5 text-sm text-[#65676B] max-w-md mx-auto">
            Buka modal Pengaturan Suara di TTS Studio lalu klik &ldquo;Simpan sebagai Preset&rdquo; untuk membuat konfigurasi cepat.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {presets.map((preset) => (
            <div
              key={preset.id}
              className="fb-card rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-bold text-[#050505] truncate">{preset.name}</h2>
                  <button
                    type="button"
                    onClick={() => handleDelete(preset.id)}
                    onBlur={() => setConfirmDeleteId((cur) => (cur === preset.id ? null : cur))}
                    aria-label={`Hapus preset ${preset.name}`}
                    className={`h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      confirmDeleteId === preset.id
                        ? 'px-2.5 bg-rose-600 text-white text-[11px] font-semibold'
                        : 'w-8 bg-[#F0F2F5] hover:bg-rose-50 text-[#65676B] hover:text-rose-600'
                    }`}
                  >
                    {confirmDeleteId === preset.id ? 'Hapus?' : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>

                <div className="mt-2 text-xs text-[#65676B] space-y-1">
                  <div className="text-[#050505]">
                    Suara: {preset.user_voice_name || preset.system_voice_name || 'Voice Google'}
                  </div>
                  <div>
                    Gaya: {preset.speaking_style} ·{' '}
                    <span className="font-mono tabular-nums">{preset.speaking_speed.toFixed(1)}×</span> ·
                    Pitch {preset.pitch_mode === 'low' ? 'Rendah' : preset.pitch_mode === 'high' ? 'Tinggi' : 'Normal'}
                  </div>
                  <div className="text-[11px] text-[#65676B] font-mono tabular-nums">
                    Terakhir dipakai: {formatDateId(preset.last_used_at || preset.created_at)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onUsePreset(preset)}
                className="w-full py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white transition-colors cursor-pointer"
              >
                Gunakan di Studio
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
