import { useEffect, useState } from 'react';
import { ArrowRight, Mic2, PlaySquare, Type, Wallet } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  formatDateId,
  formatDuration,
  formatNumber,
  type GeneratedAudioItem,
} from '../types';
import { AudioMiniPlayer } from './AudioMiniPlayer';

interface DashboardData {
  metrics: {
    creditsBalance: number;
    totalCharsUsed: number;
    totalAudios: number;
    ownedVoices: number;
    presetsCount: number;
  };
  recentAudios: GeneratedAudioItem[];
  recentActivities: Array<{ id: string; action: string; summary: string; created_at: string }>;
  ttsConfigured: boolean;
}

interface DashboardViewProps {
  userName: string;
  onGoStudio: () => void;
  onGoHistory: () => void;
}

export function DashboardView({ userName, onGoStudio, onGoHistory }: DashboardViewProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<DashboardData>('/api/user/dashboard')
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-28 rounded-xl bg-white border border-[#E4E6EB]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-[#E4E6EB]" />
          ))}
        </div>
      </div>
    );
  }

  const metrics = data?.metrics ?? {
    creditsBalance: 0,
    totalCharsUsed: 0,
    totalAudios: 0,
    ownedVoices: 0,
    presetsCount: 0,
  };

  return (
    <div className="space-y-4">
      {/* Welcome Card */}
      <section className="fb-card rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#050505]">
            Selamat datang, {userName}
          </h1>
          <p className="mt-1 text-sm text-[#65676B] max-w-xl">
            Mulai produksi narasi audio bahasa Indonesia, kelola suara favorit, atau simpan preset gaya bicara pribadi Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoStudio}
          className="px-5 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Buka TTS Studio</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="fb-card rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#65676B]">
            <span>Kredit Tersedia</span>
            <span className="h-8 w-8 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-[#050505]">
            {formatNumber(metrics.creditsBalance)}
          </div>
          <div className="mt-1 text-xs text-[#65676B]">Siap digunakan untuk generate</div>
        </div>

        <div className="fb-card rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#65676B]">
            <span>Karakter Digunakan</span>
            <span className="h-8 w-8 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center">
              <Type className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-[#050505]">
            {formatNumber(metrics.totalCharsUsed)}
          </div>
          <div className="mt-1 text-xs text-[#65676B]">Total teks selesai diproses</div>
        </div>

        <div className="fb-card rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#65676B]">
            <span>Audio Dibuat</span>
            <span className="h-8 w-8 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center">
              <PlaySquare className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-[#050505]">
            {formatNumber(metrics.totalAudios)}
          </div>
          <div className="mt-1 text-xs text-[#65676B]">Tersimpan di riwayat pribadi</div>
        </div>

        <div className="fb-card rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#65676B]">
            <span>Voice Dimiliki</span>
            <span className="h-8 w-8 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center">
              <Mic2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-[#050505]">
            {formatNumber(metrics.ownedVoices)}
          </div>
          <div className="mt-1 text-xs text-[#65676B]">
            {formatNumber(metrics.presetsCount)} preset tersimpan
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Audios */}
        <section className="lg:col-span-7 fb-card rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#050505]">Audio Terbaru</h2>
            <button
              type="button"
              onClick={onGoHistory}
              className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
            >
              Lihat semua
            </button>
          </div>

          {!data || data.recentAudios.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CED0D4] bg-[#F7F8FA] p-8 text-center">
              <p className="text-sm font-semibold text-[#050505]">Belum ada audio yang dibuat</p>
              <p className="mt-1 text-xs text-[#65676B]">
                Buka TTS Studio untuk menghasilkan audio pertama Anda.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E6EB]">
              {data.recentAudios.map((item) => (
                <div key={item.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#050505] truncate">{item.title}</div>
                      <div className="mt-0.5 text-xs text-[#65676B]">
                        {item.voice_name} · {formatNumber(item.character_count)} karakter ·{' '}
                        {formatDuration(item.duration_seconds)} · {item.output_format.toUpperCase()}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#65676B] whitespace-nowrap shrink-0">
                      {item.status === 'completed'
                        ? 'Selesai'
                        : item.status === 'failed'
                        ? 'Gagal'
                        : 'Diproses'}
                    </span>
                  </div>
                  {item.status === 'completed' && (
                    <AudioMiniPlayer
                      audioId={item.id}
                      title={item.title}
                      outputFormat={item.output_format}
                      durationSeconds={item.duration_seconds}
                      compact
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Activity */}
        <section className="lg:col-span-5 fb-card rounded-xl p-5">
          <h2 className="text-base font-bold text-[#050505] mb-4">Aktivitas Terbaru</h2>
          {!data || data.recentActivities.length === 0 ? (
            <p className="text-sm text-[#65676B]">Belum ada aktivitas tercatat.</p>
          ) : (
            <div className="divide-y divide-[#E4E6EB]">
              {data.recentActivities.map((act) => (
                <div key={act.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm text-[#050505] leading-snug">{act.summary}</p>
                  <p className="mt-1 text-[11px] font-mono tabular-nums text-[#65676B]">
                    {formatDateId(act.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
