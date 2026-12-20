import { useEffect, useState, type FormEvent } from 'react';
import { Lock, LogOut, ShieldCheck, Unlock, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  fetchAdminPinStatus,
  setupAdminPin,
  verifyAdminPin,
  type AdminPinStatus,
} from '../lib/adminPin';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AdminLoginModalProps {
  open: boolean;
  user: User | null;
  isAdmin: boolean;
  pinUnlocked: boolean;
  loading: boolean;
  error: string;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onPinUnlocked: () => void;
  onLockPin: () => void;
}

export function AdminLoginModal({
  open,
  user,
  isAdmin,
  pinUnlocked,
  loading,
  error,
  onClose,
  onSignIn,
  onSignOut,
  onPinUnlocked,
  onLockPin,
}: AdminLoginModalProps) {
  const [pinStatus, setPinStatus] = useState<AdminPinStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinWorking, setPinWorking] = useState(false);
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    if (!open || !user || !isAdmin || pinUnlocked) return;
    setPinInput('');
    setConfirmPinInput('');
    setPinError('');
    setLoadingStatus(true);
    fetchAdminPinStatus()
      .then(setPinStatus)
      .catch(() => setPinStatus({ configured: false, source: 'unconfigured' }))
      .finally(() => setLoadingStatus(false));
  }, [open, user, isAdmin, pinUnlocked]);

  if (!open) return null;

  const handleVerifyPin = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (cleaned.length < 4) {
      setPinError('Masukkan kode admin minimal 4 karakter.');
      return;
    }
    setPinWorking(true);
    setPinError('');
    try {
      await verifyAdminPin(cleaned);
      setPinInput('');
      onPinUnlocked();
      onClose();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Kode admin salah.');
    } finally {
      setPinWorking(false);
    }
  };

  const handleSetupPin = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (cleaned.length < 4 || cleaned.length > 24) {
      setPinError('Kode admin harus berisi 4 hingga 24 karakter.');
      return;
    }
    if (cleaned !== confirmPinInput.trim()) {
      setPinError('Konfirmasi kode admin tidak cocok.');
      return;
    }
    setPinWorking(true);
    setPinError('');
    try {
      await setupAdminPin(cleaned);
      setPinInput('');
      setConfirmPinInput('');
      onPinUnlocked();
      onClose();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Gagal membuat kode admin.');
    } finally {
      setPinWorking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B18]/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-login-title"
    >
      <div className="bg-white border border-[#E0D8CC] rounded-xl w-full max-w-md p-6 shadow-[0_20px_50px_rgba(31,27,24,0.2)] animate-panel-enter">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="admin-login-title" className="font-serif text-xl font-semibold text-[#1F1B18]">
              {!user
                ? 'Masuk sebagai Admin'
                : isAdmin && !pinUnlocked
                  ? 'Verifikasi Kode Admin'
                  : 'Akun Admin'}
            </h2>
            <p className="text-xs text-[#786F65] mt-1">
              {!user
                ? 'Langkah 1 dari 2: masuk dengan akun Google Admin untuk mengamankan basis data dan Google Drive.'
                : isAdmin && !pinUnlocked
                  ? 'Langkah 2 dari 2: masukkan kode kunci admin yang diverifikasi terenkripsi di server.'
                  : 'Status akses Anda untuk mengelola silsilah keluarga.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela login"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5C5349] hover:bg-[#F3EFE7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step 1: Google Sign-In */}
        {!user && (
          <div className="space-y-4">
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={loading}
              label={loading ? 'Menghubungkan...' : 'Masuk dengan Google'}
            />
            <p className="text-[11px] text-[#786F65] leading-relaxed text-center">
              Anggota keluarga lainnya tetap dapat melihat pohon silsilah, mencari nama, dan mengunduh PDF tanpa perlu masuk.
            </p>
          </div>
        )}

        {/* Signed in, NOT admin */}
        {user && !isAdmin && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#F8F5EF] border border-[#E0D8CC] space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1F1B18]">
                <ShieldCheck className="w-4 h-4 text-[#8C6239]" />
                Akun Pengunjung (Hanya Lihat)
              </div>
              <div className="text-xs text-[#5C5349] break-all">{user.email}</div>
              <div className="text-[10.5px] font-mono text-[#786F65] break-all">
                UID: {user.uid}
              </div>
              <p className="text-xs text-[#8C6239] pt-2 leading-relaxed">
                Email ini belum terdaftar sebagai Admin. Minta Admin utama menambahkan UID di atas pada menu Bagikan agar dapat mengedit data.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-sm font-medium text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Keluar dari Akun
            </button>
          </div>
        )}

        {/* Step 2: Admin signed in, PIN locked */}
        {user && isAdmin && !pinUnlocked && (
          <div className="space-y-4">
            <div className="px-3.5 py-2.5 rounded-lg bg-[#F8F5EF] border border-[#E0D8CC] text-xs text-[#5C5349] truncate">
              Masuk sebagai <strong className="text-[#1F1B18]">{user.email}</strong>
            </div>

            {loadingStatus ? (
              <div className="py-6 text-center text-xs text-[#786F65]">
                Memeriksa status kunci admin...
              </div>
            ) : pinStatus?.configured ? (
              <form onSubmit={handleVerifyPin} className="space-y-3.5">
                <div>
                  <label htmlFor="admin-pin-input" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                    Kode Kunci Admin
                  </label>
                  <input
                    id="admin-pin-input"
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    autoComplete="off"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Masukkan kode admin"
                    className="w-full px-3.5 py-2.5 text-sm tracking-widest rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={pinWorking}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Unlock className="w-4 h-4" />
                  {pinWorking ? 'Memverifikasi...' : 'Buka Akses Edit'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSetupPin} className="space-y-3.5">
                <p className="text-xs text-[#5C5349] leading-relaxed">
                  Kode admin belum diatur di pengaturan Secrets server. Anda dapat membuatnya sekarang (di-hash aman di server untuk sesi ini), lalu tambahkan <span className="font-mono text-[#1F1B18]">ADMIN_PASSCODE</span> di menu <strong>Settings → Secrets</strong> agar tersimpan permanen.
                </p>
                <div>
                  <label htmlFor="setup-pin-input" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                    Buat Kode Kunci Admin
                  </label>
                  <input
                    id="setup-pin-input"
                    type="password"
                    inputMode="numeric"
                    autoFocus
                    autoComplete="new-password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Minimal 4 karakter / 6 digit angka"
                    className="w-full px-3.5 py-2.5 text-sm tracking-widest rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                  />
                </div>
                <div>
                  <label htmlFor="setup-pin-confirm" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                    Konfirmasi Kode Admin
                  </label>
                  <input
                    id="setup-pin-confirm"
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value)}
                    placeholder="Ketik ulang kode admin"
                    className="w-full px-3.5 py-2.5 text-sm tracking-widest rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={pinWorking}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {pinWorking ? 'Mengenkripsi...' : 'Simpan & Buka Akses Edit'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={onSignOut}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#E0D8CC] bg-white text-xs font-medium text-[#5C5349] hover:text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar dari Akun Google
            </button>
          </div>
        )}

        {/* Admin unlocked */}
        {user && isAdmin && pinUnlocked && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#E9F0ED] border border-[#BFD0C7] space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1B4D3E]">
                <ShieldCheck className="w-4 h-4" />
                Akses Edit Admin Terbuka
              </div>
              <div className="text-xs text-[#314E43] break-all">{user.email}</div>
              <div className="text-[10.5px] font-mono text-[#4B6B5F] break-all">
                UID: {user.uid}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onLockPin();
                  onClose();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-xs font-semibold text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Kunci Edit
              </button>
              <button
                type="button"
                onClick={onSignOut}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-xs font-semibold text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </div>
        )}

        {(error || pinError) && (
          <div className="mt-4 p-3 rounded-lg bg-[#FCF3F1] border border-[#E6C5BE] text-xs text-[#8F2D1E]">
            {pinError || error}
          </div>
        )}
      </div>
    </div>
  );
}
