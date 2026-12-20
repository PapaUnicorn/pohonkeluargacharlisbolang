import { useEffect, useState, type FormEvent } from 'react';
import { Lock, Unlock } from 'lucide-react';
import {
  fetchAdminPinStatus,
  setupAdminPin,
  verifyAdminPin,
  type AdminPinStatus,
} from '../lib/adminPin';

interface ManagePinGateProps {
  onUnlocked: () => void;
  onBackToTree: () => void;
}

export function ManagePinGate({ onUnlocked, onBackToTree }: ManagePinGateProps) {
  const [status, setStatus] = useState<AdminPinStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoadingStatus(true);
    fetchAdminPinStatus()
      .then(setStatus)
      .catch(() => setStatus({ configured: false, source: 'unconfigured' }))
      .finally(() => setLoadingStatus(false));
  }, []);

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
      setError(err instanceof Error ? err.message : 'Gagal membuat kode.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto flex items-center justify-center p-5 bg-[#F8F5EF]">
      <div className="w-full max-w-sm bg-white border border-[#E0D8CC] rounded-xl p-7 shadow-[0_8px_28px_rgba(31,27,24,0.06)] space-y-5 animate-panel-enter">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-full bg-[#F3EFE7] text-[#1B4D3E] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-serif text-xl font-semibold text-[#1F1B18]">
            {status && !status.configured ? 'Buat Kode Halaman Kelola' : 'Masukkan Kode Kelola'}
          </h1>
          <p className="text-xs text-[#6B6258] leading-relaxed">
            {status && !status.configured
              ? 'Kode belum diatur di Secrets server. Buat kode sekarang untuk mengunci halaman ini (simpan permanen lewat ADMIN_PASSCODE di Settings → Secrets).'
              : 'Halaman Kelola dilindungi kode agar hanya pengelola yang dapat mengaksesnya.'}
          </p>
        </div>

        {loadingStatus ? (
          <div className="py-6 text-center text-xs text-[#786F65]">
            Memeriksa status keamanan...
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
