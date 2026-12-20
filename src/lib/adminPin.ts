// In-memory signed session token for Admin PIN lock (never stored in localStorage/sessionStorage)
let adminPinToken: string | null = null;

export interface AdminPinStatus {
  configured: boolean;
  source: 'secret' | 'claimed' | 'unconfigured';
}

export type AdminPinErrorCode = 'SERVER_UNAVAILABLE' | 'REQUEST_FAILED';

export class AdminPinApiError extends Error {
  readonly code: AdminPinErrorCode;

  constructor(code: AdminPinErrorCode, message: string) {
    super(message);
    this.name = 'AdminPinApiError';
    this.code = code;
  }
}

async function readJsonSafely<T>(res: Response): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();

  if (!contentType.includes('application/json')) {
    throw new AdminPinApiError(
      'SERVER_UNAVAILABLE',
      'Layanan verifikasi kode server sedang tidak tersedia pada alamat ini.'
    );
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new AdminPinApiError(
      'SERVER_UNAVAILABLE',
      'Respons verifikasi kode dari server tidak valid.'
    );
  }
}

async function fetchPinEndpoint(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, {
      ...init,
      cache: 'no-store',
    });
  } catch {
    throw new AdminPinApiError(
      'SERVER_UNAVAILABLE',
      'Tidak dapat terhubung ke layanan verifikasi kode server.'
    );
  }
}

export function getAdminPinToken(): string | null {
  return adminPinToken;
}

export function clearAdminPinToken(): void {
  adminPinToken = null;
}

export async function fetchAdminPinStatus(): Promise<AdminPinStatus> {
  const res = await fetchPinEndpoint('/api/admin-pin/status');
  const data = await readJsonSafely<Partial<AdminPinStatus> & { error?: string }>(res);
  if (!res.ok || typeof data.configured !== 'boolean' || !data.source) {
    throw new AdminPinApiError(
      res.status >= 500 || res.status === 404 ? 'SERVER_UNAVAILABLE' : 'REQUEST_FAILED',
      data.error || 'Gagal memeriksa status kunci admin.'
    );
  }
  return {
    configured: data.configured,
    source: data.source,
  };
}

export async function setupAdminPin(passcode: string): Promise<{ token: string; message?: string }> {
  const res = await fetchPinEndpoint('/api/admin-pin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await readJsonSafely<{ token?: string; error?: string; message?: string }>(res);
  if (!res.ok || !data.token) {
    throw new AdminPinApiError(
      res.status >= 500 || res.status === 404 ? 'SERVER_UNAVAILABLE' : 'REQUEST_FAILED',
      data.error || 'Gagal menyimpan kode admin.'
    );
  }
  adminPinToken = data.token;
  return { token: data.token, message: data.message };
}

export async function verifyAdminPin(passcode: string): Promise<string> {
  const res = await fetchPinEndpoint('/api/admin-pin/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await readJsonSafely<{ token?: string; error?: string }>(res);
  if (!res.ok || !data.token) {
    throw new AdminPinApiError(
      res.status >= 500 || res.status === 404 ? 'SERVER_UNAVAILABLE' : 'REQUEST_FAILED',
      data.error || 'Kode admin salah.'
    );
  }
  adminPinToken = data.token;
  return data.token;
}

export async function validateAdminPinSession(): Promise<boolean> {
  if (!adminPinToken) return false;
  try {
    const res = await fetchPinEndpoint('/api/admin-pin/session', {
      headers: { Authorization: `Bearer ${adminPinToken}` },
    });
    if (!res.ok) {
      adminPinToken = null;
      return false;
    }
    const data = await readJsonSafely<{ valid?: boolean }>(res);
    if (!data.valid) adminPinToken = null;
    return Boolean(data.valid);
  } catch {
    return false;
  }
}
