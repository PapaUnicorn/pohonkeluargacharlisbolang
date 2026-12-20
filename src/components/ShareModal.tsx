import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Trash2, UserPlus, X } from 'lucide-react';
import {
  addAdminByUid,
  listAdmins,
  removeAdminByUid,
  updateFamilyMetadata,
} from '../lib/familyService';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIELD_LIMITS,
  type FamilyMetadata,
} from '../types/family';

interface ShareModalProps {
  open: boolean;
  family: FamilyMetadata;
  isAdmin: boolean;
  currentUserId: string | null;
  currentUserEmail: string | null;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function ShareModal({
  open,
  family,
  isAdmin,
  currentUserId,
  currentUserEmail,
  onClose,
  onNotify,
}: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [title, setTitle] = useState(family.title);
  const [description, setDescription] = useState(family.description);
  const [savingMeta, setSavingMeta] = useState(false);

  const [admins, setAdmins] = useState<Array<{ uid: string; email: string; displayName: string }>>([]);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [loadingAdmins, setLoadingAdmins] = useState(false);

  const shareUrl = `${window.location.origin}${window.location.pathname}`;

  useEffect(() => {
    if (!open) return;
    setTitle(family.title);
    setDescription(family.description);
    setCopied(false);
    if (isAdmin) {
      setLoadingAdmins(true);
      listAdmins()
        .then(setAdmins)
        .catch(() => setAdmins([]))
        .finally(() => setLoadingAdmins(false));
    }
  }, [open, family.title, family.description, isAdmin]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onNotify('Tautan silsilah keluarga berhasil disalin.', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onNotify('Gagal menyalin otomatis. Silakan salin tautan dari kotak di atas.', 'error');
    }
  };

  const handleSaveMeta = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingMeta(true);
    try {
      await updateFamilyMetadata(family.id, { title, description }, currentUserId ?? undefined);
      onNotify('Judul & deskripsi silsilah keluarga diperbarui.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui info keluarga.', 'error');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !newAdminUid.trim() || !newAdminEmail.trim()) return;
    try {
      await addAdminByUid(newAdminUid, newAdminEmail, newAdminEmail.split('@')[0], currentUserId);
      setNewAdminUid('');
      setNewAdminEmail('');
      const refreshed = await listAdmins();
      setAdmins(refreshed);
      onNotify('Admin tambahan berhasil didaftarkan.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menambahkan admin.', 'error');
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    try {
      await removeAdminByUid(uid);
      setAdmins((prev) => prev.filter((a) => a.uid !== uid));
      onNotify('Hak admin dihapus.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus admin.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B18]/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="bg-white border border-[#E0D8CC] rounded-xl w-full max-w-lg max-h-[88vh] flex flex-col shadow-[0_20px_50px_rgba(31,27,24,0.2)] animate-panel-enter">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE3D7]">
          <div>
            <h2 id="share-modal-title" className="font-serif text-xl font-semibold text-[#1F1B18]">
              Bagikan Silsilah Keluarga
            </h2>
            <p className="text-xs text-[#786F65] mt-0.5">
              Seluruh anggota keluarga dapat membuka tautan ini untuk melihat pohon keluarga.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela bagikan"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5C5349] hover:bg-[#F3EFE7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto soft-scroll px-6 py-5 space-y-6">
          {/* Share Link */}
          <div>
            <label htmlFor="share-link-input" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
              Tautan Keluarga (Hanya Lihat)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="share-link-input"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 px-3.5 py-2.5 text-xs font-mono rounded-lg border border-[#D4CBBF] bg-[#FAF8F4] text-[#3F3A35] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-xs font-semibold hover:bg-[#143B30] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Disalin' : 'Salin Tautan'}
              </button>
            </div>
            <p className="text-[11px] text-[#786F65] mt-2">
              Hanya akun Admin yang terdaftar yang dapat mengedit atau menghapus data anggota keluarga.
            </p>
          </div>

          {/* Admin Settings: Family Metadata */}
          {isAdmin && (
            <form onSubmit={handleSaveMeta} className="pt-5 border-t border-[#EAE3D7] space-y-3">
              <h3 className="text-xs font-semibold text-[#1F1B18]">Identitas Silsilah Keluarga</h3>
              <div>
                <label htmlFor="family-title" className="block text-[11px] font-medium text-[#5C5349] mb-1">
                  Judul Pohon Keluarga
                </label>
                <input
                  id="family-title"
                  type="text"
                  maxLength={FIELD_LIMITS.familyTitle}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                />
              </div>
              <div>
                <label htmlFor="family-desc" className="block text-[11px] font-medium text-[#5C5349] mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  id="family-desc"
                  rows={2}
                  maxLength={FIELD_LIMITS.familyDescription}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingMeta}
                  className="px-4 py-2 rounded-lg border border-[#1B4D3E] text-[#1B4D3E] text-xs font-semibold hover:bg-[#E9F0ED] transition-colors cursor-pointer"
                >
                  {savingMeta ? 'Menyimpan...' : 'Simpan Judul & Deskripsi'}
                </button>
              </div>
            </form>
          )}

          {/* Admin Registry */}
          {isAdmin && (
            <div className="pt-5 border-t border-[#EAE3D7] space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-[#1F1B18]">Daftar Admin Pengelola</h3>
                <p className="text-[11px] text-[#786F65] mt-0.5">
                  Admin utama: <span className="font-medium text-[#3F3A35]">{BOOTSTRAPPED_ADMIN_EMAIL}</span>
                </p>
              </div>

              {loadingAdmins ? (
                <p className="text-xs text-[#786F65]">Memuat daftar admin...</p>
              ) : (
                <div className="space-y-1.5">
                  {admins.map((a) => (
                    <div
                      key={a.uid}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FAF8F4] border border-[#E0D8CC] text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#1F1B18] truncate">{a.email || a.displayName}</div>
                        <div className="text-[10px] font-mono text-[#786F65] truncate">UID: {a.uid}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAdmin(a.uid)}
                        aria-label={`Hapus admin ${a.email}`}
                        className="p-1.5 text-[#5C5349] hover:text-[#8F2D1E] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {admins.length === 0 && (
                    <p className="text-[11px] text-[#786F65]">
                      Belum ada admin tambahan. Anda ({currentUserEmail}) sudah memiliki akses penuh.
                    </p>
                  )}
                </div>
              )}

              <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
                <input
                  type="text"
                  placeholder="UID Pengguna"
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  className="sm:col-span-5 px-3 py-2 text-xs rounded-lg border border-[#D4CBBF] bg-white focus:outline-none focus:border-[#1B4D3E]"
                />
                <input
                  type="email"
                  placeholder="Email Google"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  className="sm:col-span-5 px-3 py-2 text-xs rounded-lg border border-[#D4CBBF] bg-white focus:outline-none focus:border-[#1B4D3E]"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2 py-2 rounded-lg bg-[#1B4D3E] text-white text-xs font-semibold hover:bg-[#143B30] cursor-pointer"
                  aria-label="Tambah admin"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
