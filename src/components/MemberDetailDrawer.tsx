import { Baby, Heart, Pencil, Trash2, UserPlus, X } from 'lucide-react';
import {
  calculateAgeText,
  formatDisplayName,
  formatIndonesianDate,
  getDeceasedLabel,
  getGenderLabel,
  getRoleIconMeta,
  isMemberDeceased,
  type FamilyMember,
} from '../types/family';
import { RoleAvatar } from './RoleAvatar';

interface MemberDetailDrawerProps {
  member: FamilyMember | null;
  allMembers: FamilyMember[];
  isAdmin: boolean;
  onClose: () => void;
  onFocusMember: (member: FamilyMember) => void;
  onEdit: (member: FamilyMember) => void;
  onDelete: (member: FamilyMember) => void;
  onAddChild: (parent: FamilyMember) => void;
  onAddSpouse: (member: FamilyMember) => void;
}

export function MemberDetailDrawer({
  member,
  allMembers,
  isAdmin,
  onClose,
  onFocusMember,
  onEdit,
  onDelete,
  onAddChild,
  onAddSpouse,
}: MemberDetailDrawerProps) {
  if (!member) return null;

  const deceased = isMemberDeceased(member);
  const displayName = formatDisplayName(member);
  const roleMeta = getRoleIconMeta(member.roleIcon);
  const ageText = calculateAgeText(member);

  const byId = new Map<string, FamilyMember>();
  allMembers.forEach((m) => byId.set(m.id, m));

  const parents = member.parentIds
    .map((id) => byId.get(id))
    .filter((m): m is FamilyMember => Boolean(m));
  const spouses = member.spouseIds
    .map((id) => byId.get(id))
    .filter((m): m is FamilyMember => Boolean(m));
  const children = allMembers.filter((m) => m.parentIds.includes(member.id));

  const renderRelationButton = (rel: FamilyMember) => (
    <button
      key={rel.id}
      type="button"
      onClick={() => onFocusMember(rel)}
      className="w-full flex items-center gap-3 p-2.5 rounded-lg border border-[#E0D8CC] bg-[#FAF8F4] hover:bg-white hover:border-[#1B4D3E]/50 transition-colors text-left cursor-pointer min-h-[52px]"
    >
      <RoleAvatar role={rel.roleIcon} isDeceased={isMemberDeceased(rel)} size={36} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium text-[#1F1B18] truncate">
          {formatDisplayName(rel)}
        </div>
        <div className="text-[11px] text-[#6B6258] truncate">
          {getRoleIconMeta(rel.roleIcon).shortLabel}
          {rel.birthPlace ? ` · ${rel.birthPlace}` : ''}
        </div>
      </div>
    </button>
  );

  return (
    <>
      {/* Subtle tap-to-close backdrop on mobile/tablet */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-[#1F1B18]/25 md:hidden"
      />

      <aside
        aria-label="Detail anggota keluarga"
        className="fixed z-40 inset-x-0 bottom-0 max-h-[82vh] rounded-t-2xl border-t md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-full md:max-w-sm md:rounded-none md:border-t-0 md:border-l bg-white border-[#E0D8CC] shadow-[0_-10px_32px_rgba(31,27,24,0.14)] md:shadow-[-8px_0_28px_rgba(31,27,24,0.08)] flex flex-col animate-panel-enter"
      >
        {/* Mobile drag handle indicator */}
        <div className="md:hidden pt-2.5 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#D4CBBF]" aria-hidden="true" />
        </div>

        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-b border-[#EAE3D7] shrink-0">
          <span className="text-xs font-medium text-[#786F65]">
            Profil · Generasi {member.generation + 1}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel detail"
            className="w-10 h-10 md:w-9 md:h-9 rounded-lg flex items-center justify-center text-[#5C5349] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto soft-scroll px-5 sm:px-6 py-5 space-y-5">
          <div className="flex items-start gap-4">
            <RoleAvatar role={member.roleIcon} isDeceased={deceased} size={68} />
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="text-xs font-medium text-[#8C6239]">
                {roleMeta.label} · {member.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
              </div>
              <h2 className="font-serif text-xl font-semibold text-[#1F1B18] leading-snug mt-1 break-words">
                {displayName}
              </h2>
              {member.nickname && (
                <p className="text-xs text-[#6B6258] mt-1">
                  Panggilan: {member.nickname}
                </p>
              )}
            </div>
          </div>

          <dl className="divide-y divide-[#EDE7DD] border-y border-[#EDE7DD] text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[#786F65] shrink-0">Jenis Kelamin</dt>
              <dd className="text-right text-[#1F1B18]">
                {getGenderLabel(member.gender)}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[#786F65] shrink-0">Status</dt>
              <dd className="text-right font-medium text-[#1F1B18]">
                {deceased ? `${getDeceasedLabel(member)} (♱)` : 'Masih Hidup'}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[#786F65] shrink-0">Tempat Lahir</dt>
              <dd className="text-right text-[#1F1B18]">
                {member.birthPlace || 'Belum diisi'}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[#786F65] shrink-0">Tanggal Lahir</dt>
              <dd className="text-right text-[#1F1B18] tabular-nums">
                {formatIndonesianDate(member.birthDate) || 'Belum diisi'}
              </dd>
            </div>
            {deceased && (
              <>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#786F65] shrink-0">Tanggal Wafat</dt>
                  <dd className="text-right text-[#1F1B18] tabular-nums">
                    {formatIndonesianDate(member.deathDate) || 'Belum dicatat'}
                  </dd>
                </div>
                {member.deathPlace && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#786F65] shrink-0">Tempat Wafat</dt>
                    <dd className="text-right text-[#1F1B18]">{member.deathPlace}</dd>
                  </div>
                )}
              </>
            )}
            {ageText && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#786F65] shrink-0">Usia</dt>
                <dd className="text-right text-[#1F1B18] tabular-nums">{ageText}</dd>
              </div>
            )}
          </dl>

          {member.notes && (
            <div>
              <h3 className="text-xs font-semibold text-[#5C5349] mb-1.5">Catatan</h3>
              <p className="text-sm text-[#3F3A35] leading-relaxed whitespace-pre-wrap">
                {member.notes}
              </p>
            </div>
          )}

          <div className="space-y-3.5">
            {parents.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-[#5C5349] mb-2">Orang Tua</h3>
                <div className="space-y-2">{parents.map(renderRelationButton)}</div>
              </div>
            )}
            {spouses.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-[#5C5349] mb-2">Pasangan</h3>
                <div className="space-y-2">{spouses.map(renderRelationButton)}</div>
              </div>
            )}
            {children.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-[#5C5349] mb-2">
                  Anak ({children.length})
                </h3>
                <div className="space-y-2">{children.map(renderRelationButton)}</div>
              </div>
            )}
          </div>
        </div>

        {/* Admin Actions */}
        {isAdmin ? (
          <div className="border-t border-[#EAE3D7] bg-[#FAF8F4] px-5 py-3.5 space-y-2 shrink-0">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onAddChild(member)}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-xs font-medium text-[#1F1B18] hover:border-[#1B4D3E] cursor-pointer min-h-[42px]"
              >
                <Baby className="w-3.5 h-3.5 text-[#1B4D3E]" />
                Tambah Anak
              </button>
              <button
                type="button"
                onClick={() => onAddSpouse(member)}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-xs font-medium text-[#1F1B18] hover:border-[#8C6239] cursor-pointer min-h-[42px]"
              >
                <Heart className="w-3.5 h-3.5 text-[#8C6239]" />
                Tambah Pasangan
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onEdit(member)}
                className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-xs font-semibold hover:bg-[#143B30] cursor-pointer min-h-[42px]"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Data
              </button>
              <button
                type="button"
                onClick={() => onDelete(member)}
                aria-label="Hapus anggota keluarga"
                className="w-11 h-11 flex items-center justify-center rounded-lg border border-[#E0CFC9] bg-white text-[#8F2D1E] hover:bg-[#FCF3F1] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="border-t border-[#EAE3D7] bg-[#FAF8F4] px-5 py-3 flex items-center gap-2 text-xs text-[#6B6258] shrink-0">
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span>Mode lihat. Masuk Admin untuk mengubah data.</span>
          </div>
        )}
      </aside>
    </>
  );
}
