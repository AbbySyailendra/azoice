import { useCallback, useEffect, useState } from 'react';
import { Activity, Loader2, RefreshCw, Shield, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateId, formatDuration, formatNumber, formatRupiah } from '../types';

type AdminTab = 'overview' | 'users' | 'api' | 'voices' | 'plans' | 'audios' | 'settings';

export function AdminView() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [apiHealth, setApiHealth] = useState<any>(null);
  const [voiceData, setVoiceData] = useState<{ voices: any[]; userVoices: any[] } | null>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [audios, setAudios] = useState<any[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [testingApi, setTestingApi] = useState(false);

  const [adjustTarget, setAdjustTarget] = useState<{ id: string; email: string } | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('5000');
  const [adjustNote, setAdjustNote] = useState('Top up manual oleh administrator');

  const loadTab = useCallback(async (activeTab: AdminTab) => {
    setLoading(true);
    setNotice(null);
    try {
      if (activeTab === 'overview') {
        const res = await apiFetch('/api/admin/overview');
        setOverview(res);
      } else if (activeTab === 'users') {
        const res = await apiFetch<{ users: any[] }>('/api/admin/users');
        setUsers(res.users);
      } else if (activeTab === 'api') {
        const res = await apiFetch('/api/admin/api-health');
        setApiHealth(res);
      } else if (activeTab === 'voices') {
        const res = await apiFetch<{ voices: any[]; userVoices: any[] }>('/api/admin/voices');
        setVoiceData(res);
      } else if (activeTab === 'plans') {
        const res = await apiFetch<{ plans: any[] }>('/api/admin/plans');
        setPlans(res.plans);
      } else if (activeTab === 'audios') {
        const res = await apiFetch<{ items: any[] }>('/api/admin/audios');
        setAudios(res.items);
      } else if (activeTab === 'settings') {
        const res = await apiFetch<{ settings: Record<string, string> }>('/api/admin/settings');
        setSettings(res.settings);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal memuat data admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTab(tab);
  }, [tab, loadTab]);

  async function handleTestApi() {
    setTestingApi(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ latencyMs: number }>('/api/admin/api-health/test', {
        method: 'POST',
      });
      setNotice(`Koneksi Google Gemini TTS berhasil (${res.latencyMs} ms).`);
      loadTab('api');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Uji koneksi gagal.');
      loadTab('api');
    } finally {
      setTestingApi(false);
    }
  }

  async function toggleUserActive(user: any) {
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !user.is_active }),
      });
      loadTab('users');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal memperbarui status pengguna.');
    }
  }

  async function submitCreditAdjust() {
    if (!adjustTarget) return;
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(adjustTarget.id)}/credits`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(adjustAmount),
          description: adjustNote,
        }),
      });
      setAdjustTarget(null);
      setNotice('Saldo kredit pengguna berhasil disesuaikan.');
      loadTab('users');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Penyesuaian kredit gagal.');
    }
  }

  async function toggleSystemVoice(v: any) {
    try {
      await apiFetch(`/api/admin/voices/${encodeURIComponent(v.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !v.is_active }),
      });
      loadTab('voices');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal memperbarui suara.');
    }
  }

  async function saveGlobalSettings() {
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      });
      setNotice('Pengaturan aplikasi berhasil disimpan.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="fb-card rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="h-9 w-9 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#050505]">Panel Administrator</h1>
              <p className="text-xs text-[#65676B]">
                Kelola pengguna, kredit, suara resmi, kesehatan layanan Google Gemini TTS, dan pengaturan platform.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadTab(tab)}
            className="px-3.5 py-2 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-xs font-bold text-[#050505] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Muat Ulang</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#E4E6EB] pt-4">
          {(
            [
              { key: 'overview', label: 'Ringkasan' },
              { key: 'users', label: 'Pengguna' },
              { key: 'api', label: 'Integrasi API' },
              { key: 'voices', label: 'Suara' },
              { key: 'plans', label: 'Paket Kredit' },
              { key: 'audios', label: 'Riwayat Audio' },
              { key: 'settings', label: 'Pengaturan' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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

      {notice && (
        <div className="rounded-xl bg-[#E7F3FF] border border-[#BFDBFE] px-4 py-3 text-sm text-[#1E3A8A]">
          {notice}
        </div>
      )}

      {loading && <div className="h-48 rounded-xl bg-white border border-[#E4E6EB] animate-pulse" />}

      {!loading && tab === 'overview' && overview && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="fb-card rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#65676B]">
                <span>Total Pengguna</span>
                <Users className="h-4 w-4 text-[#1877F2]" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#050505]">
                {formatNumber(overview.metrics.totalUsers)}
              </div>
              <div className="mt-1 text-xs text-[#65676B]">
                {formatNumber(overview.metrics.activeUsers)} aktif
              </div>
            </div>

            <div className="fb-card rounded-xl p-5">
              <div className="text-xs font-semibold text-[#65676B]">Karakter Diproses</div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#050505]">
                {formatNumber(overview.metrics.totalCharsProcessed)}
              </div>
              <div className="mt-1 text-xs text-[#65676B]">
                {formatNumber(overview.metrics.totalAudios)} total audio
              </div>
            </div>

            <div className="fb-card rounded-xl p-5">
              <div className="text-xs font-semibold text-[#65676B]">Kredit Terpakai</div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#050505]">
                {formatNumber(overview.metrics.totalCreditsUsed)}
              </div>
              <div className="mt-1 text-xs text-[#65676B]">Dari seluruh pengguna</div>
            </div>

            <div className="fb-card rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#65676B]">
                <span>Status Gemini TTS</span>
                <Activity className="h-4 w-4 text-[#1877F2]" />
              </div>
              <div className="mt-2 text-lg font-bold text-[#050505]">
                {overview.providerHealth.configured
                  ? overview.providerHealth.status === 'connected'
                    ? 'Terkonfigurasi'
                    : overview.providerHealth.status === 'cooldown'
                    ? 'Cooldown'
                    : overview.providerHealth.status === 'rate_limited'
                    ? 'Batas Kuota'
                    : 'Perlu Dicek'
                  : 'Belum Diatur'}
              </div>
              <div className="mt-1 text-xs text-[#65676B] font-mono tabular-nums">
                {overview.metrics.apiSuccessCalls} sukses · {overview.metrics.avgLatencyMs} ms
              </div>
            </div>
          </div>

          <div className="fb-card rounded-xl p-5">
            <h2 className="text-base font-bold text-[#050505] mb-3">Aktivitas Platform Terbaru</h2>
            <div className="divide-y divide-[#E4E6EB]">
              {overview.recentLogs.map((l: any) => (
                <div key={l.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <span className="text-sm text-[#050505]">{l.summary}</span>
                  <span className="text-[11px] font-mono tabular-nums text-[#65676B] whitespace-nowrap">
                    {formatDateId(l.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {!loading && tab === 'users' && (
        <div className="fb-card rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F8FA] text-[#65676B] border-b border-[#E4E6EB]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Pengguna</th>
                  <th className="px-5 py-3 font-semibold">Peran</th>
                  <th className="px-5 py-3 font-semibold text-right">Saldo Kredit</th>
                  <th className="px-5 py-3 font-semibold text-right">Audio</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EB]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-[#050505]">{u.name}</div>
                      <div className="text-[#65676B]">{u.email}</div>
                    </td>
                    <td className="px-5 py-3.5 text-[#050505]">
                      {u.role === 'admin' ? 'Administrator' : 'User'}
                    </td>
                    <td className="px-5 py-3.5 font-mono tabular-nums text-right font-semibold text-[#050505]">
                      {formatNumber(u.balance)}
                    </td>
                    <td className="px-5 py-3.5 font-mono tabular-nums text-right text-[#65676B]">
                      {formatNumber(u.total_audios)}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={u.is_active ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                        {u.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setAdjustTarget({ id: u.id, email: u.email })}
                        className="px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white font-semibold cursor-pointer"
                      >
                        Atur Kredit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleUserActive(u)}
                        className="px-3 py-1.5 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505] font-semibold cursor-pointer"
                      >
                        {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && tab === 'api' && apiHealth && (
        <div className="space-y-4">
          <div className="fb-card rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#050505]">Integrasi Server Google Gemini TTS</h2>
                <p className="mt-1 text-xs text-[#65676B] max-w-xl">
                  Kunci API dikelola terpusat di environment server (<span className="font-mono">Settings &gt; Secrets</span>) dan tidak pernah dikirim ke browser. Gunakan tombol di kanan untuk menguji konektivitas secara langsung.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTestApi}
                disabled={testingApi}
                className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {testingApi && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Uji Koneksi TTS</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#E4E6EB] text-xs">
              <div>
                <div className="text-[#65676B]">Status Koneksi</div>
                <div className="mt-1 font-bold text-[#050505]">
                  {apiHealth.providerHealth.configured
                    ? apiHealth.providerHealth.status.toUpperCase()
                    : 'BELUM DIKONFIGURASI'}
                </div>
              </div>
              <div>
                <div className="text-[#65676B]">Kebijakan Retry / Backoff</div>
                <div className="mt-1 font-bold text-[#050505]">
                  {apiHealth.policy.autoRetryEnabled ? `Aktif (maks ${apiHealth.policy.maxRetries}×)` : 'Nonaktif'} ·
                  Cooldown {apiHealth.policy.cooldownSeconds}s
                </div>
              </div>
              <div>
                <div className="text-[#65676B]">Voice Replication / Extended Library</div>
                <div className="mt-1 font-semibold text-[#65676B]">Belum tersedia</div>
              </div>
            </div>
          </div>

          <div className="fb-card rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E6EB]">
              <h3 className="text-sm font-bold text-[#050505]">Log Pemakaian Google API</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F8FA] text-[#65676B] border-b border-[#E4E6EB]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Waktu</th>
                    <th className="px-5 py-3 font-semibold">Operasi</th>
                    <th className="px-5 py-3 font-semibold">Model</th>
                    <th className="px-5 py-3 font-semibold text-right">HTTP</th>
                    <th className="px-5 py-3 font-semibold text-right">Latensi</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6EB]">
                  {apiHealth.logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-[#65676B]">
                        Belum ada log panggilan API.
                      </td>
                    </tr>
                  ) : (
                    apiHealth.logs.map((l: any) => (
                      <tr key={l.id}>
                        <td className="px-5 py-3 font-mono tabular-nums text-[#65676B] whitespace-nowrap">
                          {formatDateId(l.created_at)}
                        </td>
                        <td className="px-5 py-3 text-[#050505]">{l.operation}</td>
                        <td className="px-5 py-3 font-mono text-[#65676B]">{l.model_id}</td>
                        <td className="px-5 py-3 font-mono tabular-nums text-right text-[#65676B]">
                          {l.http_status ?? '—'}
                        </td>
                        <td className="px-5 py-3 font-mono tabular-nums text-right text-[#65676B]">
                          {l.latency_ms} ms
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={
                              l.status === 'success'
                                ? 'text-emerald-700 font-semibold'
                                : l.status === 'rate_limited' || l.status === 'cooldown'
                                ? 'text-amber-700 font-semibold'
                                : 'text-rose-700 font-semibold'
                            }
                          >
                            {l.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!loading && tab === 'voices' && voiceData && (
        <div className="space-y-4">
          <div className="fb-card rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E6EB]">
              <h2 className="text-sm font-bold text-[#050505]">Suara Default Google Gemini TTS</h2>
            </div>
            <div className="divide-y divide-[#E4E6EB]">
              {voiceData.voices.map((v) => (
                <div key={v.id} className="px-6 py-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-[#050505]">
                      {v.display_name} ({v.voice_key})
                    </div>
                    <div className="text-xs text-[#65676B] mt-0.5">
                      {v.gender === 'female' ? 'Wanita' : 'Pria'} · {v.recommended_style} · {v.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSystemVoice(v)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      v.is_active ? 'bg-[#E4E6EB] text-[#050505]' : 'bg-[#1877F2] text-white'
                    }`}
                  >
                    {v.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="fb-card rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E6EB]">
              <h2 className="text-sm font-bold text-[#050505]">Suara Kustom &amp; Bukti Persetujuan Pengguna</h2>
            </div>
            {voiceData.userVoices.length === 0 ? (
              <div className="p-6 text-xs text-[#65676B]">Belum ada suara kustom yang diunggah.</div>
            ) : (
              <div className="divide-y divide-[#E4E6EB]">
                {voiceData.userVoices.map((uv) => (
                  <div key={uv.id} className="px-6 py-4 text-xs">
                    <div className="font-bold text-[#050505]">
                      {uv.name} · {uv.source_type} · {uv.status}
                    </div>
                    <div className="text-[#65676B] mt-0.5">
                      Pemilik Akun: {uv.owner_user_name} ({uv.owner_email})
                      {uv.consent_owner && ` · Persetujuan Pemilik Suara: ${uv.consent_owner} (${formatDateId(uv.consented_at)})`}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && tab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((p) => (
            <div key={p.id} className="fb-card rounded-xl p-5 space-y-2">
              <div className="text-xs font-semibold text-[#1877F2]">{p.audience_label}</div>
              <div className="text-lg font-bold text-[#050505]">{p.name}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#050505]">{formatRupiah(p.price_idr)}</div>
              <div className="text-xs text-[#65676B]">
                {formatNumber(p.credits_amount)} kredit · Maks {formatNumber(p.max_chars_per_gen)} karakter · {p.duration_days} hari
              </div>
              <p className="text-xs text-[#65676B] pt-1">{p.description}</p>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === 'audios' && (
        <div className="fb-card rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F8FA] text-[#65676B] border-b border-[#E4E6EB]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Judul</th>
                  <th className="px-5 py-3 font-semibold">Pengguna</th>
                  <th className="px-5 py-3 font-semibold">Suara</th>
                  <th className="px-5 py-3 font-semibold text-right">Durasi</th>
                  <th className="px-5 py-3 font-semibold text-right">Kredit</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EB]">
                {audios.map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3 font-semibold text-[#050505]">{a.title}</td>
                    <td className="px-5 py-3 text-[#65676B]">{a.user_email}</td>
                    <td className="px-5 py-3 text-[#050505]">{a.voice_name}</td>
                    <td className="px-5 py-3 font-mono tabular-nums text-right text-[#65676B]">
                      {formatDuration(a.duration_seconds)}
                    </td>
                    <td className="px-5 py-3 font-mono tabular-nums text-right text-[#050505]">
                      {formatNumber(a.credits_charged)}
                    </td>
                    <td className="px-5 py-3 text-[#050505] font-medium">{a.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && tab === 'settings' && (
        <div className="fb-card rounded-xl p-6 max-w-2xl space-y-4">
          <h2 className="text-base font-bold text-[#050505]">Pengaturan Aplikasi &amp; Tarif Kredit</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { key: 'credits_per_char', label: 'Kredit per Karakter' },
              { key: 'min_credits_per_gen', label: 'Minimum Kredit per Generate' },
              { key: 'max_chars_per_gen', label: 'Maks Karakter per Generate' },
              { key: 'signup_bonus_credits', label: 'Bonus Kredit Pengguna Baru' },
              { key: 'max_retries', label: 'Maks Retry Error 5xx' },
              { key: 'cooldown_seconds', label: 'Durasi Cooldown (detik)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-semibold text-[#050505] mb-1">{field.label}</label>
                <input
                  type="number"
                  value={settings[field.key] ?? ''}
                  onChange={(e) => setSettings((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3 py-2 text-sm font-mono tabular-nums text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={saveGlobalSettings}
            className="px-5 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white cursor-pointer"
          >
            Simpan Pengaturan
          </button>
        </div>
      )}

      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm bg-white text-[#050505] rounded-2xl border border-[#E4E6EB] shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold">Atur Kredit · {adjustTarget.email}</h3>
            <div>
              <label className="block text-xs font-semibold text-[#050505] mb-1">Nominal (+/-)</label>
              <input
                type="number"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3 py-2 text-sm font-mono tabular-nums text-[#050505]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#050505] mb-1">Keterangan</label>
              <input
                type="text"
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3 py-2 text-sm text-[#050505]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-3.5 py-2 text-xs font-semibold text-[#65676B] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={submitCreditAdjust}
                className="px-4 py-2 rounded-lg bg-[#1877F2] text-xs font-bold text-white cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
