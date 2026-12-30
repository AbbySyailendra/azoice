import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  History,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Mic,
  Settings,
  Shield,
  Wallet,
  X,
} from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AdminView } from './components/AdminView';
import { AudioHistoryView } from './components/AudioHistoryView';
import { AuthView } from './components/AuthView';
import { CreditsView } from './components/CreditsView';
import { DashboardView } from './components/DashboardView';
import { PresetsView } from './components/PresetsView';
import { TtsStudioView } from './components/TtsStudioView';
import { VoiceLibraryView } from './components/VoiceLibraryView';
import { VoiceSettingsModal } from './components/VoiceSettingsModal';
import { apiFetch, setAuthToken } from './lib/api';
import {
  formatNumber,
  type AppPage,
  type AppSettings,
  type StudioConfig,
  type SystemVoice,
  type User,
  type UserVoice,
  type VoicePreset,
} from './types';

const DEFAULT_SETTINGS: AppSettings = {
  creditsPerChar: 1,
  minCreditsPerGen: 10,
  maxCharsPerGen: 3000,
  defaultModelId: 'gemini-3.8-flash-lite-tts',
  voiceReplicationEnabled: false,
  extendedLibraryEnabled: false,
};

const DEFAULT_STUDIO_CONFIG: StudioConfig = {
  category: 'female',
  voiceId: 'voice_kore',
  userVoiceId: null,
  voiceName: 'Kore',
  speakingStyle: 'Natural',
  speakingSpeed: 1.0,
  pitchMode: 'normal',
  languageCode: 'id-ID',
  modelId: 'gemini-3.8-flash-lite-tts',
  outputFormat: 'wav',
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [page, setPage] = useState<AppPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [systemVoices, setSystemVoices] = useState<SystemVoice[]>([]);
  const [myVoices, setMyVoices] = useState<UserVoice[]>([]);
  const [presets, setPresets] = useState<VoicePreset[]>([]);
  const [studioConfig, setStudioConfig] = useState<StudioConfig>(DEFAULT_STUDIO_CONFIG);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: User; settings: AppSettings }>('/api/auth/me');
      setUser(res.user);
      setSettings(res.settings);
    } catch {
      // session invalid
    }
  }, []);

  const refreshVoices = useCallback(async () => {
    try {
      const res = await apiFetch<{
        systemVoices: SystemVoice[];
        myVoices: UserVoice[];
      }>('/api/voices');
      setSystemVoices(res.systemVoices);
      setMyVoices(res.myVoices);
    } catch {
      // ignore
    }
  }, []);

  const refreshPresets = useCallback(async () => {
    try {
      const res = await apiFetch<{ presets: VoicePreset[] }>('/api/presets');
      setPresets(res.presets);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshVoices();
    refreshPresets();
  }, [user?.id, refreshVoices, refreshPresets]);

  async function handleAuthenticated(authUser: User) {
    setUser(authUser);
    setPage('studio');
    try {
      const me = await apiFetch<{ user: User; settings: AppSettings }>('/api/auth/me');
      setUser(me.user);
      setSettings(me.settings);
    } catch {
      // keep initial authUser
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setSystemVoices([]);
    setMyVoices([]);
    setPresets([]);
  }

  async function handleApplyPreset(preset: VoicePreset) {
    setStudioConfig((prev) => ({
      ...prev,
      category: preset.category,
      voiceId: preset.voice_id,
      userVoiceId: preset.user_voice_id,
      voiceName: preset.user_voice_name || preset.system_voice_name || prev.voiceName,
      speakingStyle: preset.speaking_style,
      speakingSpeed: preset.speaking_speed,
      pitchMode: preset.pitch_mode,
      modelId:
        preset.model_id === 'gemini-3.8-flash-tts'
          ? 'gemini-3.8-flash-tts'
          : 'gemini-3.8-flash-lite-tts',
    }));
    try {
      await apiFetch(`/api/presets/${encodeURIComponent(preset.id)}/touch`, { method: 'POST' });
      refreshPresets();
    } catch {
      // ignore
    }
    setPage('studio');
  }

  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  const navItems: Array<{ key: AppPage; label: string; icon: typeof LayoutDashboard }> = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'studio', label: 'TTS Studio', icon: Mic },
    { key: 'voices', label: 'Voice Library', icon: Library },
    { key: 'presets', label: 'Voice Presets', icon: Bookmark },
    { key: 'history', label: 'Audio History', icon: History },
    { key: 'credits', label: 'Kredit & Paket', icon: Wallet },
    { key: 'account', label: 'Pengaturan Akun', icon: Settings },
  ];

  if (user.role === 'admin') {
    navItems.push({ key: 'admin', label: 'Admin Panel', icon: Shield });
  }

  const currentLabel = navItems.find((i) => i.key === page)?.label ?? 'Dashboard';

  function navigateTo(next: AppPage) {
    setPage(next);
    setMobileMenuOpen(false);
  }

  return (
    <div className="min-h-screen bg-[#F0F2F5] text-[#050505] flex">
      {/* Desktop Sidebar (Bright Facebook-style Left Rail) */}
      <aside className="hidden lg:flex w-[260px] shrink-0 flex-col bg-white border-r border-[#E4E6EB] sticky top-0 h-screen">
        <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#E4E6EB] shrink-0">
          <img
            src="/src/assets/images/azoice_brand_mark_1798594786635.jpg"
            alt="AZoice Studio"
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-full object-cover shrink-0"
          />
          <span className="text-[17px] font-bold tracking-tight text-[#1877F2] whitespace-nowrap">
            AZoice Studio
          </span>
        </div>

        <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigateTo(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#E7F3FF] text-[#1877F2]'
                    : 'text-[#050505] hover:bg-[#F2F2F2]'
                }`}
              >
                <span
                  className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                    active ? 'bg-[#1877F2] text-white' : 'bg-[#E4E6EB] text-[#050505]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E4E6EB] space-y-2 shrink-0">
          <div className="px-3 py-2.5 rounded-lg bg-[#F0F2F5]">
            <div className="text-xs font-bold text-[#050505] truncate">{user.name}</div>
            <div className="text-[11px] text-[#65676B] font-mono tabular-nums mt-0.5">
              {formatNumber(user.walletBalance)} kredit
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#65676B] hover:bg-[#F2F2F2] hover:text-rose-600 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-white h-full flex flex-col border-r border-[#E4E6EB] shadow-xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E4E6EB]">
              <div className="flex items-center gap-2.5">
                <img
                  src="/src/assets/images/azoice_brand_mark_1798594786635.jpg"
                  alt="AZoice Studio"
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full object-cover"
                />
                <span className="text-base font-bold text-[#1877F2]">AZoice Studio</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="h-8 w-8 rounded-full bg-[#F0F2F5] flex items-center justify-center text-[#050505]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = page === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigateTo(item.key)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      active ? 'bg-[#E7F3FF] text-[#1877F2]' : 'text-[#050505] hover:bg-[#F2F2F2]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[#E4E6EB]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Bright Facebook Header with soft bottom shadow) */}
        <header className="h-14 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08)] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden h-9 w-9 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] flex items-center justify-center text-[#050505] shrink-0 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-[15px] font-bold text-[#050505] truncate whitespace-nowrap">
              {currentLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('credits')}
              className="text-xs font-mono tabular-nums font-semibold text-[#1877F2] hover:underline whitespace-nowrap cursor-pointer"
            >
              {formatNumber(user.walletBalance)} kredit
            </button>

            <button
              type="button"
              onClick={() => navigateTo('studio')}
              className="px-4 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              TTS Studio
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1040px] w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardView
              userName={user.name}
              onGoStudio={() => navigateTo('studio')}
              onGoHistory={() => navigateTo('history')}
            />
          )}

          {page === 'studio' && (
            <TtsStudioView
              config={studioConfig}
              settings={settings}
              walletBalance={user.walletBalance}
              presets={presets}
              onOpenSettingsModal={() => setVoiceModalOpen(true)}
              onApplyPreset={handleApplyPreset}
              onRefreshUser={refreshUser}
              onGoHistory={() => navigateTo('history')}
            />
          )}

          {page === 'voices' && (
            <VoiceLibraryView
              systemVoices={systemVoices}
              myVoices={myVoices}
              onRefresh={refreshVoices}
              onSelectForStudio={(sel) => {
                setStudioConfig((prev) => ({
                  ...prev,
                  category: sel.category,
                  voiceId: sel.voiceId,
                  userVoiceId: sel.userVoiceId,
                  voiceName: sel.voiceName,
                  speakingStyle: sel.speakingStyle,
                  speakingSpeed: sel.speakingSpeed,
                  pitchMode: sel.pitchMode,
                }));
                setPage('studio');
              }}
            />
          )}

          {page === 'presets' && (
            <PresetsView
              presets={presets}
              onRefresh={refreshPresets}
              onUsePreset={handleApplyPreset}
              onGoStudio={() => navigateTo('studio')}
            />
          )}

          {page === 'history' && <AudioHistoryView />}

          {page === 'credits' && <CreditsView />}

          {page === 'account' && <AccountView user={user} onUpdated={refreshUser} />}

          {page === 'admin' && user.role === 'admin' && <AdminView />}
        </main>
      </div>

      {/* Global Voice Settings Modal */}
      <VoiceSettingsModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        config={studioConfig}
        systemVoices={systemVoices}
        myVoices={myVoices}
        onApply={(next) => setStudioConfig(next)}
        onPresetSaved={refreshPresets}
        onVoicesChanged={refreshVoices}
      />
    </div>
  );
}
