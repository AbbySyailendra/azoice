import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  formatBytes,
  formatDateId,
  formatDuration,
  formatNumber,
  type GeneratedAudioItem,
} from '../types';
import { AudioMiniPlayer } from './AudioMiniPlayer';

interface AudioHistoryResponse {
  items: GeneratedAudioItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function AudioHistoryView() {
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AudioHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '10',
      });
      if (search.trim()) qs.set('search', search.trim());
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);

      const res = await apiFetch<AudioHistoryResponse>(`/api/audios?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat audio.');
    } finally {
      setLoading(false);
    }
  }, [page, search, dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(id: string) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    try {
      await apiFetch(`/api/audios/${encodeURIComponent(id)}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus audio.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="fb-card rounded-xl p-5 sm:p-6">
        <h1 className="text-xl font-bold tracking-tight text-[#050505]">Riwayat Audio</h1>
        <p className="mt-0.5 text-sm text-[#65676B]">
          Seluruh audio tersimpan secara privat dan hanya dapat diakses oleh akun pemiliknya.
        </p>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="relative sm:col-span-6">
            <Search className="h-4 w-4 text-[#65676B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari judul, teks sumber, atau nama suara..."
              className="w-full rounded-full bg-[#F0F2F5] border border-transparent pl-10 pr-4 py-2 text-sm text-[#050505] placeholder-[#65676B] focus:outline-none focus:bg-white focus:border-[#1877F2]"
            />
          </div>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="Filter dari tanggal"
            className="sm:col-span-3 rounded-lg bg-[#F0F2F5] border border-transparent px-3 py-2 text-xs text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="Filter sampai tanggal"
            className="sm:col-span-3 rounded-lg bg-[#F0F2F5] border border-transparent px-3 py-2 text-xs text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-white border border-[#E4E6EB]" />
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="fb-card rounded-xl p-10 text-center">
          <p className="text-base font-bold text-[#050505]">Belum ada audio yang cocok</p>
          <p className="mt-1 text-sm text-[#65676B]">
            Audio yang selesai dibuat di TTS Studio akan muncul secara otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((item) => (
            <article key={item.id} className="fb-card rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-bold text-[#050505] truncate">{item.title}</h2>
                  <p className="mt-1 text-xs text-[#65676B] leading-relaxed line-clamp-2">
                    {item.source_text}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#65676B]">
                    <span className="text-[#050505] font-semibold">{item.voice_name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateId(item.created_at)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDuration(item.duration_seconds)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatBytes(item.file_size || 0)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.output_format.toUpperCase()}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatNumber(item.credits_charged)} kredit
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        item.status === 'completed'
                          ? 'text-emerald-700 font-semibold'
                          : item.status === 'failed'
                          ? 'text-rose-700 font-semibold'
                          : 'text-[#1877F2] font-semibold'
                      }
                    >
                      {item.status === 'completed'
                        ? 'Selesai'
                        : item.status === 'failed'
                        ? 'Gagal'
                        : item.status === 'processing'
                        ? 'Diproses'
                        : 'Antrean'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  onBlur={() => setConfirmDeleteId((cur) => (cur === item.id ? null : cur))}
                  aria-label={`Hapus audio ${item.title}`}
                  className={`h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                    confirmDeleteId === item.id
                      ? 'px-2.5 bg-rose-600 text-white text-[11px] font-semibold'
                      : 'w-8 bg-[#F0F2F5] hover:bg-rose-50 text-[#65676B] hover:text-rose-600'
                  }`}
                >
                  {confirmDeleteId === item.id ? 'Hapus?' : <Trash2 className="h-4 w-4" />}
                </button>
              </div>

              {item.status === 'completed' && (
                <AudioMiniPlayer
                  audioId={item.id}
                  title={item.title}
                  outputFormat={item.output_format}
                  durationSeconds={item.duration_seconds}
                />
              )}

              {item.status === 'failed' && item.error_message && (
                <p className="text-xs text-rose-600">{item.error_message}</p>
              )}
            </article>
          ))}

          {data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[#65676B] font-mono tabular-nums">
                Halaman {data.page} dari {data.totalPages} · {formatNumber(data.total)} audio
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#CED0D4] text-xs font-semibold text-[#050505] flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#CED0D4] text-xs font-semibold text-[#050505] flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
