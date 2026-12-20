import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { FolderOpen, Plus, Search, UserPlus, Users, X } from 'lucide-react';
import {
  clearCachedDriveToken,
  logoutGoogle,
  parseFirestoreErrorMessage,
  signInWithGoogleForAdminAndDrive,
  subscribeAuthState,
  testFirestoreConnection,
} from './lib/firebase';
import { clearAdminPinToken, validateAdminPinSession } from './lib/adminPin';
import {
  deleteFamilyMember,
  saveFamilyMember,
  seedSampleFamilyTemplate,
  subscribeFamilyMembers,
  subscribeFamilyMetadata,
} from './lib/familyService';
import { buildFamilyTreePdfBlob, triggerBlobDownload } from './lib/pdfExport';
import type { TreeOrientation } from './lib/treeLayout';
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
import { ManageHubPage } from './components/ManageHubPage';
import { ManagePinGate } from './components/ManagePinGate';
import { MemberDetailDrawer } from './components/MemberDetailDrawer';
import { MemberFormModal } from './components/MemberFormModal';
import { GoogleDriveModal } from './components/GoogleDriveModal';
import { ShareModal } from './components/ShareModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { RoleAvatar } from './components/RoleAvatar';

type AppPage = 'tree' | 'manage';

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

function getInitialOrientation(): TreeOrientation {
  if (typeof window === 'undefined') return 'vertical';
  return window.innerWidth < 1024 ? 'horizontal' : 'vertical';
}

