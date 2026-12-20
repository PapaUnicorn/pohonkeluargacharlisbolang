import { useCallback, useEffect, useState } from 'react';
import {
  CloudUpload,
  ExternalLink,
  FileDown,
  FileJson,
  FileText,
  FolderOpen,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  createDriveJsonFile,
  deleteDriveFile,
  DriveAuthExpiredError,
  ensureFamilyTreeFolder,
  listFamilyTreeDriveFiles,
  readDriveJsonFile,
  updateDriveJsonFile,
  uploadDrivePdfFile,
  type DriveFileSummary,
} from '../lib/googleDrive';
import { buildExportPayload, importPayloadToFirestore, updateFamilyMetadata } from '../lib/familyService';
import { buildFamilyTreePdfBlob } from '../lib/pdfExport';
import type { FamilyMember, FamilyMetadata } from '../types/family';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmDialog } from './ConfirmDialog';

interface GoogleDriveModalProps {
  open: boolean;
  family: FamilyMetadata;
  members: FamilyMember[];
  driveAccessToken: string | null;
  userId: string | null;
  isAdmin: boolean;
  onClose: () => void;
  onReconnectGoogle: () => Promise<string | null>;
  onTokenExpired: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  action: () => Promise<void>;
}

export function GoogleDriveModal({
  open,
  family,
  members,
  driveAccessToken,
  userId,
  isAdmin,
  onClose,
  onReconnectGoogle,
  onTokenExpired,
  onNotify,
}: GoogleDriveModalProps) {
  const [files, setFiles] = useState<DriveFileSummary[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [working, setWorking] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [error, setError] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  useEffect(() => {
    if (open) {
      const slug = (family.title || 'silsilah-keluarga')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40);
      setNewFileName(`${slug || 'silsilah-keluarga'}-${new Date().toISOString().slice(0, 10)}.json`);
      setError('');
    }
  }, [open, family.title]);

  const loadFiles = useCallback(async () => {
    if (!driveAccessToken) return;
    setLoadingFiles(true);
    setError('');
    try {
      const list = await listFamilyTreeDriveFiles(driveAccessToken);
      setFiles(list);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        onTokenExpired();
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Gagal memuat berkas dari Google Drive.');
      }
    } finally {
      setLoadingFiles(false);
    }
  }, [driveAccessToken, onTokenExpired]);

  useEffect(() => {
    if (open && driveAccessToken) {
      void loadFiles();
    }
  }, [open, driveAccessToken, loadFiles]);

  if (!open) return null;

  const ensureToken = async (): Promise<string | null> => {
    if (driveAccessToken) return driveAccessToken;
    const token = await onReconnectGoogle();
    return token;
  };

  const handleSaveNewJson = async () => {
    setWorking(true);
    setError('');
    try {
      const token = await ensureToken();
      if (!token) return;
      const folderId = await ensureFamilyTreeFolder(token);
      const payload = buildExportPayload(family, members);
      const targetName = newFileName.trim() || `silsilah-keluarga-${new Date().toISOString().slice(0, 10)}.json`;
      const created = await createDriveJsonFile(token, targetName, payload, folderId);

      if (isAdmin && userId) {
        await updateFamilyMetadata(
          family.id,
          {
            driveFileId: created.id,
            driveFileName: created.name,
            driveSyncedAt: new Date().toISOString(),
          },
          userId
        );
      }
      onNotify(`Data silsilah disimpan ke Google Drive sebagai "${created.name}".`, 'success');
      await loadFiles();
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) onTokenExpired();
      setError(err instanceof Error ? err.message : 'Gagal menyimpan ke Google Drive.');
    } finally {
      setWorking(false);
    }
  };

  const requestUpdateLinkedJson = () => {
    if (!family.driveFileId) return;
    const targetName = family.driveFileName || 'berkas Google Drive terkait';
    setPendingConfirm({
      title: 'Perbarui Berkas di Google Drive?',
      description: `Isi berkas "${targetName}" di Google Drive akan ditimpa dengan data silsilah terbaru (${members.length} anggota).`,
      confirmLabel: 'Perbarui Berkas',
      action: async () => {
        setWorking(true);
        setError('');
        try {
          const token = await ensureToken();
          if (!token || !family.driveFileId) return;
          const payload = buildExportPayload(family, members);
          const updated = await updateDriveJsonFile(token, family.driveFileId, payload);
          if (isAdmin && userId) {
            await updateFamilyMetadata(
              family.id,
              {
                driveFileId: updated.id,
                driveFileName: updated.name,
                driveSyncedAt: new Date().toISOString(),
              },
              userId
            );
          }
          onNotify(`Berkas "${updated.name}" berhasil diperbarui di Google Drive.`, 'success');
          await loadFiles();
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) onTokenExpired();
          setError(err instanceof Error ? err.message : 'Gagal memperbarui berkas Google Drive.');
        } finally {
          setWorking(false);
        }
      },
    });
  };

  const handleSavePdfToDrive = async () => {
    setWorking(true);
    setError('');
    try {
      const token = await ensureToken();
      if (!token) return;
      const folderId = await ensureFamilyTreeFolder(token);
      const { blob, fileName } = await buildFamilyTreePdfBlob(family, members);
      const uploaded = await uploadDrivePdfFile(token, fileName, blob, folderId);
      onNotify(`PDF "${uploaded.name}" berhasil disimpan ke Google Drive.`, 'success');
      await loadFiles();
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) onTokenExpired();
      setError(err instanceof Error ? err.message : 'Gagal mengunggah PDF ke Google Drive.');
    } finally {
      setWorking(false);
    }
  };

  const requestRestoreFile = (file: DriveFileSummary) => {
    if (!isAdmin || !userId) {
      setError('Hanya Admin yang dapat memulihkan data silsilah dari Google Drive.');
      return;
    }
    setPendingConfirm({
      title: 'Pulihkan Data dari Google Drive?',
      description: `Data silsilah keluarga saat ini (${members.length} anggota) akan digantikan dengan isi berkas "${file.name}".`,
      confirmLabel: 'Pulihkan Sekarang',
      danger: true,
      action: async () => {
        setWorking(true);
        setError('');
        try {
          const token = await ensureToken();
          if (!token) return;
          const payload = await readDriveJsonFile(token, file.id);
          const count = await importPayloadToFirestore(family.id, userId, payload, {
            fileId: file.id,
            fileName: file.name,
          });
          onNotify(`${count} anggota keluarga berhasil dimuat dari "${file.name}".`, 'success');
          onClose();
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) onTokenExpired();
          setError(err instanceof Error ? err.message : 'Gagal memuat berkas dari Google Drive.');
        } finally {
          setWorking(false);
        }
      },
    });
  };

  const requestDeleteFile = (file: DriveFileSummary) => {
    setPendingConfirm({
      title: 'Hapus Berkas dari Google Drive?',
      description: `Berkas "${file.name}" akan dihapus permanen dari Google Drive Anda.`,
      confirmLabel: 'Hapus Berkas',
      danger: true,
      action: async () => {
        setWorking(true);
        setError('');
        try {
          const token = await ensureToken();
          if (!token) return;
          await deleteDriveFile(token, file.id);
          onNotify(`Berkas "${file.name}" telah dihapus dari Google Drive.`, 'success');
          await loadFiles();
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) onTokenExpired();
          setError(err instanceof Error ? err.message : 'Gagal menghapus berkas Google Drive.');
        } finally {
          setWorking(false);
        }
      },
    });
  };

  const handleDownloadLocalJson = () => {
    const payload = buildExportPayload(family, members);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = newFileName.trim() || 'silsilah-keluarga.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B18]/45 backdrop-blur-[2px] p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gdrive-modal-title"
      >
        <div className="bg-white border border-[#E0D8CC] rounded-xl w-full max-w-xl max-h-[88vh] flex flex-col shadow-[0_20px_50px_rgba(31,27,24,0.2)] animate-panel-enter">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE3D7]">
            <div>
              <h2 id="gdrive-modal-title" className="font-serif text-xl font-semibold text-[#1F1B18]">
                Penyimpanan Google Drive
              </h2>
              <p className="text-xs text-[#786F65] mt-0.5">
                Cadangkan data silsilah (JSON) dan PDF ke folder khusus di Google Drive Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel Google Drive"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5C5349] hover:bg-[#F3EFE7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto soft-scroll px-6 py-5 space-y-6">
            {!driveAccessToken ? (
              <div className="p-6 rounded-xl bg-[#F8F5EF] border border-[#E0D8CC] text-center space-y-4">
                <FolderOpen className="w-9 h-9 text-[#1B4D3E] mx-auto" />
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#1F1B18]">
                    Hubungkan Akun Google Drive
                  </h3>
                  <p className="text-xs text-[#5C5349] leading-relaxed mt-1 max-w-sm mx-auto">
                    Izinkan aplikasi mengakses berkas yang dibuat oleh aplikasi ini di Google Drive Anda untuk menyimpan cadangan data keluarga dan dokumen PDF.
                  </p>
                </div>
                <div className="max-w-xs mx-auto">
                  <GoogleSignInButton
                    onClick={async () => {
                      setError('');
                      try {
                        await onReconnectGoogle();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Gagal terhubung ke Google Drive.');
                      }
                    }}
                    label="Hubungkan Google Drive"
                  />
                </div>
              </div>
            ) : (
              <>
                {/* Save Actions */}
                <div className="space-y-3">
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label htmlFor="drive-filename" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                        Nama Berkas Cadangan Baru
                      </label>
                      <input
                        id="drive-filename"
                        type="text"
                        value={newFileName}
                        onChange={(e) => setNewFileName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={working || members.length === 0}
                      onClick={handleSaveNewJson}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <CloudUpload className="w-4 h-4" />
                      Simpan Baru
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {family.driveFileId && (
                      <button
                        type="button"
                        disabled={working || members.length === 0}
                        onClick={requestUpdateLinkedJson}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4CBBF] bg-white text-xs font-medium text-[#1F1B18] hover:border-[#1B4D3E] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#1B4D3E]" />
                        Perbarui: {family.driveFileName || 'Berkas Tersinkron'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={working || members.length === 0}
                      onClick={handleSavePdfToDrive}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4CBBF] bg-white text-xs font-medium text-[#1F1B18] hover:border-[#8C6239] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#8C6239]" />
                      Simpan PDF ke Drive
                    </button>

                    <button
                      type="button"
                      disabled={members.length === 0}
                      onClick={handleDownloadLocalJson}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4CBBF] bg-white text-xs font-medium text-[#5C5349] hover:text-[#1F1B18] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Unduh JSON
                    </button>
                  </div>
                </div>

                {/* Files List */}
                <div className="pt-4 border-t border-[#EAE3D7]">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-semibold text-[#1F1B18]">
                      Berkas di Google Drive Anda ({files.length})
                    </h3>
                    <button
                      type="button"
                      onClick={loadFiles}
                      disabled={loadingFiles}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4D3E] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                      Muat Ulang
                    </button>
                  </div>

                  {loadingFiles ? (
                    <div className="py-8 text-center text-xs text-[#786F65]">
                      Mengambil daftar berkas dari Google Drive...
                    </div>
                  ) : files.length === 0 ? (
                    <div className="py-8 text-center border border-dashed border-[#D4CBBF] rounded-lg text-xs text-[#786F65]">
                      Belum ada berkas cadangan silsilah yang disimpan oleh aplikasi ini di Google Drive.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EDE7DD] border border-[#E0D8CC] rounded-lg bg-[#FAF8F4]/50">
                      {files.map((file) => {
                        const isJson = file.mimeType === 'application/json';
                        const modDate = file.modifiedTime
                          ? new Date(file.modifiedTime).toLocaleString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';
                        return (
                          <div
                            key={file.id}
                            className="flex items-center gap-3 px-3.5 py-3 hover:bg-white transition-colors"
                          >
                            {isJson ? (
                              <FileJson className="w-5 h-5 text-[#1B4D3E] shrink-0" />
                            ) : (
                              <FileText className="w-5 h-5 text-[#8C6239] shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium text-[#1F1B18] truncate">
                                {file.name}
                              </div>
                              <div className="text-[11px] text-[#786F65] tabular-nums">
                                {isJson ? 'Cadangan Data' : 'Dokumen PDF'}
                                {modDate ? ` · ${modDate}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isJson && isAdmin && (
                                <button
                                  type="button"
                                  disabled={working}
                                  onClick={() => requestRestoreFile(file)}
                                  className="px-2.5 py-1.5 rounded-md border border-[#D4CBBF] bg-white text-[11px] font-medium text-[#1B4D3E] hover:border-[#1B4D3E] cursor-pointer"
                                >
                                  Pulihkan
                                </button>
                              )}
                              {file.webViewLink && (
                                <a
                                  href={file.webViewLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Buka ${file.name} di Google Drive`}
                                  className="p-1.5 rounded-md text-[#5C5349] hover:text-[#1F1B18] hover:bg-[#EFECE6]"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={working}
                                onClick={() => requestDeleteFile(file)}
                                aria-label={`Hapus ${file.name}`}
                                className="p-1.5 rounded-md text-[#5C5349] hover:text-[#8F2D1E] hover:bg-[#FCF3F1] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-[#FCF3F1] border border-[#E6C5BE] text-xs text-[#8F2D1E]">
                {error}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Lanjutkan'}
        danger={pendingConfirm?.danger}
        loading={working}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          const action = pendingConfirm?.action;
          setPendingConfirm(null);
          if (action) await action();
        }}
      />
    </>
  );
}
