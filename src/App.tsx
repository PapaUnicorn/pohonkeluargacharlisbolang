import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  FileDown,
  FolderOpen,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  clearCachedDriveToken,
  logoutGoogle,
  parseFirestoreErrorMessage,
  signInWithGoogleForAdminAndDrive,
  subscribeAuthState,
  testFirestoreConnection,
} from './lib/firebase';
import {
  deleteFamilyMember,
  saveFamilyMember,
  seedSampleFamilyTemplate,
  subscribeFamilyMembers,
  subscribeFamilyMetadata,
} from './lib/familyService';
import { buildFamilyTreePdfBlob, triggerBlobDownload } from './lib/pdfExport';
import {
  DEFAULT_FAMILY_ID,
  formatDisplayName,
  getRoleIconMeta,
  isMemberDeceased,
  ROLE_ICONS,
  type FamilyMember,
  type FamilyMetadata,
  type MemberFormData,
} from './types/family';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FamilyTreeCanvas } from './components/FamilyTreeCanvas';
import { MemberDirectoryView } from './components/MemberDirectoryView';
import { MemberDetailDrawer } from './components/MemberDetailDrawer';
import { MemberFormModal } from './components/MemberFormModal';
import { GoogleDriveModal } from './components/GoogleDriveModal';
import { ShareModal } from './components/ShareModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { RoleAvatar } from './components/RoleAvatar';

type ViewMode = 'tree' | 'directory';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error';
}

const DEFAULT_META: FamilyMetadata = {
  id: DEFAULT_FAMILY_ID,
  title: 'Keluarga Besar Bolang',
  description: 'Arsip silsilah keluarga lintas generasi yang dapat dibagikan kepada seluruh anggota keluarga.',
  ownerId: '',
};

