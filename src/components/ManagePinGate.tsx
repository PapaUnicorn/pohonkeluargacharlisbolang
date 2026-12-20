import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Lock, RefreshCw, ShieldCheck, Unlock } from 'lucide-react';
import {
  AdminPinApiError,
  fetchAdminPinStatus,
  setupAdminPin,
  verifyAdminPin,
  type AdminPinStatus,
} from '../lib/adminPin';
import { GoogleSignInButton } from './GoogleSignInButton';

interface ManagePinGateProps {
  onUnlocked: () => void;
  onBackToTree: () => void;
  isGoogleAdmin?: boolean;
  googleAuthLoading?: boolean;
  onGoogleAdminSignIn?: () => Promise<void>;
}

export function ManagePinGate({
  onUnlocked,
  onBackToTree,
  isGoogleAdmin = false,
  googleAuthLoading = false,
  onGoogleAdminSignIn,
}: ManagePinGateProps) {
  const [status, setStatus] = useState<AdminPinStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [serverUnavailable, setServerUnavailable] = useState(false);
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const unlockAfterGoogleRef = useRef(false);

  const loadStatus = useCallback(() => {
    setLoadingStatus(true);
    setServerUnavailable(false);
    setError('');
    fetchAdminPinStatus()
      .then((res) => {
        setStatus(res);
        setServerUnavailable(false);
      })
      .catch((err) => {
        setStatus(null);
        setServerUnavailable(true);
        setError(
          err instanceof AdminPinApiError
            ? err.message
            : 'Tidak dapat memeriksa status kode pada server.'
        );
      })
      .finally(() => setLoadingStatus(false));
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (serverUnavailable && isGoogleAdmin && unlockAfterGoogleRef.current) {
      unlockAfterGoogleRef.current = false;
      onUnlocked();
    }
  }, [serverUnavailable, isGoogleAdmin, onUnlocked]);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim();
    if (cleaned.length < 4) {
      setError('Masukkan kode minimal 4 karakter.');
      return;
    }
    setWorking(true);
    setError('');
    try {
      await verifyAdminPin(cleaned);
      setCode('');
      onUnlocked();
    } catch (err) {
      if (err instanceof AdminPinApiError && err.code === 'SERVER_UNAVAILABLE') {
        setServerUnavailable(true);
      }
      setError(err instanceof Error ? err.message : 'Kode salah. Silakan coba lagi.');
    } finally {
      setWorking(false);
    }
  };

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim();
    if (cleaned.length < 4 || cleaned.length > 24) {
      setError('Kode harus terdiri dari 4 hingga 24 karakter.');
      return;
    }
    if (cleaned !== confirmCode.trim()) {
      setError('Konfirmasi kode tidak cocok.');
      return;
    }
    setWorking(true);
    setError('');
    try {
      await setupAdminPin(cleaned);
      setCode('');
      setConfirmCode('');
      onUnlocked();
    } catch (err) {
      if (err instanceof AdminPinApiError && err.code === 'SERVER_UNAVAILABLE') {
        setServerUnavailable(true);
      }
      setError(err instanceof Error ? err.message : 'Gagal membuat kode.');
    } finally {
      setWorking(false);
    }
  };

  const handleGoogleUnlock = async () => {
    if (isGoogleAdmin) {
      onUnlocked();
      return;
    }
    if (!onGoogleAdminSignIn) return;
    setError('');
    unlockAfterGoogleRef.current = true;
    try {
      await onGoogleAdminSignIn();
    } catch (err) {
      unlockAfterGoogleRef.current = false;
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.');
    }
  };

  const isSetupMode = !serverUnavailable && status !== null && !status.configured;

  return (
    <div className="h-full overflow-y-auto flex items-center justify-center p-5 bg-[#F8F5EF]">
      <div className="w-full max-w-sm bg-white border border-[#E0D8CC] rounded-xl p-7 shadow-[0_8px_28px_rgba(31,27,24,0.06)] space-y-5 animate-panel-enter">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-full bg-[#F3EFE7] text-[#1B4D3E] flex items-center justify-center mx-auto">
            {serverUnavailable ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <Lock className="w-5 h-5" />
            )}
          </div>
          <h1 className="font-serif text-xl font-semibold text-[#1F1B18]">
            {serverUnavailable
              ? 'Verifikasi Kode Tidak Tersedia'
              : isSetupMode
                ? 'Buat Kode Halaman Kelola'
                : 'Masukkan Kode Kelola'}
          </h1>
          <p className="text-xs text-[#6B6258] leading-relaxed">
            {serverUnavailable
              ? 'Server verifikasi kode tidak aktif di tautan ini. Anda dapat masuk dengan akun Google Admin atau coba muat ulang.'
              : isSetupMode
                ? 'Kode belum diatur di Secrets server. Buat kode sekarang untuk mengunci halaman ini (simpan permanen lewat ADMIN_PASSCODE di Settings → Secrets).'
                : 'Halaman Kelola dilindungi kode agar hanya pengelola yang dapat mengaksesnya.'}
          </p>
        </div>

        {loadingStatus ? (
          <div className="py-6 text-center text-xs text-[#786F65]">
            Memeriksa status keamanan...
          </div>
        ) : serverUnavailable ? (
          <div className="space-y-3">
            {isGoogleAdmin ? (
              <button
                type="button"
                onClick={handleGoogleUnlock}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] transition-colors cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                Lanjut sebagai Admin Google
              </button>
            ) : onGoogleAdminSignIn ? (
              <div className="flex justify-center">
                <GoogleSignInButton
                  onClick={() => void handleGoogleUnlock()}
                  disabled={googleAuthLoading}
                  label={googleAuthLoading ? 'Memproses...' : 'Masuk dengan Google Admin'}
                />
              </div>
            ) : null}

            <button
              type="button"
              onClick={loadStatus}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-xs font-semibold text-[#3F3A35] hover:border-[#1B4D3E] hover:text-[#1B4D3E] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Coba Cek Kode Lagi
            </button>
          </div>
        ) : status?.configured ? (
          <form onSubmit={handleVerify} className="space-y-3.5">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              autoComplete="off"
              aria-label="Kode halaman kelola"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Masukkan kode"
              className="w-full px-4 py-3 text-center text-base tracking-[0.25em] rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
            />
            <button
              type="submit"
              disabled={working}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              {working ? 'Memeriksa...' : 'Masuk ke Halaman Kelola'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSetup} className="space-y-3">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              autoComplete="new-password"
              aria-label="Buat kode baru"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Kode baru (min. 4 karakter)"
              className="w-full px-4 py-2.5 text-center text-sm tracking-[0.2em] rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
            />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              aria-label="Konfirmasi kode baru"
              value={confirmCode}
              onChange={(e) => setConfirmCode(e.target.value)}
              placeholder="Ulangi kode"
              className="w-full px-4 py-2.5 text-center text-sm tracking-[0.2em] rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
            />
            <button
              type="submit"
              disabled={working}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              {working ? 'Mengenkripsi...' : 'Simpan & Masuk'}
            </button>
          </form>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-[#FCF3F1] border border-[#E6C5BE] text-xs text-[#8F2D1E] text-center">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={onBackToTree}
          className="w-full py-2 text-xs font-medium text-[#6B6258] hover:text-[#1F1B18] transition-colors cursor-pointer"
        >
          Kembali ke Pohon Silsilah
        </button>
      </div>
    </div>
  );
}
