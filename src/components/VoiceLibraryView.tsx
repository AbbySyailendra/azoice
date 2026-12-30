import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Info,
  Loader2,
  Play,
  Plus,
  Search,
  Square,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch, fetchProtectedBlobUrl } from '../lib/api';
import {
  formatBytes,
  formatDateId,
  SPEAKING_STYLES,
  type SystemVoice,
  type UserVoice,
} from '../types';

interface VoiceLibraryViewProps {
  systemVoices: SystemVoice[];
  myVoices: UserVoice[];
  onRefresh: () => void;
  onSelectForStudio: (payload: {
    category: 'female' | 'male' | 'mine';
    voiceId: string | null;
    userVoiceId: string | null;
    voiceName: string;
    speakingStyle: string;
    speakingSpeed: number;
    pitchMode: 'low' | 'normal' | 'high';
  }) => void;
}

export function VoiceLibraryView({
  systemVoices,
  myVoices,
  onRefresh,
  onSelectForStudio,
}: VoiceLibraryViewProps) {
  const [tab, setTab] = useState<'google' | 'extended' | 'mine'>('google');
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'female' | 'male'>('all');
  const [characterFilter, setCharacterFilter] = useState<'all' | 'berwibawa' | 'indonesia'>('all');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [sourceType, setSourceType] = useState<'persona' | 'replication'>('persona');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [baseVoiceId, setBaseVoiceId] = useState(systemVoices[0]?.id || 'voice_kore');
  const [newStyle, setNewStyle] = useState<string>('Natural');
  const [newSpeed, setNewSpeed] = useState(1.0);
  const [newPitch, setNewPitch] = useState<'low' | 'normal' | 'high'>('normal');
  const [ownerName, setOwnerName] = useState('');
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [refBase64, setRefBase64] = useState('');
  const [refFileName, setRefFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const filteredGoogle = useMemo(() => {
    const q = search.trim().toLowerCase();
    return systemVoices
      .filter((v) => genderFilter === 'all' || v.gender === genderFilter)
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
  }, [systemVoices, search, genderFilter, characterFilter]);

  async function handlePreview(voiceId: string) {
    setFeedback(null);
    if (previewingId === voiceId && audioRef.current) {
      audioRef.current.pause();
      setPreviewingId(null);
      return;
    }
    try {
      setLoadingPreviewId(voiceId);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const url = await fetchProtectedBlobUrl(
        `/api/voices/${encodeURIComponent(voiceId)}/preview`,
        'POST'
      );
      setPreviewUrl(url);
      setPreviewingId(voiceId);
      setLoadingPreviewId(null);
      requestAnimationFrame(() => audioRef.current?.play().catch(() => setPreviewingId(null)));
    } catch (err) {
      setLoadingPreviewId(null);
      setFeedback(err instanceof Error ? err.message : 'Preview suara gagal.');
    }
  }

  async function toggleFavorite(kind: 'sys' | 'usr', id: string) {
    try {
      await apiFetch('/api/voices/favorite', {
        method: 'POST',
        body: JSON.stringify({ kind, id }),
      });
      onRefresh();
    } catch {
      // ignore
    }
  }

  async function handleDeleteUserVoice(id: string) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    try {
      await apiFetch(`/api/my-voices/${encodeURIComponent(id)}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menghapus suara.');
    }
  }

  function handleFileChange(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFormError('Ukuran file referensi maksimal 10 MB.');
      return;
    }
    setFormError(null);
    setRefFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRefBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateVoice(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/my-voices', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          description: newDesc,
          sourceType,
          baseVoiceId,
          speakingStyle: newStyle,
          speakingSpeed: newSpeed,
          pitchMode: newPitch,
          ownerName,
          rightsConfirmed,
          referenceAudioBase64: sourceType === 'replication' ? refBase64 : '',
        }),
      });
      setShowAddModal(false);
      setNewName('');
      setNewDesc('');
      setOwnerName('');
      setRightsConfirmed(false);
      setRefBase64('');
      setRefFileName('');
      setFeedback(res.message);
      setTab('mine');
      onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan suara baru.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="fb-card rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#050505]">Voice Library</h1>
            <p className="mt-0.5 text-sm text-[#65676B]">
              Jelajahi suara resmi Google Gemini TTS, kelola Voice Persona, dan arsipkan rekaman referensi berizin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowAddModal(true);
            }}
            className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Suara Baru</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E4E6EB] pt-4">
          {(
            [
              { key: 'google', label: `Google Default Voices (${systemVoices.length})` },
              { key: 'extended', label: 'Extended Voice Library' },
              { key: 'mine', label: `Suara Saya (${myVoices.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.key
                  ? 'bg-[#E7F3FF] text-[#1877F2]'
                  : 'bg-[#F0F2F5] text-[#65676B] hover:text-[#050505]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#E7F3FF] border border-[#BFDBFE] px-4 py-3 text-sm text-[#1E3A8A]">
          {feedback}
        </div>
      )}

      {tab === 'google' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 text-[#65676B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari karakter suara..."
                className="w-full rounded-full bg-white border border-[#DDDFE2] pl-10 pr-4 py-2 text-sm text-[#050505] placeholder-[#65676B] focus:outline-none focus:border-[#1877F2]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-white border border-[#E4E6EB] rounded-lg">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'female', label: 'Wanita' },
                  { key: 'male', label: 'Pria' },
                ] as const
              ).map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setGenderFilter(g.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    genderFilter === g.key
                      ? 'bg-[#E7F3FF] text-[#1877F2]'
                      : 'text-[#65676B] hover:text-[#050505]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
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
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    characterFilter === f.key
                      ? 'bg-[#E7F3FF] text-[#1877F2]'
                      : 'bg-white border border-[#E4E6EB] text-[#65676B] hover:text-[#050505]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-[#65676B] tabular-nums">
              Menampilkan {filteredGoogle.length} dari {systemVoices.length} suara
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGoogle.map((voice) => (
              <div
                key={voice.id}
                className="fb-card rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-[#050505]">{voice.display_name}</h3>
                      <p className="mt-0.5 text-xs text-[#65676B]">
                        {voice.gender === 'female' ? 'Wanita' : 'Pria'} · Google Gemini TTS ·{' '}
                        {voice.recommended_style}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFavorite('sys', voice.id)}
                      className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        voice.is_favorite
                          ? 'bg-amber-100 text-amber-600'
                          : 'bg-[#F0F2F5] text-[#65676B] hover:text-[#050505]'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${voice.is_favorite ? 'fill-amber-500' : ''}`} />
                    </button>
                  </div>
                  <p className="mt-3 text-sm text-[#050505]/85 leading-relaxed">{voice.description}</p>
                  <p className="mt-2 text-[11px] text-[#65676B]">
                    Bahasa: {voice.language_support} · {voice.accent_note}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E4E6EB]">
                  <button
                    type="button"
                    onClick={() => handlePreview(voice.id)}
                    disabled={loadingPreviewId === voice.id}
                    className="px-3 py-2 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-xs font-semibold text-[#050505] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {loadingPreviewId === voice.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : previewingId === voice.id ? (
                      <Square className="h-3 w-3 fill-current" />
                    ) : (
                      <Play className="h-3 w-3 fill-current" />
                    )}
                    <span>{previewingId === voice.id ? 'Hentikan' : 'Preview'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onSelectForStudio({
                        category: voice.gender,
                        voiceId: voice.id,
                        userVoiceId: null,
                        voiceName: voice.display_name,
                        speakingStyle: voice.recommended_style,
                        speakingSpeed: 1.0,
                        pitchMode: 'normal',
                      })
                    }
                    className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Gunakan di Studio
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'extended' && (
        <div className="fb-card rounded-xl p-7">
          <div className="flex items-start gap-3 max-w-2xl">
            <Info className="h-5 w-5 text-[#1877F2] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-bold text-[#050505]">
                Extended Voice Library — Belum tersedia
              </h2>
              <p className="mt-2 text-sm text-[#65676B] leading-relaxed">
                AZoice Studio tidak mengarang daftar suara atau endpoint yang tidak aktif. Integrasi saat ini menggunakan {systemVoices.length} suara resmi yang diambil langsung dari katalog Google Gemini 3.8 TTS (mencakup suara berwibawa pria/wanita dan suara asli Indonesia).
              </p>
              <p className="mt-2 text-xs text-[#65676B] leading-relaxed">
                Untuk mengaktifkan perpustakaan eksternal tambahan (misalnya Cloud Text-to-Speech atau Vertex AI), administrator dapat menghubungkan adapter provider tambahan melalui menu Pengaturan Admin.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'mine' && (
        <div className="space-y-4">
          {myVoices.length === 0 ? (
            <div className="fb-card rounded-xl p-10 text-center">
              <p className="text-base font-bold text-[#050505]">Belum ada suara kustom</p>
              <p className="mt-1.5 text-sm text-[#65676B] max-w-md mx-auto">
                Buat Voice Persona siap pakai berbasis Gemini 3.8 TTS atau simpan rekaman referensi berizin untuk persiapan Voice Cloning.
              </p>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="mt-5 px-5 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-sm font-bold text-white cursor-pointer"
              >
                Tambah Suara Pertama
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myVoices.map((uv) => (
                <div
                  key={uv.id}
                  className="fb-card rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-[#050505]">{uv.name}</h3>
                        <p className="mt-0.5 text-xs text-[#65676B]">
                          {uv.source_type === 'persona' ? 'Voice Persona' : 'Voice Cloning (Referensi)'} ·{' '}
                          {uv.status === 'active'
                            ? 'Aktif'
                            : uv.status === 'pending_provider'
                            ? 'Menunggu Provider'
                            : 'Belum tersedia'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteUserVoice(uv.id)}
                        onBlur={() => setConfirmDeleteId((cur) => (cur === uv.id ? null : cur))}
                        aria-label={`Hapus ${uv.name}`}
                        className={`h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          confirmDeleteId === uv.id
                            ? 'px-2.5 bg-rose-600 text-white text-[11px] font-semibold'
                            : 'w-8 bg-[#F0F2F5] hover:bg-rose-50 text-[#65676B] hover:text-rose-600'
                        }`}
                      >
                        {confirmDeleteId === uv.id ? 'Hapus?' : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="mt-3 text-sm text-[#050505]/85">
                      {uv.description || `Basis suara ${uv.base_voice_name || 'belum dipilih'}`}
                    </p>
                    <div className="mt-2 text-xs text-[#65676B] space-y-1">
                      <div>
                        Gaya: {uv.speaking_style} · {uv.speaking_speed.toFixed(1)}× · Pitch {uv.pitch_mode}
                      </div>
                      {uv.source_type === 'replication' && (
                        <div>
                          Persetujuan: {uv.consent_owner_name || '—'} · {formatDateId(uv.consented_at)} ·{' '}
                          {formatBytes(uv.reference_size || 0)}
                        </div>
                      )}
                    </div>
                  </div>

                  {uv.status === 'active' && (
                    <div className="pt-3 border-t border-[#E4E6EB] flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectForStudio({
                            category: 'mine',
                            voiceId: uv.base_voice_id,
                            userVoiceId: uv.id,
                            voiceName: uv.name,
                            speakingStyle: uv.speaking_style,
                            speakingSpeed: uv.speaking_speed,
                            pitchMode: uv.pitch_mode,
                          })
                        }
                        className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white cursor-pointer"
                      >
                        Gunakan di Studio
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCreateVoice}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white text-[#050505] rounded-2xl border border-[#E4E6EB] p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-lg font-bold">Tambah Suara Baru</h2>

            <div className="flex gap-1 p-1 bg-[#F0F2F5] rounded-lg">
              <button
                type="button"
                onClick={() => setSourceType('persona')}
                className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                  sourceType === 'persona' ? 'bg-white text-[#1877F2] shadow-sm' : 'text-[#65676B]'
                }`}
              >
                Voice Persona (Aktif)
              </button>
              <button
                type="button"
                onClick={() => setSourceType('replication')}
                className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                  sourceType === 'replication' ? 'bg-white text-[#1877F2] shadow-sm' : 'text-[#65676B]'
                }`}
              >
                Voice Cloning (Referensi)
              </button>
            </div>

            {sourceType === 'replication' && (
              <div className="rounded-lg bg-[#E7F3FF] border border-[#BFDBFE] p-3 text-xs text-[#1E3A8A] leading-relaxed">
                Status adapter Google Voice Replication saat ini: <strong>Belum tersedia</strong>. File referensi dan bukti persetujuan tetap akan disimpan secara privat untuk kesiapan aktivasi API resmi.
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#050505] mb-1">Nama Suara</label>
              <input
                type="text"
                required
                minLength={2}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Misal: Narator Podcast Utama"
                className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3.5 py-2 text-sm text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#050505] mb-1">Deskripsi</label>
              <textarea
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Jelaskan karakter dan penggunaan suara ini..."
                className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3.5 py-2 text-sm text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#050505] mb-1">Suara Dasar Google</label>
              <select
                value={baseVoiceId}
                onChange={(e) => setBaseVoiceId(e.target.value)}
                className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3.5 py-2 text-sm text-[#050505]"
              >
                {systemVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.display_name} ({v.gender === 'female' ? 'Wanita' : 'Pria'})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#050505] mb-1">Gaya</label>
                <select
                  value={newStyle}
                  onChange={(e) => setNewStyle(e.target.value)}
                  className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-2.5 py-2 text-xs text-[#050505]"
                >
                  {SPEAKING_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#050505] mb-1">Kecepatan</label>
                <input
                  type="number"
                  min={0.7}
                  max={1.5}
                  step={0.1}
                  value={newSpeed}
                  onChange={(e) => setNewSpeed(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-2.5 py-2 text-xs font-mono tabular-nums text-[#050505]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#050505] mb-1">Pitch</label>
                <select
                  value={newPitch}
                  onChange={(e) => setNewPitch(e.target.value as 'low' | 'normal' | 'high')}
                  className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-2.5 py-2 text-xs text-[#050505]"
                >
                  <option value="low">Rendah</option>
                  <option value="normal">Normal</option>
                  <option value="high">Tinggi</option>
                </select>
              </div>
            </div>

            {sourceType === 'replication' && (
              <div className="space-y-3 pt-2 border-t border-[#E4E6EB]">
                <div>
                  <label className="block text-xs font-semibold text-[#050505] mb-1">
                    Unggah Rekaman Referensi (WAV/MP3/OGG/WebM/M4A, maks 10 MB)
                  </label>
                  <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#CED0D4] bg-[#F7F8FA] px-4 py-4 text-xs text-[#65676B] hover:border-[#1877F2] cursor-pointer">
                    <Upload className="h-4 w-4 text-[#1877F2]" />
                    <span>{refFileName || 'Pilih file audio referensi'}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => handleFileChange(e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#050505] mb-1">
                    Nama Pemilik Suara (Wajib)
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Nama lengkap pemilik rekaman suara"
                    className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3.5 py-2 text-sm text-[#050505]"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#65676B] cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={rightsConfirmed}
                    onChange={(e) => setRightsConfirmed(e.target.checked)}
                    className="mt-0.5 accent-[#1877F2]"
                  />
                  <span>
                    Saya menyatakan memiliki hak dan izin eksplisit dari pemilik suara untuk mengunggah serta menyimpan rekaman referensi ini.
                  </span>
                </label>
              </div>
            )}

            {formError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-[#65676B] hover:text-[#050505] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Suara'}
              </button>
            </div>
          </form>
        </div>
      )}

      {previewUrl && (
        <audio
          ref={audioRef}
          src={previewUrl}
          onEnded={() => setPreviewingId(null)}
          className="hidden"
        />
      )}
    </div>
  );
}
