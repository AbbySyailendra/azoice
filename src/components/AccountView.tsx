import { useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api';
import type { User } from '../types';

interface AccountViewProps {
  user: User;
  onUpdated: () => void;
}

export function AccountView({ user, onUpdated }: AccountViewProps) {
  const [name, setName] = useState(user.name);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    try {
      await apiFetch('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      });
      setProfileMsg('Profil berhasil diperbarui.');
      onUpdated();
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    setPwError(null);
    try {
      await apiFetch('/api/account/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Kata sandi berhasil diperbarui.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Gagal mengganti kata sandi.');
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="fb-card rounded-xl p-6">
        <h1 className="text-xl font-bold tracking-tight text-[#050505]">Pengaturan Akun</h1>
        <p className="mt-1 text-xs text-[#65676B]">
          {user.email} · Peran: {user.role === 'admin' ? 'Administrator' : 'Pengguna'}
        </p>

        <form onSubmit={saveProfile} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#050505] mb-1.5">Nama Lengkap</label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3.5 py-2.5 text-sm text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
            />
          </div>
          {profileMsg && <p className="text-xs text-[#1877F2] font-medium">{profileMsg}</p>}
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-xs font-bold text-white cursor-pointer"
          >
            Simpan Profil
          </button>
        </form>
      </div>

      <div className="fb-card rounded-xl p-6">
        <h2 className="text-base font-bold text-[#050505]">Ganti Kata Sandi</h2>
        <form onSubmit={savePassword} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#050505] mb-1.5">Kata Sandi Saat Ini</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3.5 py-2.5 text-sm text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#050505] mb-1.5">Kata Sandi Baru</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full rounded-lg bg-[#F0F2F5] border border-[#DDDFE2] px-3.5 py-2.5 text-sm text-[#050505] focus:outline-none focus:bg-white focus:border-[#1877F2]"
            />
          </div>
          {pwError && <p className="text-xs text-rose-600">{pwError}</p>}
          {pwMsg && <p className="text-xs text-emerald-700 font-medium">{pwMsg}</p>}
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#E4E6EB] hover:bg-[#D8DADF] text-xs font-bold text-[#050505] cursor-pointer"
          >
            Perbarui Kata Sandi
          </button>
        </form>
      </div>
    </div>
  );
}
