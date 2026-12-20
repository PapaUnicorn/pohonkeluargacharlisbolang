// In-memory signed session token for Admin PIN lock (never stored in localStorage/sessionStorage)
let adminPinToken: string | null = null;

export interface AdminPinStatus {
  configured: boolean;
  source: 'secret' | 'claimed' | 'unconfigured';
}

export function getAdminPinToken(): string | null {
  return adminPinToken;
}

export function clearAdminPinToken(): void {
  adminPinToken = null;
}

export async function fetchAdminPinStatus(): Promise<AdminPinStatus> {
  const res = await fetch('/api/admin-pin/status');
  if (!res.ok) {
    throw new Error('Gagal memeriksa status kunci admin.');
  }
  return (await res.json()) as AdminPinStatus;
}

export async function setupAdminPin(passcode: string): Promise<{ token: string; message?: string }> {
  const res = await fetch('/api/admin-pin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = (await res.json()) as { token?: string; error?: string; message?: string };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Gagal menyimpan kode admin.');
  }
  adminPinToken = data.token;
  return { token: data.token, message: data.message };
}

export async function verifyAdminPin(passcode: string): Promise<string> {
  const res = await fetch('/api/admin-pin/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = (await res.json()) as { token?: string; error?: string };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Kode admin salah.');
  }
  adminPinToken = data.token;
  return data.token;
}

export async function validateAdminPinSession(): Promise<boolean> {
  if (!adminPinToken) return false;
  try {
    const res = await fetch('/api/admin-pin/session', {
      headers: { Authorization: `Bearer ${adminPinToken}` },
    });
    if (!res.ok) {
      adminPinToken = null;
      return false;
    }
    const data = (await res.json()) as { valid?: boolean };
    if (!data.valid) adminPinToken = null;
    return Boolean(data.valid);
  } catch {
    return false;
  }
}
