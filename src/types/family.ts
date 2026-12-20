export type RoleIconType =
  | 'kakek'
  | 'nenek'
  | 'ayah'
  | 'ibu'
  | 'remaja_putra'
  | 'remaja_putri'
  | 'bayi';

export type GenderType = 'L' | 'P';

export interface RoleIconMeta {
  id: RoleIconType;
  label: string;
  shortLabel: string;
  defaultGender: GenderType;
  defaultGenerationHint: string;
}

export const ROLE_ICONS: RoleIconMeta[] = [
  { id: 'kakek', label: 'Kakek', shortLabel: 'Kakek', defaultGender: 'L', defaultGenerationHint: 'Generasi awal / sesepuh' },
  { id: 'nenek', label: 'Nenek', shortLabel: 'Nenek', defaultGender: 'P', defaultGenerationHint: 'Generasi awal / sesepuh' },
  { id: 'ayah', label: 'Laki-laki Dewasa', shortLabel: 'Dewasa (L)', defaultGender: 'L', defaultGenerationHint: 'Dewasa / orang tua' },
  { id: 'ibu', label: 'Perempuan Dewasa', shortLabel: 'Dewasa (P)', defaultGender: 'P', defaultGenerationHint: 'Dewasa / orang tua' },
  { id: 'remaja_putra', label: 'Remaja Putra', shortLabel: 'Remaja (L)', defaultGender: 'L', defaultGenerationHint: 'Remaja / pemuda' },
  { id: 'remaja_putri', label: 'Remaja Putri', shortLabel: 'Remaja (P)', defaultGender: 'P', defaultGenerationHint: 'Remaja / pemudi' },
  { id: 'bayi', label: 'Bayi', shortLabel: 'Bayi', defaultGender: 'L', defaultGenerationHint: 'Anak kecil / bayi' },
];

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const OPTIONAL_ID_REGEX = /^[a-zA-Z0-9_-]*$/;

export const FIELD_LIMITS = {
  familyTitle: 100,
  familyDescription: 400,
  fullName: 150,
  nickname: 60,
  birthPlace: 120,
  birthDate: 30,
  deathDate: 30,
  deathPlace: 120,
  notes: 1000,
  maxParents: 2,
  maxSpouses: 6,
  maxGeneration: 12,
  maxOrder: 1000,
} as const;

export const DEFAULT_FAMILY_ID = 'bolang';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'akuninidijual01@gmail.com';

