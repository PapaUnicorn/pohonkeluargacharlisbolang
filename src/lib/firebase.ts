import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../types/family';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const createGoogleProvider = () => {
  const provider = new GoogleAuthProvider();
  for (const scope of DRIVE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
};

// In-memory access token cache (never stored in localStorage or sessionStorage)
let cachedDriveAccessToken: string | null = null;
let isSigningIn = false;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Koneksi Firestore offline. Periksa konfigurasi Firebase.');
      return false;
    }
    // Permission denied on test/connection is expected because default-deny blocks it; connection is alive.
    return true;
  }
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email && user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export function subscribeAuthState(
  callback: (state: {
    user: User | null;
    driveAccessToken: string | null;
    isAdmin: boolean;
    authReady: boolean;
  }) => void
) {
  return onAuthStateChanged(auth, async (user) => {
    if (isSigningIn) return;
    if (!user) {
      cachedDriveAccessToken = null;
      callback({ user: null, driveAccessToken: null, isAdmin: false, authReady: true });
      return;
    }
    const admin = await checkIsAdmin(user);
    callback({
      user,
      driveAccessToken: cachedDriveAccessToken,
      isAdmin: admin,
      authReady: true,
    });
  });
}

export async function signInWithGoogleForAdminAndDrive(): Promise<{
  user: User;
  accessToken: string | null;
  isAdmin: boolean;
}> {
  isSigningIn = true;
  try {
    const provider = createGoogleProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedDriveAccessToken = credential?.accessToken ?? null;
    const admin = await checkIsAdmin(result.user);
    return {
      user: result.user,
      accessToken: cachedDriveAccessToken,
      isAdmin: admin,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedDriveToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearCachedDriveToken(): void {
  cachedDriveAccessToken = null;
}

export async function logoutGoogle(): Promise<void> {
  cachedDriveAccessToken = null;
  await signOut(auth);
}

export function parseFirestoreErrorMessage(err: unknown): string {
  if (!err) return 'Terjadi kesalahan yang tidak diketahui.';
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed.error) {
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'Akses ditolak. Pastikan Anda masuk menggunakan akun Admin yang terdaftar.';
      }
      if (parsed.error.includes('Quota exceeded')) {
        return 'Kuota harian basis data tercapai. Silakan coba lagi besok setelah kuota direset.';
      }
      return parsed.error;
    }
  } catch {
    // plain string
  }
  if (raw.includes('Quota exceeded')) {
    return 'Kuota harian basis data tercapai. Silakan coba lagi besok setelah kuota direset.';
  }
  if (raw.includes('popup-closed-by-user')) {
    return 'Jendela masuk Google ditutup sebelum selesai.';
  }
  if (raw.includes('popup-blocked')) {
    return 'Pop-up masuk Google diblokir browser. Izinkan pop-up lalu coba kembali.';
  }
  return raw;
}
