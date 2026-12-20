import { useMemo, useState } from 'react';
import {
  FileDown,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  formatDisplayName,
  formatIndonesianDate,
  getDeceasedLabel,
  getGenderLabel,
  getRoleIconMeta,
  isMemberDeceased,
  ROLE_ICONS,
  type FamilyMember,
  type FamilyMetadata,
  type RoleIconType,
} from '../types/family';
import { RoleAvatar } from './RoleAvatar';

interface ManageHubPageProps {
  family: FamilyMetadata;
  members: FamilyMember[];
  isAdminUnlocked: boolean;
  exportingPdf: boolean;
  seedingSample: boolean;
  onViewMemberInTree: (member: FamilyMember) => void;
  onAddMember: () => void;
  onEditMember: (member: FamilyMember) => void;
  onDeleteMember: (member: FamilyMember) => void;
  onExportPdf: () => void;
  onOpenDrive: () => void;
  onOpenShare: () => void;
  onSeedSample: () => void;
  onOpenAdminLogin: () => void;
}

export function ManageHubPage({
  family,
  members,
  isAdminUnlocked,
  exportingPdf,
  seedingSample,
  onViewMemberInTree,
  onAddMember,
  onEditMember,
  onDeleteMember,
  onExportPdf,
  onOpenDrive,
  onOpenShare,
  onSeedSample,
  onOpenAdminLogin,
}: ManageHubPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | RoleIconType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'living' | 'deceased'>('all');
  const [genFilter, setGenFilter] = useState<string>('all');

  const byId = useMemo(() => {
    const map = new Map<string, FamilyMember>();
    members.forEach((m) => map.set(m.id, m));
    return map;
  }, [members]);

  const stats = useMemo(() => {
    const gens = Array.from(new Set(members.map((m) => m.generation))).sort((a, b) => a - b);
    const deceased = members.filter((m) => isMemberDeceased(m)).length;
    return { generations: gens, deceased };
  }, [members]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.roleIcon !== roleFilter) return false;
      const deceased = isMemberDeceased(m);
      if (statusFilter === 'living' && deceased) return false;
      if (statusFilter === 'deceased' && !deceased) return false;
      if (genFilter !== 'all' && String(m.generation) !== genFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        formatDisplayName(m).toLowerCase().includes(q) ||
        (m.nickname ?? '').toLowerCase().includes(q) ||
        m.birthPlace.toLowerCase().includes(q)
      );
    });
  }, [members, searchQuery, roleFilter, statusFilter, genFilter]);

  return (
    <div className="h-full overflow-y-auto soft-scroll bg-[#F8F5EF]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
        {/* Quiet Header & Summary */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F1B18] tracking-tight">
                {family.title}
              </h1>
              <p className="text-sm text-[#6B6258] mt-1 tabular-nums">
                {members.length} Anggota · {stats.generations.length} Generasi · {stats.deceased} Telah Wafat (♱)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isAdminUnlocked && (
                <button
                  type="button"
                  onClick={onAddMember}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-xs sm:text-sm font-semibold hover:bg-[#143B30] transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Anggota
                </button>
              )}
            </div>
          </div>

          {/* Minimal Action Grid: Drive, PDF, Bagikan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenDrive}
              className="flex items-center gap-3.5 p-4 rounded-xl bg-white border border-[#E0D8CC] hover:border-[#1B4D3E]/60 transition-colors text-left cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#E9F0ED] text-[#1B4D3E] flex items-center justify-center shrink-0">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#1F1B18]">Google Drive</div>
                <div className="text-xs text-[#6B6258] truncate">
                  {family.driveFileName ? `Tersinkron: ${family.driveFileName}` : 'Simpan & pulihkan data'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onExportPdf}
              disabled={exportingPdf || members.length === 0}
              className="flex items-center gap-3.5 p-4 rounded-xl bg-white border border-[#E0D8CC] hover:border-[#8C6239]/60 disabled:opacity-50 transition-colors text-left cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#F5EFE6] text-[#8C6239] flex items-center justify-center shrink-0">
                <FileDown className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#1F1B18]">
                  {exportingPdf ? 'Menyiapkan PDF...' : 'Ekspor PDF'}
                </div>
                <div className="text-xs text-[#6B6258] truncate">
                  Bagan &amp; daftar anggota siap cetak
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenShare}
              className="flex items-center gap-3.5 p-4 rounded-xl bg-white border border-[#E0D8CC] hover:border-[#1B4D3E]/60 transition-colors text-left cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#F3EFE7] text-[#3F3A35] flex items-center justify-center shrink-0">
                <Share2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#1F1B18]">Bagikan &amp; Pengaturan</div>
                <div className="text-xs text-[#6B6258] truncate">
                  Tautan keluarga, judul &amp; admin
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* Member Directory Section */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 pb-4 border-b border-[#E0D8CC]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-serif text-xl font-semibold text-[#1F1B18]">
                Daftar Anggota Keluarga
              </h2>
              <span className="text-xs text-[#6B6258] tabular-nums">
                {filtered.length} dari {members.length}
              </span>
            </div>

            {/* Search + Filters (stack cleanly on mobile) */}
            <div className="flex flex-col md:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#786F65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, panggilan, atau kota lahir..."
                  aria-label="Cari anggota di daftar"
                  className="w-full pl-9 pr-9 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] placeholder:text-[#8E857B] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#786F65] hover:text-[#1F1B18] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-0.5 md:pb-0">
                <div className="inline-flex items-center p-1 bg-[#ECE7DD] rounded-lg shrink-0">
                  {([
                    { id: 'all', label: 'Semua' },
                    { id: 'living', label: 'Hidup' },
                    { id: 'deceased', label: 'Wafat (♱)' },
                  ] as const).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStatusFilter(item.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[34px] ${
                        statusFilter === item.id
                          ? 'bg-white text-[#1F1B18] shadow-xs'
                          : 'text-[#5C5349] hover:text-[#1F1B18]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter generasi"
                  value={genFilter}
                  onChange={(e) => setGenFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] shrink-0 min-h-[42px]"
                >
                  <option value="all">Semua Gen</option>
                  {stats.generations.map((g) => (
                    <option key={g} value={String(g)}>
                      Gen {g + 1}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter ikon"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | RoleIconType)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] shrink-0 min-h-[42px]"
                >
                  <option value="all">Semua Ikon</option>
                  {ROLE_ICONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Empty state */}
          {members.length === 0 ? (
            <div className="bg-white border border-[#E0D8CC] rounded-xl p-8 text-center space-y-4">
              <p className="text-sm text-[#5C5349]">
                Belum ada anggota keluarga yang tercatat.
              </p>
              {isAdminUnlocked ? (
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onAddMember}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-xs font-semibold hover:bg-[#143B30] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Anggota Pertama
                  </button>
                  <button
                    type="button"
                    onClick={onSeedSample}
                    disabled={seedingSample}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-xs font-medium text-[#1F1B18] hover:border-[#8C6239] disabled:opacity-50 cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-[#8C6239]" />
                    {seedingSample ? 'Memuat...' : 'Muat Contoh Silsilah'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAdminLogin}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-xs font-semibold hover:bg-[#143B30] cursor-pointer"
                >
                  Masuk Admin untuk Mulai Mengisi
                </button>
              )}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white border border-[#E0D8CC] rounded-xl p-8 text-center text-sm text-[#6B6258]">
              Tidak ada anggota yang cocok dengan pencarian atau filter.
            </div>
          ) : (
            <>
              {/* Mobile & Tablet Card List */}
              <div className="md:hidden divide-y divide-[#EAE3D7] bg-white border border-[#E0D8CC] rounded-xl overflow-hidden">
                {filtered.map((m) => {
                  const deceased = isMemberDeceased(m);
                  const displayName = formatDisplayName(m);
                  return (
                    <div key={m.id} className="p-3.5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onViewMemberInTree(m)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <RoleAvatar role={m.roleIcon} isDeceased={deceased} size={42} />
                        <div className="min-w-0 flex-1">
                          <div className={`font-serif text-[15px] font-semibold truncate ${deceased ? 'text-[#4A453F]' : 'text-[#1F1B18]'}`}>
                            {displayName}
                          </div>
                          <div className="text-[11.5px] text-[#6B6258] truncate tabular-nums">
                            {getGenderLabel(m.gender)} · {getRoleIconMeta(m.roleIcon).shortLabel} · Gen {m.generation + 1}
                          </div>
                          {(m.birthDate || deceased) && (
                            <div className="text-[11px] text-[#786F65] truncate tabular-nums">
                              {formatIndonesianDate(m.birthDate, true) || '—'}
                              {deceased ? ` – ${formatIndonesianDate(m.deathDate, true) || getDeceasedLabel(m)}` : ''}
                            </div>
                          )}
                        </div>
                      </button>

                      {isAdminUnlocked && (
                        <div className="flex items-center shrink-0">
                          <button
                            type="button"
                            onClick={() => onEditMember(m)}
                            aria-label={`Edit ${displayName}`}
                            className="w-10 h-10 flex items-center justify-center rounded-lg text-[#5C5349] hover:text-[#1B4D3E] hover:bg-[#E9F0ED] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMember(m)}
                            aria-label={`Hapus ${displayName}`}
                            className="w-10 h-10 flex items-center justify-center rounded-lg text-[#5C5349] hover:text-[#8F2D1E] hover:bg-[#FCF3F1] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block bg-white border border-[#E0D8CC] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E0D8CC] bg-[#FAF8F4] text-[11px] font-semibold text-[#5C5349] tracking-wide uppercase">
                        <th className="py-3 px-4">Anggota</th>
                        <th className="py-3 px-4">JK</th>
                        <th className="py-3 px-4">Ikon</th>
                        <th className="py-3 px-4">Gen</th>
                        <th className="py-3 px-4">Tempat &amp; Tgl. Lahir</th>
                        <th className="py-3 px-4">Status / Wafat</th>
                        <th className="py-3 px-4">Orang Tua</th>
                        {isAdminUnlocked && <th className="py-3 px-4 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE7DD] text-sm">
                      {filtered.map((m) => {
                        const deceased = isMemberDeceased(m);
                        const displayName = formatDisplayName(m);
                        const parents = m.parentIds
                          .map((id) => byId.get(id))
                          .filter((p): p is FamilyMember => Boolean(p))
                          .map((p) => formatDisplayName(p))
                          .join(', ');

                        return (
                          <tr key={m.id} className="hover:bg-[#FAF8F4] transition-colors">
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => onViewMemberInTree(m)}
                                className="flex items-center gap-3 text-left cursor-pointer group"
                              >
                                <RoleAvatar role={m.roleIcon} isDeceased={deceased} size={36} />
                                <div>
                                  <div className={`font-serif font-semibold group-hover:text-[#1B4D3E] transition-colors ${deceased ? 'text-[#4A453F]' : 'text-[#1F1B18]'}`}>
                                    {displayName}
                                  </div>
                                  {m.nickname && (
                                    <div className="text-[11px] text-[#786F65]">
                                      Panggilan: {m.nickname}
                                    </div>
                                  )}
                                </div>
                              </button>
                            </td>
                            <td className="py-3 px-4 text-xs text-[#5C5349] whitespace-nowrap">
                              {getGenderLabel(m.gender)}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#5C5349] whitespace-nowrap">
                              {getRoleIconMeta(m.roleIcon).shortLabel}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#5C5349] tabular-nums whitespace-nowrap">
                              {m.generation + 1}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#3F3A35] whitespace-nowrap tabular-nums">
                              {[m.birthPlace, formatIndonesianDate(m.birthDate, true)]
                                .filter(Boolean)
                                .join(', ') || '—'}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#5C5349] whitespace-nowrap tabular-nums">
                              {deceased
                                ? `${getDeceasedLabel(m)}${m.deathDate ? ` · ${formatIndonesianDate(m.deathDate, true)}` : ''}`
                                : 'Hidup'}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#5C5349] max-w-[180px] truncate">
                              {parents || '—'}
                            </td>
                            {isAdminUnlocked && (
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => onEditMember(m)}
                                    aria-label={`Edit ${displayName}`}
                                    className="p-2 rounded-lg text-[#5C5349] hover:text-[#1B4D3E] hover:bg-[#E9F0ED] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteMember(m)}
                                    aria-label={`Hapus ${displayName}`}
                                    className="p-2 rounded-lg text-[#5C5349] hover:text-[#8F2D1E] hover:bg-[#FCF3F1] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Quiet Footer Legend */}
        <footer className="pt-4 pb-6 border-t border-[#E0D8CC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#786F65]">
          <span>Tanda (♱) sebelum nama menandakan anggota telah meninggal dunia.</span>
          <span>Klik nama anggota untuk membuka posisinya pada halaman Pohon.</span>
        </footer>
      </div>
    </div>
  );
}