export interface FamilyMetadata {
  id: string;
  title: string;
  description: string;
  rootMemberId?: string;
  ownerId: string;
  driveFileId?: string;
  driveFileName?: string;
  driveSyncedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FamilyMember {
  id: string;
  familyId: string;
  fullName: string;
  nickname?: string;
  roleIcon: RoleIconType;
  gender: GenderType;
  birthPlace: string;
  birthDate: string; // YYYY-MM-DD or ''
  isDeceased: boolean;
  deathDate: string; // YYYY-MM-DD or ''
  deathPlace?: string;
  parentIds: string[];
  spouseIds: string[];
  generation: number;
  order: number;
  notes?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberFormData {
  fullName: string;
  nickname: string;
  roleIcon: RoleIconType;
  gender: GenderType;
  birthPlace: string;
  birthDate: string;
  isDeceased: boolean;
  deathDate: string;
  deathPlace: string;
  parentIds: string[];
  spouseIds: string[];
  generation: number;
  order: number;
  notes: string;
}

export interface FamilyTreeExportPayload {
  format: 'bolang-family-tree-v1';
  exportedAt: string;
  family: {
    id: string;
    title: string;
    description: string;
    rootMemberId?: string;
  };
  members: Array<{
    id: string;
    fullName: string;
    nickname?: string;
    roleIcon: RoleIconType;
    gender: GenderType;
    birthPlace: string;
    birthDate: string;
    isDeceased: boolean;
    deathDate: string;
    deathPlace?: string;
    parentIds: string[];
    spouseIds: string[];
    generation: number;
    order: number;
    notes?: string;
  }>;
}

export function getRoleIconMeta(roleIcon: RoleIconType): RoleIconMeta {
  return ROLE_ICONS.find((r) => r.id === roleIcon) ?? ROLE_ICONS[2];
}

/**
 * Cleanly strips any leading "♱" or "+" signs so raw names don't duplicate the memorial cross prefix.
 */
export function stripCrossPrefix(rawName: string): string {
  return rawName.trim().replace(/^([+♱]\s*)+/, '').trim();
}

/**
 * Formats display name with "♱ " prefix whenever the member is deceased.
 */
export function formatDisplayName(member: Pick<FamilyMember, 'fullName' | 'isDeceased' | 'deathDate'>): string {
  const cleanName = stripCrossPrefix(member.fullName);
  const deceased = Boolean(member.isDeceased || (member.deathDate && member.deathDate.trim().length > 0));
  return deceased ? `♱ ${cleanName}` : cleanName;
}

export function isMemberDeceased(member: Pick<FamilyMember, 'isDeceased' | 'deathDate'>): boolean {
  return Boolean(member.isDeceased || (member.deathDate && member.deathDate.trim().length > 0));
}

const INDONESIAN_MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const INDONESIAN_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function formatIndonesianDate(dateStr?: string, short = false): string {
  if (!dateStr || !dateStr.trim()) return '';
  const trimmed = dateStr.trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]) - 1;
    const day = Number(ymd[3]);
    const monthList = short ? INDONESIAN_MONTHS_SHORT : INDONESIAN_MONTHS;
    if (month >= 0 && month < 12) {
      return `${day} ${monthList[month]} ${year}`;
    }
  }
  const ym = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (ym) {
    const month = Number(ym[2]) - 1;
    const monthList = short ? INDONESIAN_MONTHS_SHORT : INDONESIAN_MONTHS;
    if (month >= 0 && month < 12) {
      return `${monthList[month]} ${ym[1]}`;
    }
  }
  return trimmed;
}

export function extractYear(dateStr?: string): string {
  if (!dateStr) return '';
  const match = /(\d{4})/.exec(dateStr);
  return match ? match[1] : '';
}

export function getGenderLabel(gender: GenderType): 'Laki-laki' | 'Perempuan' {
  return gender === 'P' ? 'Perempuan' : 'Laki-laki';
}

export function getDeceasedLabel(member: Pick<FamilyMember, 'gender'>): 'Almarhum' | 'Almarhumah' {
  return member.gender === 'P' ? 'Almarhumah' : 'Almarhum';
}

export function formatLifespan(
  member: Pick<FamilyMember, 'birthDate' | 'deathDate' | 'isDeceased' | 'gender'>
): string {
  const bYear = extractYear(member.birthDate);
  const deceased = isMemberDeceased(member);
  const dYear = extractYear(member.deathDate);
  if (bYear && deceased) {
    return `${bYear} – ${dYear || getDeceasedLabel(member)}`;
  }
  if (bYear) return `Lahir ${bYear}`;
  if (deceased) return dYear ? `Wafat ${dYear}` : getDeceasedLabel(member);
  return 'Tanggal lahir belum diisi';
}

export function calculateAgeText(member: Pick<FamilyMember, 'birthDate' | 'deathDate' | 'isDeceased'>): string {
  if (!member.birthDate) return '';
  const bMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(member.birthDate.trim());
  if (!bMatch) return '';
  const birth = new Date(Number(bMatch[1]), Number(bMatch[2]) - 1, Number(bMatch[3]));
  let end = new Date();
  if (isMemberDeceased(member)) {
    const dMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(member.deathDate.trim());
    if (!dMatch) return '';
    end = new Date(Number(dMatch[1]), Number(dMatch[2]) - 1, Number(dMatch[3]));
  }
  let age = end.getFullYear() - birth.getFullYear();
  const m = end.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && end.getDate() < birth.getDate())) {
    age--;
  }
  if (age < 0 || age > 130) return '';
  return isMemberDeceased(member) ? `${age} tahun (usia wafat)` : `${age} tahun`;
}

export function sanitizeFamilyId(input: string): string {
  const cleaned = input.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return (cleaned || DEFAULT_FAMILY_ID).slice(0, 64);
}
