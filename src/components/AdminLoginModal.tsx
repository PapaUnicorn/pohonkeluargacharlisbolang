import { LogOut, ShieldCheck, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AdminLoginModalProps {
  open: boolean;
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  error: string;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AdminLoginModal({
  open,
  user,
  isAdmin,
  loading,
  error,
  onClose,
  onSignIn,
  onSignOut,
}: AdminLoginModalProps) {
  if (!open) return null;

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
              {user ? 'Akun Admin' : 'Masuk sebagai Admin'}
            </h2>
            <p className="text-xs text-[#786F65] mt-1">
              {user
                ? 'Status akses Anda untuk mengedit silsilah keluarga.'
                : 'Login dengan akun Google Admin untuk menambah, mengedit data, serta menyimpan cadangan ke Google Drive.'}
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

        {!user ? (
          <div className="space-y-4">
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={loading}
              label={loading ? 'Menghubungkan...' : 'Masuk dengan Google'}
            />
            <p className="text-[11px] text-[#786F65] leading-relaxed text-center">
              Anggota keluarga lainnya tetap dapat melihat pohon silsilah dan mencari nama tanpa perlu masuk.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#F8F5EF] border border-[#E0D8CC] space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1F1B18]">
                <ShieldCheck className={`w-4 h-4 ${isAdmin ? 'text-[#1B4D3E]' : 'text-[#8C6239]'}`} />
                {isAdmin ? 'Akses Admin Aktif' : 'Akun Pengunjung (Hanya Lihat)'}
              </div>
              <div className="text-xs text-[#5C5349] break-all">{user.email}</div>
              <div className="text-[10.5px] font-mono text-[#786F65] break-all">
                UID: {user.uid}
              </div>
              {!isAdmin && (
                <p className="text-xs text-[#8C6239] pt-2 leading-relaxed">
                  Email ini belum terdaftar sebagai Admin. Minta Admin utama menambahkan UID di atas pada menu Bagikan agar dapat mengedit data.
                </p>
              )}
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

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-[#FCF3F1] border border-[#E6C5BE] text-xs text-[#8F2D1E]">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