function FamilyTreeApp() {
  const familyId = DEFAULT_FAMILY_ID;

  // Auth & Admin state
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Firestore data state
  const [familyMeta, setFamilyMeta] = useState<FamilyMetadata>(DEFAULT_META);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState('');

  // UI view & selection state
  const [viewMode, setViewMode] = useState<ViewMode>('tree');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [highlightedMemberId, setHighlightedMemberId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ memberId: string; nonce: number } | null>(null);

  // Modals
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [formPreset, setFormPreset] = useState<Partial<MemberFormData> | null>(null);
  const [savingMember, setSavingMember] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<FamilyMember | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [seedingSample, setSeedingSample] = useState(false);

  // Toast
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  // Test Firestore connection on boot + subscribe auth
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = subscribeAuthState(({ user: u, driveAccessToken: tok, isAdmin: adm }) => {
      setUser(u);
      setDriveAccessToken(tok);
      setIsAdmin(adm);
    });
    return unsub;
  }, []);

  // Subscribe to shared public family tree & members
  useEffect(() => {
    setLoadingData(true);
    setDataError('');

    const unsubMeta = subscribeFamilyMetadata(
      familyId,
      (meta) => {
        if (meta) setFamilyMeta(meta);
        else setFamilyMeta({ ...DEFAULT_META, id: familyId });
      },
      (err) => {
        console.error('Metadata load error:', err);
      }
    );

    const unsubMembers = subscribeFamilyMembers(
      familyId,
      (list) => {
        setMembers(list);
        setLoadingData(false);
      },
      (err) => {
        setDataError(parseFirestoreErrorMessage(err));
        setLoadingData(false);
      }
    );

    return () => {
      unsubMeta();
      unsubMembers();
    };
  }, [familyId]);

  // Close search dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) ?? null,
    [members, selectedMemberId]
  );

  // Search matching
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        formatDisplayName(m).toLowerCase().includes(q) ||
        (m.nickname ?? '').toLowerCase().includes(q) ||
        m.birthPlace.toLowerCase().includes(q)
    );
  }, [members, searchQuery]);

  const matchingIds = useMemo(() => new Set(searchResults.map((m) => m.id)), [searchResults]);

  const stats = useMemo(() => {
    const genCount = new Set(members.map((m) => m.generation)).size;
    const deceasedCount = members.filter((m) => isMemberDeceased(m)).length;
    return { total: members.length, generations: genCount, deceased: deceasedCount };
  }, [members]);

  // Actions
  const handleSignIn = async (): Promise<string | null> => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const result = await signInWithGoogleForAdminAndDrive();
      setUser(result.user);
      setDriveAccessToken(result.accessToken);
      setIsAdmin(result.isAdmin);
      if (result.isAdmin) {
        notify(`Selamat datang, ${result.user.displayName || result.user.email}. Mode Admin aktif.`);
        setShowAdminModal(false);
      } else {
        notify('Berhasil masuk sebagai pengunjung (hanya lihat).', 'success');
      }
      return result.accessToken;
    } catch (err) {
      const msg = parseFirestoreErrorMessage(err);
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    try {
      await logoutGoogle();
      setUser(null);
      setDriveAccessToken(null);
      setIsAdmin(false);
      setShowAdminModal(false);
      notify('Anda telah keluar dari akun.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFocusMember = (member: FamilyMember) => {
    setViewMode('tree');
    setSelectedMemberId(member.id);
    setHighlightedMemberId(member.id);
    setSearchDropdownOpen(false);
    setFocusRequest({ memberId: member.id, nonce: Date.now() });
    window.setTimeout(() => {
      setHighlightedMemberId((prev) => (prev === member.id ? null : prev));
    }, 3000);
  };

  const openAddMember = (preset?: Partial<MemberFormData>) => {
    if (!isAdmin) {
      setShowAdminModal(true);
      return;
    }
    setEditingMember(null);
    setFormPreset(preset ?? null);
    setShowMemberForm(true);
  };

  const openEditMember = (member: FamilyMember) => {
    if (!isAdmin) {
      setShowAdminModal(true);
      return;
    }
    setEditingMember(member);
    setFormPreset(null);
    setShowMemberForm(true);
  };

  const handleAddChild = (parent: FamilyMember) => {
    const coParent = parent.spouseIds.length > 0 ? parent.spouseIds[0] : '';
    const parentIds = coParent ? [parent.id, coParent] : [parent.id];
    openAddMember({
      parentIds,
      generation: Math.min(12, parent.generation + 1),
      roleIcon: parent.generation >= 1 ? 'remaja_putra' : 'ayah',
      gender: 'L',
    });
  };

  const handleAddSpouse = (member: FamilyMember) => {
    const nextGender = member.gender === 'L' ? 'P' : 'L';
    const nextRole =
      member.generation === 0
        ? nextGender === 'P' ? 'nenek' : 'kakek'
        : nextGender === 'P' ? 'ibu' : 'ayah';
    openAddMember({
      spouseIds: [member.id],
      generation: member.generation,
      gender: nextGender,
      roleIcon: nextRole,
    });
  };

  const handleSaveMember = async (data: MemberFormData) => {
    if (!user) throw new Error('Silakan masuk sebagai Admin terlebih dahulu.');
    setSavingMember(true);
    try {
      const savedId = await saveFamilyMember(familyId, user.uid, data, editingMember, members);
      setShowMemberForm(false);
      setEditingMember(null);
      setFormPreset(null);
      setSelectedMemberId(savedId);
      setFocusRequest({ memberId: savedId, nonce: Date.now() });
      notify(editingMember ? 'Data anggota berhasil diperbarui.' : 'Anggota keluarga baru berhasil ditambahkan.');
    } catch (err) {
      throw new Error(parseFirestoreErrorMessage(err));
    } finally {
      setSavingMember(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!memberToDelete) return;
    setDeletingMember(true);
    try {
      await deleteFamilyMember(familyId, memberToDelete.id, members);
      if (selectedMemberId === memberToDelete.id) setSelectedMemberId(null);
      notify(`"${formatDisplayName(memberToDelete)}" telah dihapus dari silsilah.`);
      setMemberToDelete(null);
    } catch (err) {
      notify(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setDeletingMember(false);
    }
  };

  const handleExportPdf = async () => {
    if (members.length === 0) {
      notify('Tambahkan minimal satu anggota keluarga sebelum mengekspor PDF.', 'error');
      return;
    }
    setExportingPdf(true);
    try {
      const { blob, fileName } = await buildFamilyTreePdfBlob(familyMeta, members);
      triggerBlobDownload(blob, fileName);
      notify(`PDF "${fileName}" berhasil diunduh.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat dokumen PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSeedSample = async () => {
    if (!user || !isAdmin) {
      setShowAdminModal(true);
      return;
    }
    setSeedingSample(true);
    try {
      await seedSampleFamilyTemplate(familyId, user.uid);
      notify('Contoh silsilah 3 generasi berhasil dimuat. Silakan ubah sesuai keluarga Anda.');
    } catch (err) {
      notify(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setSeedingSample(false);
    }
  };

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-[#F8F5EF] text-[#1F1B18]">
      {/* 3-Zone Top Bar Contract */}
      <header className="h-16 px-4 sm:px-6 lg:px-8 bg-white border-b border-[#E0D8CC] flex items-center justify-between gap-4 sm:gap-8 shrink-0 z-30">
        {/* Zone 1: Single-line Wordmark */}
        <button
          type="button"
          onClick={() => setViewMode('tree')}
          className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-[#1F1B18] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Bolang Family Tree
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setViewMode('tree')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              viewMode === 'tree'
                ? 'border-[#1B4D3E] text-[#1B4D3E]'
                : 'border-transparent text-[#5C5349] hover:text-[#1F1B18]'
            }`}
          >
            Pohon Silsilah
          </button>
          <button
            type="button"
            onClick={() => setViewMode('directory')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              viewMode === 'directory'
                ? 'border-[#1B4D3E] text-[#1B4D3E]'
                : 'border-transparent text-[#5C5349] hover:text-[#1F1B18]'
            }`}
          >
            Daftar Anggota
          </button>
          <button
            type="button"
            onClick={() => setShowDriveModal(true)}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-[#5C5349] hover:text-[#1F1B18] transition-colors cursor-pointer"
          >
            Google Drive
          </button>
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-[#5C5349] hover:text-[#1F1B18] transition-colors cursor-pointer"
          >
            Bagikan
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              setAuthError('');
              setShowAdminModal(true);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isAdmin
                ? 'bg-[#E9F0ED] text-[#1B4D3E] border border-[#BFD0C7] hover:bg-[#DDE7E2]'
                : 'bg-[#1B4D3E] text-white hover:bg-[#143B30]'
            }`}
          >
            {isAdmin ? 'Admin Aktif' : user ? 'Akun Saya' : 'Masuk Admin'}
          </button>
        </div>
      </header>

      {/* Workspace Utility Toolbar (below header) */}
      <div className="px-4 sm:px-6 lg:px-8 py-3 bg-[#FAF8F4] border-b border-[#E0D8CC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0 z-20">
        {/* Search & Family Metadata */}
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div ref={searchBoxRef} className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-[#786F65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchDropdownOpen(true);
              }}
              placeholder="Cari nama anggota keluarga..."
              aria-label="Cari nama anggota keluarga"
              className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] placeholder:text-[#8E857B] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchDropdownOpen(false);
                }}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#786F65] hover:text-[#1F1B18] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Instant Search Results Dropdown */}
            {searchDropdownOpen && searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-[#E0D8CC] rounded-xl shadow-[0_10px_28px_rgba(31,27,24,0.12)] max-h-72 overflow-y-auto soft-scroll z-40">
                {searchResults.length === 0 ? (
                  <div className="px-4 py-3.5 text-xs text-[#786F65]">
                    Tidak ditemukan nama &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  <ul className="divide-y divide-[#EFE9DF]">
                    {searchResults.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          onClick={() => handleFocusMember(m)}
                          className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#FAF8F4] text-left transition-colors cursor-pointer"
                        >
                          <RoleAvatar role={m.roleIcon} isDeceased={isMemberDeceased(m)} size={34} />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-[#1F1B18] truncate">
                              {formatDisplayName(m)}
                            </div>
                            <div className="text-[11px] text-[#786F65] truncate tabular-nums">
                              {getRoleIconMeta(m.roleIcon).shortLabel} · Gen {m.generation + 1}
                              {m.birthPlace ? ` · ${m.birthPlace}` : ''}
                            </div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-[#6B6258] whitespace-nowrap tabular-nums truncate">
            <span className="font-semibold text-[#1F1B18] truncate max-w-[200px]">
              {familyMeta.title}
            </span>
            <span aria-hidden="true" className="text-[#C8BDAE]">·</span>
            <span>{stats.total} Anggota</span>
            <span aria-hidden="true" className="text-[#C8BDAE]">·</span>
            <span>{stats.generations} Generasi</span>
            <span aria-hidden="true" className="text-[#C8BDAE]">·</span>
            <span>{stats.deceased} Wafat (+)</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {/* Mobile nav switcher */}
          <div className="flex md:hidden items-center p-0.5 bg-[#EAE4D9] rounded-lg mr-1 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                viewMode === 'tree' ? 'bg-white text-[#1F1B18]' : 'text-[#5C5349]'
              }`}
            >
              Pohon
            </button>
            <button
              type="button"
              onClick={() => setViewMode('directory')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                viewMode === 'directory' ? 'bg-white text-[#1F1B18]' : 'text-[#5C5349]'
              }`}
            >
              Daftar
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowDriveModal(true)}
            className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4CBBF] bg-white text-xs font-medium text-[#1F1B18] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#1B4D3E]" />
            Drive
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf || members.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4CBBF] bg-white text-xs font-medium text-[#1F1B18] hover:border-[#8C6239] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-[#8C6239]" />
            {exportingPdf ? 'Menyiapkan PDF...' : 'Ekspor PDF'}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => openAddMember()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B4D3E] text-white text-xs font-semibold hover:bg-[#143B30] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Anggota
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 relative">
        {loadingData ? (
          <div className="h-full flex items-center justify-center bg-[#F3EFE7]">
            <div className="text-center space-y-2">
              <div className="w-7 h-7 border-2 border-[#1B4D3E] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm text-[#5C5349]">Memuat silsilah keluarga...</p>
            </div>
          </div>
        ) : dataError ? (
          <div className="h-full flex items-center justify-center p-6 bg-[#F8F5EF]">
            <div className="max-w-md w-full bg-white border border-[#E6C5BE] rounded-xl p-6 text-center space-y-3">
              <h2 className="font-serif text-xl font-semibold text-[#1F1B18]">
                Gagal Memuat Data
              </h2>
              <p className="text-sm text-[#8F2D1E]">{dataError}</p>
            </div>
          </div>
        ) : members.length === 0 ? (
          <div className="h-full overflow-y-auto flex items-center justify-center p-6 tree-canvas-grid">
            <div className="max-w-2xl w-full bg-white border border-[#E0D8CC] rounded-xl p-8 sm:p-10 text-center space-y-6 shadow-[0_8px_28px_rgba(31,27,24,0.06)]">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#8C6239]">
                  Arsip Digital Keluarga
                </p>
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F1B18]">
                  Mulai Susun Silsilah Keluarga Anda
                </h1>
                <p className="text-sm text-[#5C5349] max-w-lg mx-auto leading-relaxed">
                  Catat nama lengkap, tempat dan tanggal lahir, serta tanggal meninggal dengan penanda salib (+) otomatis. Seluruh anggota keluarga dapat melihat hasilnya melalui tautan yang sama.
                </p>
              </div>

              {/* Showcase all 7 requested family role icons */}
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-3 py-2 border-y border-[#EDE7DD]">
                {ROLE_ICONS.map((r) => (
                  <div key={r.id} className="flex flex-col items-center gap-1.5 py-2">
                    <RoleAvatar role={r.id} size={44} />
                    <span className="text-[10.5px] font-medium text-[#5C5349] leading-tight">
                      {r.shortLabel}
                    </span>
                  </div>
                ))}
              </div>

              {isAdmin ? (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => openAddMember()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Tambah Anggota Pertama
                  </button>
                  <button
                    type="button"
                    onClick={handleSeedSample}
                    disabled={seedingSample}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-sm font-medium text-[#1F1B18] hover:border-[#8C6239] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-[#8C6239]" />
                    {seedingSample ? 'Memuat Contoh...' : 'Muat Contoh Silsilah'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDriveModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-sm font-medium text-[#1F1B18] hover:border-[#1B4D3E] transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4 text-[#1B4D3E]" />
                    Buka dari Google Drive
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#786F65]">
                    Belum ada data silsilah yang disimpan. Masuk sebagai Admin untuk mulai mengisi data keluarga.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAdminModal(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] transition-colors cursor-pointer"
                  >
                    Masuk sebagai Admin
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : viewMode === 'tree' ? (
          <FamilyTreeCanvas
            members={members}
            selectedMemberId={selectedMemberId}
            highlightedMemberId={highlightedMemberId}
            matchingIds={matchingIds}
            searchActive={searchQuery.trim().length > 0}
            focusRequest={focusRequest}
            onSelectMember={(m) => setSelectedMemberId(m.id)}
          />
        ) : (
          <MemberDirectoryView
            members={members}
            searchQuery={searchQuery}
            isAdmin={isAdmin}
            onSelectMember={handleFocusMember}
            onEditMember={openEditMember}
            onDeleteMember={(m) => setMemberToDelete(m)}
          />
        )}

        {/* Slide-over Member Detail Drawer */}
        <MemberDetailDrawer
          member={selectedMember}
          allMembers={members}
          isAdmin={isAdmin}
          onClose={() => setSelectedMemberId(null)}
          onFocusMember={handleFocusMember}
          onEdit={openEditMember}
          onDelete={(m) => setMemberToDelete(m)}
          onAddChild={handleAddChild}
          onAddSpouse={handleAddSpouse}
        />
      </main>

      {/* Modals */}
      <AdminLoginModal
        open={showAdminModal}
        user={user}
        isAdmin={isAdmin}
        loading={authLoading}
        error={authError}
        onClose={() => setShowAdminModal(false)}
        onSignIn={async () => {
          await handleSignIn();
        }}
        onSignOut={handleSignOut}
      />

      <MemberFormModal
        open={showMemberForm}
        editingMember={editingMember}
        preset={formPreset}
        allMembers={members}
        isSaving={savingMember}
        onClose={() => {
          setShowMemberForm(false);
          setEditingMember(null);
          setFormPreset(null);
        }}
        onSubmit={handleSaveMember}
      />

      <GoogleDriveModal
        open={showDriveModal}
        family={familyMeta}
        members={members}
        driveAccessToken={driveAccessToken}
        userId={user?.uid ?? null}
        isAdmin={isAdmin}
        onClose={() => setShowDriveModal(false)}
        onReconnectGoogle={handleSignIn}
        onTokenExpired={() => {
          clearCachedDriveToken();
          setDriveAccessToken(null);
        }}
        onNotify={notify}
      />

      <ShareModal
        open={showShareModal}
        family={familyMeta}
        isAdmin={isAdmin}
        currentUserId={user?.uid ?? null}
        currentUserEmail={user?.email ?? null}
        onClose={() => setShowShareModal(false)}
        onNotify={notify}
      />

      <ConfirmDialog
        open={Boolean(memberToDelete)}
        title="Hapus Anggota Keluarga?"
        description={
          memberToDelete
            ? `Data "${formatDisplayName(memberToDelete)}" akan dihapus permanen beserta tautan relasinya di pohon keluarga.`
            : ''
        }
        confirmLabel="Hapus Permanen"
        danger
        loading={deletingMember}
        onCancel={() => setMemberToDelete(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Quiet Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] max-w-md px-4 py-2.5 rounded-lg border shadow-[0_8px_24px_rgba(31,27,24,0.14)] text-xs font-medium animate-panel-enter ${
            toast.tone === 'error'
              ? 'bg-[#FCF3F1] border-[#E6C5BE] text-[#8F2D1E]'
              : 'bg-[#1F1B18] border-[#1F1B18] text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FamilyTreeApp />
    </ErrorBoundary>
  );
}
