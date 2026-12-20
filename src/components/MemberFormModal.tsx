import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  FIELD_LIMITS,
  formatDisplayName,
  getDeceasedLabel,
  getGenderLabel,
  ROLE_ICONS,
  stripCrossPrefix,
  type FamilyMember,
  type MemberFormData,
  type RoleIconType,
} from '../types/family';
import { RoleAvatar } from './RoleAvatar';

interface MemberFormModalProps {
  open: boolean;
  editingMember: FamilyMember | null;
  preset?: Partial<MemberFormData> | null;
  allMembers: FamilyMember[];
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (data: MemberFormData) => Promise<void>;
}

const DEFAULT_FORM: MemberFormData = {
  fullName: '',
  nickname: '',
  roleIcon: 'ayah',
  gender: 'L',
  birthPlace: '',
  birthDate: '',
  isDeceased: false,
  deathDate: '',
  deathPlace: '',
  parentIds: [],
  spouseIds: [],
  generation: 0,
  order: 0,
  notes: '',
};

export function MemberFormModal({
  open,
  editingMember,
  preset,
  allMembers,
  isSaving,
  onClose,
  onSubmit,
}: MemberFormModalProps) {
  const [form, setForm] = useState<MemberFormData>(DEFAULT_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingMember) {
      setForm({
        fullName: stripCrossPrefix(editingMember.fullName),
        nickname: editingMember.nickname ?? '',
        roleIcon: editingMember.roleIcon,
        gender: editingMember.gender,
        birthPlace: editingMember.birthPlace ?? '',
        birthDate: editingMember.birthDate ?? '',
        isDeceased: Boolean(editingMember.isDeceased || editingMember.deathDate),
        deathDate: editingMember.deathDate ?? '',
        deathPlace: editingMember.deathPlace ?? '',
        parentIds: [...(editingMember.parentIds ?? [])],
        spouseIds: [...(editingMember.spouseIds ?? [])],
        generation: editingMember.generation ?? 0,
        order: editingMember.order ?? 0,
        notes: editingMember.notes ?? '',
      });
    } else {
      setForm({
        ...DEFAULT_FORM,
        order: allMembers.length,
        ...(preset ?? {}),
      });
    }
  }, [open, editingMember, preset, allMembers.length]);

  if (!open) return null;

  const candidateMembers = allMembers.filter((m) => m.id !== editingMember?.id);
  const parent1 = form.parentIds[0] ?? '';
  const parent2 = form.parentIds[1] ?? '';

  const previewName = form.fullName.trim()
    ? formatDisplayName({
        fullName: form.fullName,
        isDeceased: form.isDeceased,
        deathDate: form.deathDate,
      })
    : form.isDeceased
      ? '♱ Nama Lengkap'
      : 'Nama Lengkap';

  const handleRoleSelect = (roleId: RoleIconType) => {
    const meta = ROLE_ICONS.find((r) => r.id === roleId);
    setForm((prev) => ({
      ...prev,
      roleIcon: roleId,
      gender: roleId === 'bayi' ? prev.gender : meta?.defaultGender ?? prev.gender,
    }));
  };

  const toggleSpouse = (id: string) => {
    setForm((prev) => {
      const exists = prev.spouseIds.includes(id);
      if (exists) return { ...prev, spouseIds: prev.spouseIds.filter((s) => s !== id) };
      if (prev.spouseIds.length >= FIELD_LIMITS.maxSpouses) return prev;
      return { ...prev, spouseIds: [...prev.spouseIds, id] };
    });
  };

  const handleParentChange = (slot: 0 | 1, val: string) => {
    setForm((prev) => {
      const next = [prev.parentIds[0] ?? '', prev.parentIds[1] ?? ''];
      next[slot] = val;
      const cleaned = Array.from(new Set(next.filter(Boolean))).slice(0, 2);
      // Auto-suggest generation right below chosen parent when adding new member
      let nextGen = prev.generation;
      if (!editingMember && cleaned.length > 0) {
        const pObj = allMembers.find((m) => m.id === cleaned[0]);
        if (pObj) nextGen = Math.min(FIELD_LIMITS.maxGeneration, pObj.generation + 1);
      }
      return { ...prev, parentIds: cleaned, generation: nextGen };
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = stripCrossPrefix(form.fullName);
    if (!cleaned) {
      setError('Nama lengkap wajib diisi.');
      return;
    }
    setError('');
    try {
      await onSubmit({
        ...form,
        fullName: cleaned,
        isDeceased: Boolean(form.isDeceased || form.deathDate.trim().length > 0),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data anggota.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B18]/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-form-title"
    >
      <div className="bg-white border border-[#E0D8CC] rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-[0_20px_50px_rgba(31,27,24,0.2)] animate-panel-enter">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE3D7]">
          <div>
            <h2 id="member-form-title" className="font-serif text-xl font-semibold text-[#1F1B18]">
              {editingMember ? 'Edit Anggota Keluarga' : 'Tambah Anggota Keluarga'}
            </h2>
            <p className="text-xs text-[#786F65] mt-0.5">
              Lengkapi identitas, ikon generasi, serta status hidup atau wafat.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup formulir"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5C5349] hover:bg-[#F3EFE7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto soft-scroll px-6 py-5 space-y-6">
          {/* Live Card Preview */}
          <div className="flex items-center gap-3.5 p-3.5 rounded-lg bg-[#F8F5EF] border border-[#E0D8CC]">
            <RoleAvatar
              role={form.roleIcon}
              isDeceased={Boolean(form.isDeceased || form.deathDate)}
              size={52}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#786F65]">Pratinjau di pohon keluarga</div>
              <div className="font-serif text-base font-semibold text-[#1F1B18] truncate mt-0.5">
                {previewName}
              </div>
              <div className="text-xs text-[#6B6258] truncate">
                {getGenderLabel(form.gender)}
                {form.birthPlace ? ` · ${form.birthPlace}` : ''}
                {form.birthDate ? ` · ${form.birthDate}` : ''}
                {form.isDeceased ? ` · ${getDeceasedLabel({ gender: form.gender })}` : ''}
              </div>
            </div>
          </div>

          {/* 7 Role Icons Picker */}
          <div>
            <label className="block text-xs font-semibold text-[#1F1B18] mb-2">
              Pilih Ikon Anggota Keluarga
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {ROLE_ICONS.map((icon) => {
                const active = form.roleIcon === icon.id;
                return (
                  <button
                    key={icon.id}
                    type="button"
                    onClick={() => handleRoleSelect(icon.id)}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1B4D3E] bg-[#E9F0ED] text-[#1B4D3E]'
                        : 'border-[#E0D8CC] bg-white text-[#5C5349] hover:border-[#8C6239]'
                    }`}
                  >
                    <RoleAvatar
                      role={icon.id}
                      isDeceased={Boolean(form.isDeceased || form.deathDate)}
                      size={40}
                    />
                    <span className="text-[10.5px] font-medium text-center leading-tight">
                      {icon.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Name & Gender */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-6">
              <label htmlFor="member-fullname" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                Nama Lengkap <span className="text-[#8F2D1E]">*</span>
              </label>
              <input
                id="member-fullname"
                type="text"
                required
                maxLength={FIELD_LIMITS.fullName}
                value={form.fullName}
                onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                placeholder="Contoh: Antonius Bolang"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="member-nickname" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                Panggilan
              </label>
              <input
                id="member-nickname"
                type="text"
                maxLength={FIELD_LIMITS.nickname}
                value={form.nickname}
                onChange={(e) => setForm((prev) => ({ ...prev, nickname: e.target.value }))}
                placeholder="Opa Toni"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
              />
            </div>
            <div className="sm:col-span-3">
              <span className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                Jenis Kelamin
              </span>
              <div className="grid grid-cols-2 p-1 rounded-lg bg-[#ECE7DD] gap-1">
                {([
                  { value: 'L', label: 'L' },
                  { value: 'P', label: 'P' },
                ] as const).map((g) => (
                  <button
                    key={g.value}
                    type="button"
                    aria-label={g.value === 'L' ? 'Laki-laki' : 'Perempuan'}
                    onClick={() => setForm((prev) => ({ ...prev, gender: g.value }))}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      form.gender === g.value
                        ? 'bg-white text-[#1B4D3E] shadow-xs'
                        : 'text-[#5C5349] hover:text-[#1F1B18]'
                    }`}
                  >
                    {g.value === 'L' ? 'Laki-laki' : 'Perempuan'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Birth Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="member-birthplace" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                Tempat Lahir
              </label>
              <input
                id="member-birthplace"
                type="text"
                maxLength={FIELD_LIMITS.birthPlace}
                value={form.birthPlace}
                onChange={(e) => setForm((prev) => ({ ...prev, birthPlace: e.target.value }))}
                placeholder="Contoh: Manado"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
              />
            </div>
            <div>
              <label htmlFor="member-birthdate" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                Tanggal Lahir
              </label>
              <input
                id="member-birthdate"
                type="date"
                value={form.birthDate}
                onChange={(e) => setForm((prev) => ({ ...prev, birthDate: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
              />
            </div>
          </div>

          {/* Deceased Toggle & Death Info */}
          <div className="p-4 rounded-lg border border-[#E0D8CC] bg-[#FAF8F4] space-y-3.5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDeceased}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    isDeceased: e.target.checked,
                    deathDate: e.target.checked ? prev.deathDate : '',
                    deathPlace: e.target.checked ? prev.deathPlace : '',
                  }))
                }
                className="mt-1 w-4 h-4 accent-[#1B4D3E] rounded cursor-pointer"
              />
              <div>
                <div className="text-sm font-medium text-[#1F1B18]">
                  Sudah Meninggal ({getDeceasedLabel({ gender: form.gender })})
                </div>
                <div className="text-xs text-[#6B6258]">
                  Otomatis menampilkan simbol salib <strong className="text-[#1F1B18]">(♱)</strong> di sebelum nama dan label <strong>{getDeceasedLabel({ gender: form.gender })}</strong>.
                </div>
              </div>
            </label>

            {form.isDeceased && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label htmlFor="member-deathdate" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                    Tanggal Meninggal (opsional)
                  </label>
                  <input
                    id="member-deathdate"
                    type="date"
                    value={form.deathDate}
                    onChange={(e) => setForm((prev) => ({ ...prev, deathDate: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                  />
                </div>
                <div>
                  <label htmlFor="member-deathplace" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                    Tempat Meninggal (opsional)
                  </label>
                  <input
                    id="member-deathplace"
                    type="text"
                    maxLength={FIELD_LIMITS.deathPlace}
                    value={form.deathPlace}
                    onChange={(e) => setForm((prev) => ({ ...prev, deathPlace: e.target.value }))}
                    placeholder="Contoh: Manado"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Family Relations */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="member-parent1" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                  Orang Tua 1 (Ayah/Ibu)
                </label>
                <select
                  id="member-parent1"
                  value={parent1}
                  onChange={(e) => handleParentChange(0, e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                >
                  <option value="">— Tidak dipilih —</option>
                  {candidateMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {formatDisplayName(m)} (Gen {m.generation + 1})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="member-parent2" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                  Orang Tua 2 (opsional)
                </label>
                <select
                  id="member-parent2"
                  value={parent2}
                  onChange={(e) => handleParentChange(1, e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                >
                  <option value="">— Tidak dipilih —</option>
                  {candidateMembers
                    .filter((m) => m.id !== parent1)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatDisplayName(m)} (Gen {m.generation + 1})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {candidateMembers.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#1F1B18] mb-1.5">
                  Pasangan (opsional)
                </div>
                <div className="max-h-32 overflow-y-auto soft-scroll border border-[#E0D8CC] rounded-lg divide-y divide-[#EFE9DF] bg-white">
                  {candidateMembers.map((m) => {
                    const checked = form.spouseIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-[#FAF8F4] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSpouse(m.id)}
                          className="accent-[#8C6239] w-3.5 h-3.5 cursor-pointer"
                        />
                        <span className="font-medium text-[#1F1B18] truncate flex-1">
                          {formatDisplayName(m)}
                        </span>
                        <span className="text-[#786F65] tabular-nums shrink-0">
                          Gen {m.generation + 1}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="member-gen" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                  Generasi (1 = tertua)
                </label>
                <input
                  id="member-gen"
                  type="number"
                  min={1}
                  max={FIELD_LIMITS.maxGeneration + 1}
                  value={form.generation + 1}
                  onChange={(e) => {
                    const v = Math.max(1, Math.min(FIELD_LIMITS.maxGeneration + 1, Number(e.target.value) || 1));
                    setForm((prev) => ({ ...prev, generation: v - 1 }));
                  }}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                />
              </div>
              <div>
                <label htmlFor="member-order" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
                  Urutan Anak / Posisi
                </label>
                <input
                  id="member-order"
                  type="number"
                  min={0}
                  max={FIELD_LIMITS.maxOrder}
                  value={form.order}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      order: Math.max(0, Math.min(FIELD_LIMITS.maxOrder, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
                />
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="member-notes" className="block text-xs font-semibold text-[#1F1B18] mb-1.5">
              Catatan / Biografi Singkat
            </label>
            <textarea
              id="member-notes"
              rows={3}
              maxLength={FIELD_LIMITS.notes}
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Contoh: Hobi, domisili, atau kenangan penting keluarga."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBF] bg-white text-[#1F1B18] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/30 focus:border-[#1B4D3E]"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#FCF3F1] border border-[#E6C5BE] text-xs text-[#8F2D1E]">
              {error}
            </div>
          )}

          {/* Footer Buttons inside form */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#EAE3D7]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-[#D4CBBF] bg-white text-sm font-medium text-[#1F1B18] hover:bg-[#F3EFE7] transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-semibold hover:bg-[#143B30] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isSaving ? 'Menyimpan...' : editingMember ? 'Simpan Perubahan' : 'Simpan Anggota'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
