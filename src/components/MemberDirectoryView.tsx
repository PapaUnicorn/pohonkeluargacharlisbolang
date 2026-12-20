import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  formatDisplayName,
  formatIndonesianDate,
  getRoleIconMeta,
  isMemberDeceased,
  ROLE_ICONS,
  type FamilyMember,
  type RoleIconType,
} from '../types/family';
import { RoleAvatar } from './RoleAvatar';

interface MemberDirectoryViewProps {
  members: FamilyMember[];
  searchQuery: string;
  isAdmin: boolean;
  onSelectMember: (member: FamilyMember) => void;
  onEditMember: (member: FamilyMember) => void;
  onDeleteMember: (member: FamilyMember) => void;
}

export function MemberDirectoryView({
  members,
  searchQuery,
  isAdmin,
  onSelectMember,
  onEditMember,
  onDeleteMember,
}: MemberDirectoryViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | RoleIconType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'living' | 'deceased'>('all');
  const [genFilter, setGenFilter] = useState<string>('all');

  const byId = useMemo(() => {
    const map = new Map<string, FamilyMember>();
    members.forEach((m) => map.set(m.id, m));
    return map;
  }, [members]);

  const generations = useMemo(
    () => Array.from(new Set(members.map((m) => m.generation))).sort((a, b) => a - b),
    [members]
  );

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
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-[#E0D8CC]">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#1F1B18]">
              Daftar Anggota Keluarga
            </h2>
            <p className="text-xs text-[#6B6258] mt-1 tabular-nums">
              Menampilkan {filtered.length} dari {members.length} anggota · Tanda (+) menandakan telah meninggal dunia
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented status filter */}
            <div className="inline-flex items-center p-1 bg-[#ECE7DD] rounded-lg">
              {([
                { id: 'all', label: 'Semua' },
                { id: 'living', label: 'Hidup' },
                { id: 'deceased', label: 'Wafat (+)' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25"
            >
              <option value="all">Semua Generasi</option>
              {generations.map((g) => (
                <option key={g} value={String(g)}>
                  Generasi {g + 1}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter kategori ikon"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | RoleIconType)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25"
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

        {/* Directory Table */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-[#E0D8CC] rounded-xl p-10 text-center">
            <p className="text-sm text-[#5C5349]">
              Tidak ada anggota keluarga yang cocok dengan pencarian atau filter saat ini.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E0D8CC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E0D8CC] bg-[#FAF8F4] text-[11px] font-semibold text-[#5C5349] tracking-wide uppercase">
                    <th className="py-3 px-4">Anggota</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4">Gen</th>
                    <th className="py-3 px-4">Tempat &amp; Tanggal Lahir</th>
                    <th className="py-3 px-4">Tanggal Wafat</th>
                    <th className="py-3 px-4">Orang Tua</th>
                    {isAdmin && <th className="py-3 px-4 text-right">Aksi</th>}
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
                      <tr
                        key={m.id}
                        className="hover:bg-[#FAF8F4] transition-colors"
                      >
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => onSelectMember(m)}
                            className="flex items-center gap-3 text-left cursor-pointer group"
                          >
                            <RoleAvatar role={m.roleIcon} isDeceased={deceased} size={38} />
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
                          {getRoleIconMeta(m.roleIcon).label}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#5C5349] tabular-nums whitespace-nowrap">
                          Gen {m.generation + 1}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#3F3A35] whitespace-nowrap tabular-nums">
                          {[m.birthPlace, formatIndonesianDate(m.birthDate, true)]
                            .filter(Boolean)
                            .join(', ') || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#5C5349] whitespace-nowrap tabular-nums">
                          {deceased
                            ? formatIndonesianDate(m.deathDate, true) || 'Almarhum/ah'
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#5C5349] max-w-[200px] truncate">
                          {parents || '—'}
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditMember(m)}
                                aria-label={`Edit ${displayName}`}
                                className="p-2 rounded-lg text-[#5C5349] hover:text-[#1B4D3E] hover:bg-[#E9F0ED] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMember(m)}
                                aria-label={`Hapus ${displayName}`}
                                className="p-2 rounded-lg text-[#5C5349] hover:text-[#8F2D1E] hover:bg-[#FCF3F1] transition-colors cursor-pointer"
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
        )}
      </div>
    </div>
  );
}
