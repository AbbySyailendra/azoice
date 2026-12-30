import { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Pause, Play } from 'lucide-react';
import { downloadProtectedAudio, fetchProtectedBlobUrl } from '../lib/api';
import { formatDuration } from '../types';

interface AudioMiniPlayerProps {
  audioId: string;
  title: string;
  outputFormat: string;
  durationSeconds?: number;
  compact?: boolean;
}

export function AudioMiniPlayer({
  audioId,
  title,
  outputFormat,
  durationSeconds = 0,
  compact = false,
}: AudioMiniPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);
  const [error, setError] = useState<string | null>(null);
  const [downloadingFmt, setDownloadingFmt] = useState<'wav' | 'mp3' | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  async function togglePlay() {
    setError(null);
    if (playing && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }
    try {
      let url = blobUrl;
      if (!url) {
        setLoading(true);
        url = await fetchProtectedBlobUrl(`/api/audios/${encodeURIComponent(audioId)}/file`);
        setBlobUrl(url);
        setLoading(false);
      }
      requestAnimationFrame(() => {
        if (audioRef.current) {
          audioRef.current
            .play()
            .then(() => setPlaying(true))
            .catch(() => setError('Browser mencegah pemutaran otomatis.'));
        }
      });
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : 'Gagal memuat audio.');
    }
  }

  async function handleDownload(fmt: 'wav' | 'mp3') {
    try {
      setError(null);
      setDownloadingFmt(fmt);
      await downloadProtectedAudio(audioId, title, fmt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh audio.');
    } finally {
      setDownloadingFmt(null);
    }
  }

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="space-y-2 rounded-xl bg-[#F0F2F5] p-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          disabled={loading}
          aria-label={playing ? `Jeda ${title}` : `Putar ${title}`}
          className="h-9 w-9 shrink-0 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white flex items-center justify-center transition-colors disabled:opacity-60 cursor-pointer"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : playing ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4 ml-0.5" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div
            className="h-1.5 w-full rounded-full bg-[#D8DADF] overflow-hidden cursor-pointer"
            onClick={(e) => {
              if (!audioRef.current || !duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              audioRef.current.currentTime = ratio * duration;
            }}
          >
            <div
              className="h-full bg-[#1877F2] transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#65676B]">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        {!compact && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleDownload('wav')}
              disabled={downloadingFmt !== null}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-white border border-[#CED0D4] hover:bg-[#E4E6EB] text-[#050505] transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {downloadingFmt === 'wav' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>WAV</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownload('mp3')}
              disabled={downloadingFmt !== null}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#E7F3FF] hover:bg-[#DCEAFE] text-[#1877F2] transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {downloadingFmt === 'mp3' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>MP3</span>
            </button>
          </div>
        )}
        {compact && (
          <button
            type="button"
            onClick={() => handleDownload(outputFormat === 'mp3' ? 'mp3' : 'wav')}
            disabled={downloadingFmt !== null}
            aria-label={`Unduh ${title}`}
            className="h-8 w-8 shrink-0 rounded-lg bg-white border border-[#CED0D4] hover:bg-[#E4E6EB] text-[#050505] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            {downloadingFmt ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {blobUrl && (
        <audio
          ref={audioRef}
          src={blobUrl}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
          className="hidden"
        />
      )}

      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
