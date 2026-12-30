import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { User } from '../types';
import { formatNumber } from '../types';

interface AuthStatus {
  hasAdmin: boolean;
  adminBootstrapOpen: boolean;
  bootstrapPasscodeRequired: boolean;
  appName: string;
  appTagline: string;
  signupBonusCredits: number;
  ttsConfigured: boolean;
}

interface AuthViewProps {
  onAuthenticated: (user: User) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [tab, setTab] = useState<'login' | 'register' | 'admin'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AuthStatus>('/api/auth/status')
      .then((res) => {
        setStatus(res);
        if (!res.hasAdmin) {
          setTab('admin');
        }
      })
      .catch(() => {
        // leave null
      });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let endpoint = '/api/auth/login';
      let payload: Record<string, string> = { email, password };

      if (tab === 'register') {
        endpoint = '/api/auth/register';
        payload = { name, email, password };
      } else if (tab === 'admin') {
        endpoint = '/api/auth/claim-admin';
        payload = { name, email, password, passcode };
      }

      const res = await apiFetch<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentikasi gagal. Periksa kembali data Anda.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center px-4 py-10 sm:px-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
        {/* Left: Clean Facebook-inspired Brand Column */}
        <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
          <div className="inline-flex items-center gap-3">
            <img
              src="/src/assets/images/azoice_brand_mark_1798594786635.jpg"
              alt="Logo AZoice Studio"
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-xl object-cover shadow-sm"
            />
            <span className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1877F2]">
              AZoice Studio
            </span>
          </div>

          <h1 className="text-2xl sm:text-[28px] font-semibold leading-snug text-[#050505] [text-wrap:balance] max-w-lg mx-auto lg:mx-0">
            Ubah naskah menjadi suara natural berbahasa Indonesia dalam hitungan detik.
          </h1>

          <p className="text-sm sm:text-base text-[#65676B] leading-relaxed max-w-md mx-auto lg:mx-0">
            Platform Text-to-Speech dan manajemen Voice Persona bertenaga Google Gemini TTS dengan pengaturan intonasi, kecepatan audio, riwayat privat, dan kontrol kredit yang jelas.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs font-medium text-[#65676B]">
            <span>35 Suara Resmi Google</span>
            <span aria-hidden="true">·</span>
            <span>8 Gaya Intonasi</span>
            <span aria-hidden="true">·</span>
            <span>Ekspor WAV &amp; MP3</span>
          </div>
        </div>

        {/* Right: Pure White Auth Card (Classic Facebook Elevation) */}
        <div className="lg:col-span-6 w-full max-w-[430px] mx-auto">
          <div className="bg-white rounded-xl border border-[#E4E6EB] shadow-[0_2px_12px_rgba(0,0,0,0.08)] p-6 sm:p-7">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-[#050505]">
                {tab === 'login' && 'Masuk ke Studio'}
                {tab === 'register' && 'Buat Akun Baru'}
                {tab === 'admin' && 'Setup Administrator Awal'}
              </h2>
              <p className="mt-1 text-xs text-[#65676B]">
                {tab === 'login' && 'Lanjutkan produksi audio dan kelola suara favorit Anda.'}
                {tab === 'register' &&
                  `Daftar gratis dan dapatkan ${formatNumber(status?.signupBonusCredits ?? 5000)} kredit awal.`}
                {tab === 'admin' &&
                  'Daftarkan akun administrator pertama untuk mengelola pengguna, tarif, dan layanan.'}
              </p>
            </div>

            {/* Segmented Tabs */}
            <div className="flex items-center gap-1 p-1 bg-[#F0F2F5] rounded-lg mb-5">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'login' ? 'bg-white text-[#1877F2] shadow-sm' : 'text-[#65676B] hover:text-[#050505]'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'register' ? 'bg-white text-[#1877F2] shadow-sm' : 'text-[#65676B] hover:text-[#050505]'
                }`}
              >
                Daftar
              </button>
              {status?.adminBootstrapOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setTab('admin');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    tab === 'admin' ? 'bg-white text-[#1877F2] shadow-sm' : 'text-[#65676B] hover:text-[#050505]'
                  }`}
                >
                  Admin Awal
                </button>
              )}
            </div>

            {tab === 'admin' && (
              <div className="mb-4 flex items-start gap-2.5 rounded-lg bg-[#E7F3FF] border border-[#BFDBFE] p-3 text-xs text-[#1E3A8A] leading-relaxed">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#1877F2] mt-0.5" />
                <span>
                  Langkah satu kali ini membuat akun Administrator utama. Setelah dibuat, formulir ini terkunci otomatis.
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {(tab === 'register' || tab === 'admin') && (
                <div>
                  <label className="block text-xs font-semibold text-[#050505] mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Misal: Budi Santoso"
                    className="w-full rounded-lg bg-[#FFFFFF] border border-[#DDDFE2] px-3.5 py-2.5 text-sm text-[#050505] placeholder-[#8A8D91] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#E7F3FF]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#050505] mb-1">Alamat Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@domain.com"
                  className="w-full rounded-lg bg-[#FFFFFF] border border-[#DDDFE2] px-3.5 py-2.5 text-sm text-[#050505] placeholder-[#8A8D91] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#E7F3FF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#050505] mb-1">Kata Sandi</label>
                <input
                  type="password"
                  required
                  minLength={tab === 'login' ? 1 : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === 'login' ? 'Masukkan kata sandi' : 'Minimal 8 karakter'}
                  className="w-full rounded-lg bg-[#FFFFFF] border border-[#DDDFE2] px-3.5 py-2.5 text-sm text-[#050505] placeholder-[#8A8D91] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#E7F3FF]"
                />
              </div>

              {tab === 'admin' && status?.bootstrapPasscodeRequired && (
                <div>
                  <label className="block text-xs font-semibold text-[#050505] mb-1">Kode Aktivasi Server</label>
                  <input
                    type="password"
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Masukkan ADMIN_BOOTSTRAP_PASSCODE"
                    className="w-full rounded-lg bg-[#FFFFFF] border border-[#DDDFE2] px-3.5 py-2.5 text-sm text-[#050505] placeholder-[#8A8D91] focus:outline-none focus:border-[#1877F2] focus:ring-2 focus:ring-[#E7F3FF]"
                  />
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {tab === 'login' && 'Masuk'}
                  {tab === 'register' && 'Daftar & Mulai'}
                  {tab === 'admin' && 'Buat Akun Administrator'}
                </span>
              </button>
            </form>
          </div>

          <p className="mt-4 text-center text-xs text-[#65676B]">
            AZoice Studio · AI Voice Generation Platform
          </p>
        </div>
      </div>
    </div>
  );
}
