import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

// Session signing secret: reads env var or generates ephemeral cryptographically strong fallback in memory
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

interface StoredHash {
  salt: string;
  hash: string;
}

// First-run claimed passcode hash kept in memory only when ADMIN_PASSCODE env var is unset
let claimedPasscodeHash: StoredHash | null = null;
// Cached derived hash of process.env.ADMIN_PASSCODE to avoid recomputing scrypt twice per verify
let cachedEnvSource = '';
let cachedEnvHash: StoredHash | null = null;

// In-memory rate limiter for passcode verification (5 failures per 15 min per IP)
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function hashPasscode(code: string, saltHex?: string): StoredHash {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(code, salt, 64);
  return { salt: salt.toString('hex'), hash: derived.toString('hex') };
}

function verifyAgainstHash(code: string, stored: StoredHash): boolean {
  const candidate = crypto.scryptSync(code, Buffer.from(stored.salt, 'hex'), 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function getActivePasscodeSource(): 'env' | 'claimed' | 'unconfigured' {
  const envPass = (process.env.ADMIN_PASSCODE ?? '').trim();
  if (envPass.length > 0) return 'env';
  if (claimedPasscodeHash) return 'claimed';
  return 'unconfigured';
}

function createSignedToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin_pin', exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin_pin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const entry = failedAttempts.get(ip);
  const now = Date.now();
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailure(ip: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    failedAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailures(ip: string): void {
  failedAttempts.delete(ip);
}

function validatePasscodeFormat(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 4 || trimmed.length > 24) return null;
  return trimmed;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  // Prevent CDN/browser proxies from caching admin PIN status or session responses
  app.use('/api/admin-pin', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // Check whether admin passcode is configured via env or first-run claim
  app.get('/api/admin-pin/status', (_req: Request, res: Response) => {
    const source = getActivePasscodeSource();
    res.json({
      configured: source !== 'unconfigured',
      source: source === 'env' ? 'secret' : source,
    });
  });

  // First-run setup (only allowed when ADMIN_PASSCODE env var is empty and no passcode claimed yet)
  app.post('/api/admin-pin/setup', (req: Request, res: Response) => {
    const source = getActivePasscodeSource();
    if (source === 'env') {
      res.status(409).json({
        error: 'Kode admin sudah diatur melalui pengaturan Secrets server.',
      });
      return;
    }
    if (source === 'claimed') {
      res.status(409).json({
        error: 'Kode admin sudah dibuat sebelumnya. Silakan masukkan kode untuk membuka.',
      });
      return;
    }

    const passcode = validatePasscodeFormat(req.body?.passcode);
    if (!passcode) {
      res.status(400).json({ error: 'Kode admin harus berisi 4 hingga 24 karakter.' });
      return;
    }

    claimedPasscodeHash = hashPasscode(passcode);
    const token = createSignedToken();
    res.status(201).json({
      token,
      message: 'Kode admin berhasil dienkripsi dan diaktifkan untuk sesi ini.',
    });
  });

  // Verify admin passcode on server using scrypt + timingSafeEqual
  app.post('/api/admin-pin/verify', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(rate.retryAfterSec / 60)} menit.`,
      });
      return;
    }

    const source = getActivePasscodeSource();
    if (source === 'unconfigured') {
      res.status(400).json({
        error: 'Kode admin belum diatur. Silakan buat kode terlebih dahulu.',
      });
      return;
    }

    const candidate = validatePasscodeFormat(req.body?.passcode);
    if (!candidate) {
      res.status(400).json({ error: 'Format kode admin tidak valid.' });
      return;
    }

    let valid = false;
    if (source === 'env') {
      const envVal = (process.env.ADMIN_PASSCODE ?? '').trim();
      if (!cachedEnvHash || cachedEnvSource !== envVal) {
        cachedEnvHash = hashPasscode(envVal);
        cachedEnvSource = envVal;
      }
      valid = verifyAgainstHash(candidate, cachedEnvHash);
    } else if (claimedPasscodeHash) {
      valid = verifyAgainstHash(candidate, claimedPasscodeHash);
    }

    if (!valid) {
      recordFailure(ip);
      res.status(401).json({ error: 'Kode admin salah. Silakan periksa kembali.' });
      return;
    }

    clearFailures(ip);
    const token = createSignedToken();
    res.json({ token });
  });

  // Verify active Bearer session token
  app.get('/api/admin-pin/session', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ valid: false });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!verifySignedToken(token)) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true });
  });

  // Ensure unknown /api/* requests always return JSON instead of HTML/text fallback
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bolang Family Tree server berjalan di http://localhost:${PORT}`);
  });
}

void startServer();