function FamilyTreeApp() {
  const familyId = DEFAULT_FAMILY_ID;

  // Responsive orientation (auto left-to-right on mobile/tablet < 1024px)
  const [orientation, setOrientation] = useState<TreeOrientation>(getInitialOrientation);
  const manualOrientationRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const apply = () => {
      if (!manualOrientationRef.current) {
        setOrientation(mq.matches ? 'horizontal' : 'vertical');
      }
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  // Auth & Admin state
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Firestore data state
  const [familyMeta, setFamilyMeta] = useState<FamilyMetadata>(DEFAULT_META);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState('');

  // Minimal 2-page state: 'tree' (main) | 'manage' (directory & tools)
  const [activePage, setActivePage] = useState<AppPage>('tree');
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
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = subscribeAuthState(({ user: u, driveAccessToken: tok, isAdmin: adm }) => {
      setUser(u);
      setDriveAccessToken(tok);
      setIsAdmin(adm);
      if (!u || !adm) {
        // Keep manage page session independent when just checking Google auth
        if (!u) {
          clearAdminPinToken();
          setPinUnlocked(false);
        }
      } else {
        void validateAdminPinSession().then((ok) => {
          if (ok) setPinUnlocked(true);
        });
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    setLoadingData(true);
    setDataError('');

    const unsubMeta = subscribeFamilyMetadata(
      familyId,
      (meta) => {
        if (meta) setFamilyMeta(meta);
        else setFamilyMeta({ ...DEFAULT_META, id: familyId });
      },
      (err) => console.error('Metadata load error:', err)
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
    return { total: members.length, generations: genCount };
  }, [members]);

  const canEdit = isAdmin && pinUnlocked;

  const handleSignIn = async (): Promise<string | null> => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const result = await signInWithGoogleForAdminAndDrive();
      setUser(result.user);
      setDriveAccessToken(result.accessToken);
      setIsAdmin(result.isAdmin);
      if (result.isAdmin) {
        notify(`Selamat datang, ${result.user.displayName || result.user.email}.`);
        setShowAdminModal(false);
      } else {
        notify('Masuk sebagai pengunjung (hanya lihat).');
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
      clearAdminPinToken();
      setUser(null);
      setDriveAccessToken(null);
      setIsAdmin(false);
      setPinUnlocked(false);
      setShowAdminModal(false);
      notify('Anda telah keluar dari akun.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFocusMember = (member: FamilyMember) => {
    setActivePage('tree');
    setSelectedMemberId(member.id);
    setHighlightedMemberId(member.id);
    setSearchDropdownOpen(false);
    setFocusRequest({ memberId: member.id, nonce: Date.now() });
    window.setTimeout(() => {
      setHighlightedMemberId((prev) => (prev === member.id ? null : prev));
    }, 2800);
  };

  const openAddMember = (preset?: Partial<MemberFormData>) => {
    if (!canEdit) {
      setShowAdminModal(true);
      return;
    }
    setEditingMember(null);
    setFormPreset(preset ?? null);
    setShowMemberForm(true);
  };

  const openEditMember = (member: FamilyMember) => {
    if (!canEdit) {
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
      notify(editingMember ? 'Data anggota diperbarui.' : 'Anggota keluarga ditambahkan.');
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
      notify(`"${formatDisplayName(memberToDelete)}" dihapus.`);
      setMemberToDelete(null);
    } catch (err) {
      notify(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setDeletingMember(false);
    }
  };

  const handleExportPdf = async () => {
    if (members.length === 0) {
      notify('Tambahkan anggota terlebih dahulu sebelum ekspor PDF.', 'error');
      return;
    }
    setExportingPdf(true);
    try {
      const { blob, fileName } = await buildFamilyTreePdfBlob(familyMeta, members);
      triggerBlobDownload(blob, fileName);
      notify(`PDF "${fileName}" diunduh.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSeedSample = async () => {
    if (!user || !canEdit) {
      setShowAdminModal(true);
      return;
    }
    setSeedingSample(true);
    try {
      await seedSampleFamilyTemplate(familyId, user.uid);
      notify('Contoh silsilah 3 generasi berhasil dimuat.');
    } catch (err) {
      notify(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setSeedingSample(false);
    }
  };

  const handleToggleOrientation = () => {
    manualOrientationRef.current = true;
    setOrientation((prev) => (prev === 'horizontal' ? 'vertical' : 'horizontal'));
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#F8F5EF] text-[#1F1B18]">
      {/* Minimalist 3-Zone Top Bar (<= 15% mobile height) */}
      <header className="h-14 sm:h-16 px-4 sm:px-6 lg:px-8 bg-white border-b border-[#E0D8CC] flex items-center justify-between gap-4 shrink-0 z-30">
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={() => setActivePage('tree')}
          className="inline-flex items-center gap-2 font-serif text-base sm:text-lg font-semibold tracking-tight text-[#1F1B18] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RoleAvatar role="kakek" size={26} />
          <span className="sm:hidden">Bolang Tree</span>
          <span className="hidden sm:inline">Bolang Family Tree</span>
        </button>

        {/* Zone 2: Exactly 2 Pages */}
        <nav aria-label="Halaman utama" className="flex items-center gap-5 sm:gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActivePage('tree')}
            className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
              activePage === 'tree'
                ? 'border-[#1B4D3E] text-[#1B4D3E]'
                : 'border-transparent text-[#5C5349] hover:text-[#1F1B18]'
            }`}
          >
            Pohon
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedMemberId(null);
              setActivePage('manage');
            }}
            className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
              activePage === 'manage'
                ? 'border-[#1B4D3E] text-[#1B4D3E]'
                : 'border-transparent text-[#5C5349] hover:text-[#1F1B18]'
            }`}
          >
            Kelola
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action (no Buka Kode button) */}
        <button
          type="button"
          onClick={() => {
            setAuthError('');
            setShowAdminModal(true);
          }}
          className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
            isAdmin
              ? 'bg-[#E9F0ED] text-[#1B4D3E] border border-[#BFD0C7] hover:bg-[#DDE7E2]'
              : 'bg-[#1B4D3E] text-white hover:bg-[#143B30]'
          }`}
        >
          {user ? 'Admin' : 'Masuk'}
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 relative">
        {loadingData ? (
          <div className="h-full flex items-center justify-center bg-[#F3EFE7]">
            <div className="text-center space-y-2">
              <div className="w-7 h-7 border-2 border-[#1B4D3E] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm text-[#5C5349]">Memuat silsilah...</p>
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
        ) : activePage === 'manage' ? (
          !pinUnlocked ? (
            <ManagePinGate
              isGoogleAdmin={isAdmin}
              googleAuthLoading={authLoading}
              onGoogleAdminSignIn={async () => {
                await handleSignIn();
              }}
              onUnlocked={() => {
                setPinUnlocked(true);
                notify('Halaman Kelola terbuka.');
              }}
              onBackToTree={() => setActivePage('tree')}
            />
          ) : (
            <ManageHubPage
              family={familyMeta}
              members={members}
              isAdminUnlocked={isAdmin}
              exportingPdf={exportingPdf}
              seedingSample={seedingSample}
              onViewMemberInTree={handleFocusMember}
              onAddMember={() => openAddMember()}
              onEditMember={openEditMember}
              onDeleteMember={(m) => setMemberToDelete(m)}
              onExportPdf={handleExportPdf}
              onOpenDrive={() => setShowDriveModal(true)}
              onOpenShare={() => setShowShareModal(true)}
              onSeedSample={handleSeedSample}
              onOpenAdminLogin={() => setShowAdminModal(true)}
            />
          )
        ) : members.length === 0 ? (
          <div className="h-full overflow-y-auto flex items-center justify-center p-5 sm:p-6 tree-canvas-grid">
            <div className="max-w-xl w-full bg-white border border-[#E0D8CC] rounded-xl p-7 sm:p-9 text-center space-y-6 shadow-[0_8px_28px_rgba(31,27,24,0.06)]">
              <div className="space-y-2">
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F1B18]">
                  {familyMeta.title}
                </h1>
                <p className="text-sm text-[#5C5349] leading-relaxed">
                  Catat silsilah keluarga lengkap dengan simbol salib (♱) untuk anggota yang telah wafat, lalu bagikan tautan kepada seluruh keluarga.
                </p>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5 py-2 border-y border-[#EDE7DD]">
                {ROLE_ICONS.map((r) => (
                  <div key={r.id} className="flex flex-col items-center gap-1 py-1.5">
                    <RoleAvatar role={r.id} size={40} />
                    <span className="text-[10px] font-medium text-[#5C5349] leading-tight">
                      {r.shortLabel}
                    </span>
                  </div>
                ))}
              </div>

              {canEdit ? (
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openAddMember()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Tambah Pertama
                  </button>
                  <button
                    type="button"
                    onClick={handleSeedSample}
                    disabled={seedingSample}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-sm font-medium text-[#1F1B18] hover:border-[#8C6239] disabled:opacity-60 cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-[#8C6239]" />
                    {seedingSample ? 'Memuat...' : 'Muat Contoh'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDriveModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-sm font-medium text-[#1F1B18] hover:border-[#1B4D3E] cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4 text-[#1B4D3E]" />
                    Google Drive
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (isAdmin) setActivePage('manage');
                    else setShowAdminModal(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] cursor-pointer"
                >
                  {isAdmin ? 'Buka Halaman Kelola' : 'Masuk Admin'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="relative w-full h-full">
            {/* Whisper-clean floating search overlay on Page 1 */}
            <div className="pointer-events-none absolute inset-x-3 sm:inset-x-5 top-3 sm:top-4 z-20 flex items-start justify-between gap-2">
              <div ref={searchBoxRef} className="pointer-events-auto relative w-full max-w-[260px] sm:max-w-xs">
                <Search className="w-4 h-4 text-[#786F65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchDropdownOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchDropdownOpen(true);
                  }}
                  placeholder="Cari nama..."
                  aria-label="Cari nama anggota keluarga"
                  className="w-full pl-9 pr-8 py-2.5 sm:py-2 text-sm rounded-lg border border-[#D9D0C3] bg-white/95 backdrop-blur-sm text-[#1F1B18] placeholder:text-[#8E857B] shadow-[0_2px_10px_rgba(31,27,24,0.06)] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchDropdownOpen(false);
                    }}
                    aria-label="Hapus pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#786F65] hover:text-[#1F1B18] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {searchDropdownOpen && searchQuery.trim().length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-[#E0D8CC] rounded-xl shadow-[0_10px_28px_rgba(31,27,24,0.14)] max-h-64 overflow-y-auto soft-scroll">
                    {searchResults.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-[#786F65]">
                        Tidak ditemukan &ldquo;{searchQuery}&rdquo;.
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#EFE9DF]">
                        {searchResults.map((m) => (
                          <li key={m.id}>
                            <button
                              type="button"
                              onClick={() => handleFocusMember(m)}
                              className="w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-[#FAF8F4] text-left cursor-pointer"
                            >
                              <RoleAvatar role={m.roleIcon} isDeceased={isMemberDeceased(m)} size={32} />
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium text-[#1F1B18] truncate">
                                  {formatDisplayName(m)}
                                </div>
                                <div className="text-[11px] text-[#786F65] truncate tabular-nums">
                                  {getRoleIconMeta(m.roleIcon).shortLabel} · Gen {m.generation + 1}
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

              <div className="pointer-events-auto flex items-center gap-2 shrink-0">
                <div className="hidden lg:flex items-center gap-2 px-3 py-2 rounded-lg bg-white/90 backdrop-blur-sm border border-[#E0D8CC] text-xs text-[#6B6258] tabular-nums shadow-[0_2px_8px_rgba(31,27,24,0.04)]">
                  <span>{stats.total} Anggota</span>
                  <span aria-hidden="true" className="text-[#C8BDAE]">·</span>
                  <span>{stats.generations} Generasi</span>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openAddMember()}
                    aria-label="Tambah anggota keluarga"
                    className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-3.5 rounded-lg bg-[#1B4D3E] text-white text-xs font-semibold shadow-[0_2px_10px_rgba(27,77,62,0.22)] hover:bg-[#143B30] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="hidden sm:inline">Tambah</span>
                  </button>
                )}
              </div>
            </div>

            <FamilyTreeCanvas
              members={members}
              orientation={orientation}
              selectedMemberId={selectedMemberId}
              highlightedMemberId={highlightedMemberId}
              matchingIds={matchingIds}
              searchActive={searchQuery.trim().length > 0}
              focusRequest={focusRequest}
              onSelectMember={(m) => setSelectedMemberId(m.id)}
              onToggleOrientation={handleToggleOrientation}
            />
          </div>
        )}

        {/* Member Profile Sheet / Drawer */}
        <MemberDetailDrawer
          member={activePage === 'tree' ? selectedMember : null}
          allMembers={members}
          isAdmin={canEdit}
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
        isAdmin={canEdit}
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
        isAdmin={canEdit}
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
            ? `Data "${formatDisplayName(memberToDelete)}" akan dihapus permanen beserta tautan relasinya.`
            : ''
        }
        confirmLabel="Hapus Permanen"
        danger
        loading={deletingMember}
        onCancel={() => setMemberToDelete(null)}
        onConfirm={handleConfirmDelete}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw] sm:max-w-md px-4 py-2.5 rounded-lg border shadow-[0_8px_24px_rgba(31,27,24,0.14)] text-xs font-medium animate-panel-enter ${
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
