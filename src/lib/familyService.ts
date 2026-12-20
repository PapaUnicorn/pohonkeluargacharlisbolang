import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  FIELD_LIMITS,
  stripCrossPrefix,
  VALID_ID_REGEX,
  type FamilyMember,
  type FamilyMetadata,
  type FamilyTreeExportPayload,
  type MemberFormData,
} from '../types/family';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function clampStr(val: string | undefined | null, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function clampInt(val: number, min: number, max: number): number {
  const n = Number.isFinite(val) ? Math.round(val) : min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeIdList(ids: string[], max: number, excludeId?: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    const clean = id.trim();
    if (!clean || clean === excludeId) continue;
    if (!VALID_ID_REGEX.test(clean) || clean.length > 128) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= max) break;
  }
  return result;
}

export function generateMemberId(fullName: string): string {
  const slug = stripCrossPrefix(fullName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 8);
  const id = `${slug || 'anggota'}_${Date.now().toString(36)}_${rand}`;
  return id.slice(0, 64);
}

export async function ensureFamilyDoc(
  familyId: string,
  ownerId: string,
  defaults?: { title?: string; description?: string }
): Promise<void> {
  const path = `families/${familyId}`;
  try {
    const ref = doc(db, 'families', familyId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        title: clampStr(defaults?.title || 'Keluarga Besar Bolang', FIELD_LIMITS.familyTitle),
        description: clampStr(
          defaults?.description || 'Arsip silsilah keluarga lintas generasi yang dapat dibagikan kepada seluruh anggota keluarga.',
          FIELD_LIMITS.familyDescription
        ),
        rootMemberId: '',
        ownerId,
        driveFileId: '',
        driveFileName: '',
        driveSyncedAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateFamilyMetadata(
  familyId: string,
  updates: {
    title?: string;
    description?: string;
    driveFileId?: string;
    driveFileName?: string;
    driveSyncedAt?: string;
  },
  ownerUid?: string
): Promise<void> {
  const path = `families/${familyId}`;
  const ref = doc(db, 'families', familyId);
  const effectiveOwnerId = ownerUid || auth.currentUser?.uid || '';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (!effectiveOwnerId) {
        throw new Error('Silakan masuk sebagai Admin terlebih dahulu.');
      }
      await setDoc(ref, {
        title: clampStr(updates.title || 'Keluarga Besar Bolang', FIELD_LIMITS.familyTitle) || 'Keluarga Besar Bolang',
        description: clampStr(
          updates.description ??
            'Arsip silsilah keluarga lintas generasi yang dapat dibagikan kepada seluruh anggota keluarga.',
          FIELD_LIMITS.familyDescription
        ),
        rootMemberId: '',
        ownerId: effectiveOwnerId,
        driveFileId: clampStr(updates.driveFileId, 200),
        driveFileName: clampStr(updates.driveFileName, 200),
        driveSyncedAt: clampStr(updates.driveSyncedAt, 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) {
      payload.title = clampStr(updates.title, FIELD_LIMITS.familyTitle) || 'Silsilah Keluarga';
    }
    if (updates.description !== undefined) {
      payload.description = clampStr(updates.description, FIELD_LIMITS.familyDescription);
    }
    if (updates.driveFileId !== undefined) {
      payload.driveFileId = clampStr(updates.driveFileId, 200);
    }
    if (updates.driveFileName !== undefined) {
      payload.driveFileName = clampStr(updates.driveFileName, 200);
    }
    if (updates.driveSyncedAt !== undefined) {
      payload.driveSyncedAt = clampStr(updates.driveSyncedAt, 60);
    }
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeFamilyMetadata(
  familyId: string,
  onData: (meta: FamilyMetadata | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `families/${familyId}`;
  return onSnapshot(
    doc(db, 'families', familyId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        id: snap.id,
        title: String(d.title ?? 'Keluarga Besar Bolang'),
        description: String(d.description ?? ''),
        rootMemberId: d.rootMemberId ? String(d.rootMemberId) : undefined,
        ownerId: String(d.ownerId ?? ''),
        driveFileId: d.driveFileId ? String(d.driveFileId) : undefined,
        driveFileName: d.driveFileName ? String(d.driveFileName) : undefined,
        driveSyncedAt: d.driveSyncedAt ? String(d.driveSyncedAt) : undefined,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      });
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeFamilyMembers(
  familyId: string,
  onData: (members: FamilyMember[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `families/${familyId}/members`;
  const q = query(
    collection(db, 'families', familyId, 'members'),
    where('familyId', '==', familyId),
    limit(300)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const members: FamilyMember[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          familyId: String(d.familyId ?? familyId),
          fullName: String(d.fullName ?? 'Tanpa Nama'),
          nickname: d.nickname ? String(d.nickname) : '',
          roleIcon: (d.roleIcon ?? 'ayah') as FamilyMember['roleIcon'],
          gender: (d.gender === 'P' ? 'P' : 'L') as FamilyMember['gender'],
          birthPlace: String(d.birthPlace ?? ''),
          birthDate: String(d.birthDate ?? ''),
          isDeceased: Boolean(d.isDeceased),
          deathDate: String(d.deathDate ?? ''),
          deathPlace: d.deathPlace ? String(d.deathPlace) : '',
          parentIds: Array.isArray(d.parentIds) ? d.parentIds.map(String) : [],
          spouseIds: Array.isArray(d.spouseIds) ? d.spouseIds.map(String) : [],
          generation: typeof d.generation === 'number' ? d.generation : 0,
          order: typeof d.order === 'number' ? d.order : 0,
          notes: d.notes ? String(d.notes) : '',
          createdBy: String(d.createdBy ?? ''),
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        };
      });
      members.sort((a, b) => {
        if (a.generation !== b.generation) return a.generation - b.generation;
        if (a.order !== b.order) return a.order - b.order;
        return a.fullName.localeCompare(b.fullName, 'id');
      });
      onData(members);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveFamilyMember(
  familyId: string,
  userId: string,
  data: MemberFormData,
  existingMember: FamilyMember | null,
  allMembers: FamilyMember[]
): Promise<string> {
  await ensureFamilyDoc(familyId, userId);

  const memberId = existingMember ? existingMember.id : generateMemberId(data.fullName);
  const cleanName = clampStr(stripCrossPrefix(data.fullName), FIELD_LIMITS.fullName);
  if (!cleanName) {
    throw new Error('Nama lengkap wajib diisi.');
  }

  const deathDate = clampStr(data.deathDate, FIELD_LIMITS.deathDate);
  const isDeceased = Boolean(data.isDeceased || deathDate.length > 0);
  const parentIds = sanitizeIdList(data.parentIds, FIELD_LIMITS.maxParents, memberId);
  const spouseIds = sanitizeIdList(data.spouseIds, FIELD_LIMITS.maxSpouses, memberId);

  const path = `families/${familyId}/members/${memberId}`;
  try {
    const batch = writeBatch(db);
    const memberRef = doc(db, 'families', familyId, 'members', memberId);

    const commonFields = {
      fullName: cleanName,
      nickname: clampStr(data.nickname, FIELD_LIMITS.nickname),
      roleIcon: data.roleIcon,
      gender: data.gender,
      birthPlace: clampStr(data.birthPlace, FIELD_LIMITS.birthPlace),
      birthDate: clampStr(data.birthDate, FIELD_LIMITS.birthDate),
      isDeceased,
      deathDate: isDeceased ? deathDate : '',
      deathPlace: isDeceased ? clampStr(data.deathPlace, FIELD_LIMITS.deathPlace) : '',
      parentIds,
      spouseIds,
      generation: clampInt(data.generation, 0, FIELD_LIMITS.maxGeneration),
      order: clampInt(data.order, 0, FIELD_LIMITS.maxOrder),
      notes: clampStr(data.notes, FIELD_LIMITS.notes),
      updatedAt: serverTimestamp(),
    };

    if (existingMember) {
      batch.update(memberRef, commonFields);
    } else {
      batch.set(memberRef, {
        ...commonFields,
        familyId,
        createdBy: userId,
        createdAt: serverTimestamp(),
      });
    }

    // Keep reciprocal spouse links synchronized cleanly
    const prevSpouses = new Set(existingMember?.spouseIds ?? []);
    const nextSpouses = new Set(spouseIds);

    for (const sId of nextSpouses) {
      const spouse = allMembers.find((m) => m.id === sId);
      if (spouse && !spouse.spouseIds.includes(memberId)) {
        const updatedSpouseIds = sanitizeIdList([...spouse.spouseIds, memberId], FIELD_LIMITS.maxSpouses, spouse.id);
        batch.update(doc(db, 'families', familyId, 'members', sId), {
          spouseIds: updatedSpouseIds,
          updatedAt: serverTimestamp(),
        });
      }
    }
    for (const sId of prevSpouses) {
      if (!nextSpouses.has(sId)) {
        const spouse = allMembers.find((m) => m.id === sId);
        if (spouse && spouse.spouseIds.includes(memberId)) {
          const updatedSpouseIds = spouse.spouseIds.filter((id) => id !== memberId);
          batch.update(doc(db, 'families', familyId, 'members', sId), {
            spouseIds: updatedSpouseIds,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
    return memberId;
  } catch (err) {
    handleFirestoreError(err, existingMember ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteFamilyMember(
  familyId: string,
  memberId: string,
  allMembers: FamilyMember[]
): Promise<void> {
  const path = `families/${familyId}/members/${memberId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'families', familyId, 'members', memberId));

    // Clean up parentIds and spouseIds references on remaining members
    for (const other of allMembers) {
      if (other.id === memberId) continue;
      const hasParent = other.parentIds.includes(memberId);
      const hasSpouse = other.spouseIds.includes(memberId);
      if (hasParent || hasSpouse) {
        const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (hasParent) {
          updatePayload.parentIds = other.parentIds.filter((id) => id !== memberId);
        }
        if (hasSpouse) {
          updatePayload.spouseIds = other.spouseIds.filter((id) => id !== memberId);
        }
        batch.update(doc(db, 'families', familyId, 'members', other.id), updatePayload);
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function buildExportPayload(
  family: FamilyMetadata,
  members: FamilyMember[]
): FamilyTreeExportPayload {
  return {
    format: 'bolang-family-tree-v1',
    exportedAt: new Date().toISOString(),
    family: {
      id: family.id,
      title: family.title,
      description: family.description,
      rootMemberId: family.rootMemberId,
    },
    members: members.map((m) => ({
      id: m.id,
      fullName: stripCrossPrefix(m.fullName),
      nickname: m.nickname || '',
      roleIcon: m.roleIcon,
      gender: m.gender,
      birthPlace: m.birthPlace,
      birthDate: m.birthDate,
      isDeceased: m.isDeceased,
      deathDate: m.deathDate,
      deathPlace: m.deathPlace || '',
      parentIds: m.parentIds,
      spouseIds: m.spouseIds,
      generation: m.generation,
      order: m.order,
      notes: m.notes || '',
    })),
  };
}

/**
 * Replaces the Firestore family tree members with data imported from Google Drive JSON backup.
 */
export async function importPayloadToFirestore(
  familyId: string,
  userId: string,
  payload: FamilyTreeExportPayload,
  driveMeta?: { fileId: string; fileName: string }
): Promise<number> {
  await ensureFamilyDoc(familyId, userId, {
    title: payload.family?.title || 'Keluarga Besar Bolang',
    description: payload.family?.description || '',
  });

  const existingSnap = await getDocs(
    query(
      collection(db, 'families', familyId, 'members'),
      where('familyId', '==', familyId),
      limit(300)
    )
  );
  const batch = writeBatch(db);

  // Update metadata
  batch.update(doc(db, 'families', familyId), {
    title: clampStr(payload.family?.title || 'Keluarga Besar Bolang', FIELD_LIMITS.familyTitle),
    description: clampStr(payload.family?.description || '', FIELD_LIMITS.familyDescription),
    ...(driveMeta
      ? {
          driveFileId: clampStr(driveMeta.fileId, 200),
          driveFileName: clampStr(driveMeta.fileName, 200),
          driveSyncedAt: new Date().toISOString(),
        }
      : {}),
    updatedAt: serverTimestamp(),
  });

  // Delete previous members
  for (const oldDoc of existingSnap.docs) {
    batch.delete(oldDoc.ref);
  }

  // Write imported members (up to 250 safe in one batch with deletions, keep sane)
  const imported = payload.members.slice(0, 200);
  const validIds = new Set<string>();
  const idMap = new Map<string, string>();

  imported.forEach((m, idx) => {
    const rawId = m.id && VALID_ID_REGEX.test(m.id) ? m.id.slice(0, 64) : `anggota_${idx + 1}_${Date.now().toString(36)}`;
    idMap.set(m.id, rawId);
    validIds.add(rawId);
  });

  imported.forEach((m, idx) => {
    const newId = idMap.get(m.id) ?? `anggota_${idx + 1}`;
    const mappedParents = sanitizeIdList(
      (m.parentIds ?? []).map((pid) => idMap.get(pid) ?? pid).filter((pid) => validIds.has(pid)),
      FIELD_LIMITS.maxParents,
      newId
    );
    const mappedSpouses = sanitizeIdList(
      (m.spouseIds ?? []).map((sid) => idMap.get(sid) ?? sid).filter((sid) => validIds.has(sid)),
      FIELD_LIMITS.maxSpouses,
      newId
    );
    const cleanDeathDate = clampStr(m.deathDate, FIELD_LIMITS.deathDate);
    const deceased = Boolean(m.isDeceased || cleanDeathDate.length > 0);
    const allowedRoles = ['kakek', 'nenek', 'ayah', 'ibu', 'remaja_putra', 'remaja_putri', 'bayi'];
    const roleIcon = allowedRoles.includes(m.roleIcon) ? m.roleIcon : (m.gender === 'P' ? 'ibu' : 'ayah');

    batch.set(doc(db, 'families', familyId, 'members', newId), {
      familyId,
      fullName: clampStr(stripCrossPrefix(m.fullName || 'Tanpa Nama'), FIELD_LIMITS.fullName) || 'Tanpa Nama',
      nickname: clampStr(m.nickname, FIELD_LIMITS.nickname),
      roleIcon,
      gender: m.gender === 'P' ? 'P' : 'L',
      birthPlace: clampStr(m.birthPlace, FIELD_LIMITS.birthPlace),
      birthDate: clampStr(m.birthDate, FIELD_LIMITS.birthDate),
      isDeceased: deceased,
      deathDate: deceased ? cleanDeathDate : '',
      deathPlace: deceased ? clampStr(m.deathPlace, FIELD_LIMITS.deathPlace) : '',
      parentIds: mappedParents,
      spouseIds: mappedSpouses,
      generation: clampInt(m.generation ?? 0, 0, FIELD_LIMITS.maxGeneration),
      order: clampInt(m.order ?? idx, 0, FIELD_LIMITS.maxOrder),
      notes: clampStr(m.notes, FIELD_LIMITS.notes),
      createdBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
    return imported.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${familyId}/members`);
  }
}

/**
 * Explicit user-triggered sample starter tree (9 members covering ALL 7 requested icons & deceased + marker).
 */
export async function seedSampleFamilyTemplate(familyId: string, userId: string): Promise<void> {
  await ensureFamilyDoc(familyId, userId, {
    title: 'Keluarga Besar Bolang',
    description: 'Silsilah tiga generasi keluarga contoh — silakan ubah, tambah, atau hapus data sesuai keluarga asli Anda.',
  });

  const sampleMembers: Array<Omit<FamilyMember, 'familyId' | 'createdBy' | 'createdAt' | 'updatedAt'>> = [
    {
      id: 'kakek_antonius',
      fullName: 'Antonius Bolang',
      nickname: 'Opa Toni',
      roleIcon: 'kakek',
      gender: 'L',
      birthPlace: 'Manado',
      birthDate: '1938-04-14',
      isDeceased: true,
      deathDate: '2016-11-08',
      deathPlace: 'Manado',
      parentIds: [],
      spouseIds: ['nenek_maria'],
      generation: 0,
      order: 0,
      notes: 'Sesepuh generasi pertama keluarga Bolang.',
    },
    {
      id: 'nenek_maria',
      fullName: 'Maria Sondakh',
      nickname: 'Oma Mia',
      roleIcon: 'nenek',
      gender: 'P',
      birthPlace: 'Tomohon',
      birthDate: '1942-08-22',
      isDeceased: false,
      deathDate: '',
      deathPlace: '',
      parentIds: [],
      spouseIds: ['kakek_antonius'],
      generation: 0,
      order: 1,
      notes: 'Hobi merawat tanaman anggrek dan berkumpul bersama cucu.',
    },
    {
      id: 'ayah_hendra',
      fullName: 'Hendra Bolang',
      nickname: 'Hendra',
      roleIcon: 'ayah',
      gender: 'L',
      birthPlace: 'Manado',
      birthDate: '1968-02-19',
      isDeceased: false,
      deathDate: '',
      deathPlace: '',
      parentIds: ['kakek_antonius', 'nenek_maria'],
      spouseIds: ['ibu_sari'],
      generation: 1,
      order: 0,
      notes: 'Anak sulung, berdomisili di Jakarta.',
    },
    {
      id: 'ibu_sari',
      fullName: 'Sari Wulandari',
      nickname: 'Sari',
      roleIcon: 'ibu',
      gender: 'P',
      birthPlace: 'Bandung',
      birthDate: '1971-06-05',
      isDeceased: false,
      deathDate: '',
      deathPlace: '',
      parentIds: [],
      spouseIds: ['ayah_hendra'],
      generation: 1,
      order: 1,
      notes: 'Menantu keluarga Bolang.',
    },
    {
      id: 'ibu_grace',
      fullName: 'Grace Bolang',
      nickname: 'Grace',
      roleIcon: 'ibu',
      gender: 'P',
      birthPlace: 'Manado',
      birthDate: '1972-12-10',
      isDeceased: false,
      deathDate: '',
      deathPlace: '',
      parentIds: ['kakek_antonius', 'nenek_maria'],
      spouseIds: ['ayah_daniel'],
      generation: 1,
      order: 2,
      notes: 'Anak kedua, berdomisili di Surabaya.',
    },
    {
      id: 'ayah_daniel',
      fullName: 'Daniel Wibowo',
      nickname: 'Dan',
      roleIcon: 'ayah',
      gender: 'L',
      birthPlace: 'Surabaya',
      birthDate: '1970-09-30',
      isDeceased: false,
      deathDate: '',
      deathPlace: '',
      parentIds: [],
      spouseIds: ['ibu_grace'],
      generation: 1,
      order: 3,
      notes: '',
    },
    {
      id: 'remaja_rafael',
      fullName: 'Rafael Bolang',
      nickname: 'Rafa',
      roleIcon: 'remaja_putra',
      gender: 'L',
      birthPlace: 'Jakarta',
      birthDate: '2008-03-17',
      isDeceased: false,
      deathDate: '',
      deathPlace: '',
      parentIds: ['ayah_hendra', 'ibu_sari'],
      spouseIds: [],
      generation: 2,
      order: 0,
      notes: 'Pelajar SMA, gemar musik dan sepak bola.',
    },
    {
      id: 'remaja_nadia',
      fullName: 'Nadia Bolang',
      nickname: 'Nadia',
      roleIcon: 'remaja_putri',
      gender: 'P',
      birthPlace: 'Jakarta',
      birthDate: '2011-10-04',
      isDeceased: false,
      deathDate: '',
      deathPlace: '',
      parentIds: ['ayah_hendra', 'ibu_sari'],
      spouseIds: [],
      generation: 2,
      order: 1,
      notes: 'Suka menggambar dan membaca.',
    },
    {
      id: 'bayi_clara',
      fullName: 'Clara Wibowo',
      nickname: 'Clara',
      roleIcon: 'bayi',
      gender: 'P',
      birthPlace: 'Surabaya',
      birthDate: '2025-07-12',
      isDeceased: false,
      deathDate: '',
      deathPlace: '',
      parentIds: ['ibu_grace', 'ayah_daniel'],
      spouseIds: [],
      generation: 2,
      order: 2,
      notes: 'Cucu bungsu di keluarga.',
    },
  ];

  const batch = writeBatch(db);
  for (const m of sampleMembers) {
    batch.set(doc(db, 'families', familyId, 'members', m.id), {
      ...m,
      familyId,
      createdBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${familyId}/members`);
  }
}

export async function addAdminByUid(
  uid: string,
  email: string,
  displayName: string,
  addedByUid: string
): Promise<void> {
  const cleanUid = uid.trim();
  if (!VALID_ID_REGEX.test(cleanUid)) {
    throw new Error('UID admin tidak valid (gunakan huruf, angka, _ atau -).');
  }
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: clampStr(email, 150),
      displayName: clampStr(displayName || email, 120),
      addedBy: addedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeAdminByUid(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listAdmins(): Promise<Array<{ uid: string; email: string; displayName: string }>> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => ({
      uid: d.id,
      email: String(d.data().email ?? ''),
      displayName: String(d.data().displayName ?? ''),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
