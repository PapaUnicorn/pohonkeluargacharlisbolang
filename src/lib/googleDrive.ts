import type { FamilyTreeExportPayload } from '../types/family';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export class DriveAuthExpiredError extends Error {
  constructor() {
    super('Sesi Google Drive telah berakhir. Silakan hubungkan ulang akun Google Anda.');
    this.name = 'DriveAuthExpiredError';
  }
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(url, { ...init, headers });
  if (response.status === 401) {
    throw new DriveAuthExpiredError();
  }
  return response;
}

/**
 * Finds or creates the dedicated folder in Google Drive for family tree backups.
 */
export async function ensureFamilyTreeFolder(accessToken: string): Promise<string> {
  const q = encodeURIComponent(
    "name = 'Bolang Family Tree' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  const res = await driveFetch(`${DRIVE_API}/files?q=${q}&fields=files(id,name)&pageSize=5`, accessToken);
  if (!res.ok) {
    throw new Error(`Gagal mencari folder di Google Drive (${res.status}).`);
  }
  const data = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }

  const createRes = await driveFetch(`${DRIVE_API}/files?fields=id,name`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Bolang Family Tree',
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) {
    throw new Error(`Gagal membuat folder di Google Drive (${createRes.status}).`);
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

/**
 * Lists JSON & PDF family tree files created by this app inside Google Drive.
 */
export async function listFamilyTreeDriveFiles(accessToken: string): Promise<DriveFileSummary[]> {
  const q = encodeURIComponent(
    "trashed = false and (mimeType = 'application/json' or mimeType = 'application/pdf')"
  );
  const fields = encodeURIComponent('files(id,name,mimeType,modifiedTime,size,webViewLink)');
  const res = await driveFetch(
    `${DRIVE_API}/files?q=${q}&fields=${fields}&orderBy=modifiedTime desc&pageSize=30`,
    accessToken
  );
  if (!res.ok) {
    throw new Error(`Gagal memuat daftar berkas Google Drive (${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveFileSummary[] };
  return data.files ?? [];
}

/**
 * Creates a new JSON backup file inside the app's Google Drive folder.
 */
export async function createDriveJsonFile(
  accessToken: string,
  fileName: string,
  payload: FamilyTreeExportPayload,
  folderId?: string
): Promise<DriveFileSummary> {
  const metadata: Record<string, unknown> = {
    name: fileName.endsWith('.json') ? fileName : `${fileName}.json`,
    mimeType: 'application/json',
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const boundary = 'bolang_drive_boundary_' + Date.now().toString(16);
  const jsonContent = JSON.stringify(payload, null, 2);

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }
  );
  if (!res.ok) {
    throw new Error(`Gagal menyimpan berkas ke Google Drive (${res.status}).`);
  }
  return (await res.json()) as DriveFileSummary;
}

/**
 * Updates an existing JSON backup file in Google Drive.
 */
export async function updateDriveJsonFile(
  accessToken: string,
  fileId: string,
  payload: FamilyTreeExportPayload
): Promise<DriveFileSummary> {
  const res = await driveFetch(
    `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,mimeType,modifiedTime,size,webViewLink`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify(payload, null, 2),
    }
  );
  if (!res.ok) {
    throw new Error(`Gagal memperbarui berkas Google Drive (${res.status}).`);
  }
  return (await res.json()) as DriveFileSummary;
}

/**
 * Downloads and parses a family tree JSON file from Google Drive.
 */
export async function readDriveJsonFile(
  accessToken: string,
  fileId: string
): Promise<FamilyTreeExportPayload> {
  const res = await driveFetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  if (!res.ok) {
    throw new Error(`Gagal membuka berkas dari Google Drive (${res.status}).`);
  }
  const parsed = (await res.json()) as Partial<FamilyTreeExportPayload>;
  if (!parsed || !Array.isArray(parsed.members)) {
    throw new Error('Format berkas JSON tidak dikenali sebagai data silsilah keluarga.');
  }
  return parsed as FamilyTreeExportPayload;
}

/**
 * Uploads a generated PDF Blob directly into Google Drive.
 */
export async function uploadDrivePdfFile(
  accessToken: string,
  fileName: string,
  pdfBlob: Blob,
  folderId?: string
): Promise<DriveFileSummary> {
  const metadata: Record<string, unknown> = {
    name: fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`,
    mimeType: 'application/pdf',
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', pdfBlob, metadata.name as string);

  const res = await driveFetch(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink`,
    accessToken,
    {
      method: 'POST',
      body: form,
    }
  );
  if (!res.ok) {
    throw new Error(`Gagal mengunggah PDF ke Google Drive (${res.status}).`);
  }
  return (await res.json()) as DriveFileSummary;
}

/**
 * Deletes a file owned by this app in Google Drive.
 */
export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
  if (!res.ok && res.status !== 204) {
    throw new Error(`Gagal menghapus berkas dari Google Drive (${res.status}).`);
  }
}
