import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { UserRole } from './types.ts';

export const PRIVATE_UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'findback-private-uploads')
  : path.resolve(process.cwd(), 'private_uploads');

function ensurePrivateUploadsDir(): void {
  if (!fs.existsSync(PRIVATE_UPLOADS_DIR)) {
    fs.mkdirSync(PRIVATE_UPLOADS_DIR, { recursive: true });
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function safeCompareSecret(input: string, expected: string): boolean {
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface ActiveSession {
  token: string;
  userId: string;
  role: UserRole;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const sessions = new Map<string, ActiveSession>();

export function createSession(userId: string, role: UserRole): ActiveSession {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const session: ActiveSession = {
    token,
    userId,
    role,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(token, session);
  return session;
}

export function getSession(token: string | undefined): ActiveSession | null {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export function revokeSession(token: string | undefined): void {
  if (!token) return;
  sessions.delete(token);
}

export function revokeOtherAdminSessions(keepToken?: string): number {
  let removed = 0;
  for (const [tok, sess] of sessions.entries()) {
    if (sess.role === 'admin' && tok !== keepToken) {
      sessions.delete(tok);
      removed += 1;
    }
  }
  return removed;
}

const adminFailures = new Map<string, { count: number; lockedUntil: number }>();
const MAX_ADMIN_FAILURES = 5;
const ADMIN_LOCKOUT_MS = 1000 * 60 * 5; // 5 minutes

export function checkAdminLockout(key: string): { locked: boolean; retryAfterSec: number } {
  const entry = adminFailures.get(key);
  if (!entry) return { locked: false, retryAfterSec: 0 };
  if (entry.lockedUntil > Date.now()) {
    return { locked: true, retryAfterSec: Math.ceil((entry.lockedUntil - Date.now()) / 1000) };
  }
  if (entry.lockedUntil && entry.lockedUntil <= Date.now()) {
    adminFailures.delete(key);
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordAdminLoginFailure(key: string): { lockedNow: boolean; attemptsLeft: number } {
  const prev = adminFailures.get(key);
  const count = (prev?.count || 0) + 1;
  if (count >= MAX_ADMIN_FAILURES) {
    adminFailures.set(key, { count, lockedUntil: Date.now() + ADMIN_LOCKOUT_MS });
    return { lockedNow: true, attemptsLeft: 0 };
  }
  adminFailures.set(key, { count, lockedUntil: 0 });
  return { lockedNow: false, attemptsLeft: MAX_ADMIN_FAILURES - count };
}

export function clearAdminLoginFailures(key: string): void {
  adminFailures.delete(key);
}

export function extractBearerToken(authHeader: string | undefined): string | undefined {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

export function createGuestTrackingToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(24).toString('base64url');
  const tokenHash = hashGuestTrackingToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashGuestTrackingToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

export function verifyGuestTrackingToken(rawToken: string, storedHash: string | undefined): boolean {
  if (!rawToken || !storedHash) return false;
  const candidate = hashGuestTrackingToken(rawToken);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeText(input: unknown, maxLen = 1000): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maxLen);
}

export function normalizeNic(nic: string): string {
  return nic.toUpperCase().replace(/[^0-9VX]/g, '');
}

export function isValidSriLankanNic(nic: string): boolean {
  const n = normalizeNic(nic);
  if (!n) return false;
  // Old 9 digits + V/X or New 12 digits
  return /^[0-9]{9}[VX]$/.test(n) || /^[0-9]{12}$/.test(n);
}

export function maskNic(nic: string): string {
  const n = normalizeNic(nic);
  if (!n) return 'Not provided';
  if (n.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, n.length - 4))}${n.slice(-4)}`;
}

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const maskedLocal = local.length <= 2 ? `${local[0] || '*'}*` : `${local.slice(0, 2)}***`;
  return `${maskedLocal}@${parts[1]}`;
}

/**
 * Redacts phone numbers, email addresses, and raw NIC numbers inside controlled Finder-Owner messages.
 */
export function redactSensitiveMessageData(text: string): { sanitized: string; redacted: boolean } {
  let redacted = false;
  let out = text;

  const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  if (emailRe.test(out)) {
    redacted = true;
    out = out.replace(emailRe, '[email hidden for privacy]');
  }

  const nicRe = /\b(?:[0-9]{9}[vVxX]|[0-9]{12})\b/g;
  if (nicRe.test(out)) {
    redacted = true;
    out = out.replace(nicRe, '[NIC hidden for privacy]');
  }

  const phoneRe = /(?:\+94|0)?[\s-]?7[0-9][\s-]?[0-9]{3}[\s-]?[0-9]{4}\b|\b\d{9,11}\b/g;
  if (phoneRe.test(out)) {
    redacted = true;
    out = out.replace(phoneRe, '[phone hidden for privacy]');
  }

  return { sanitized: out, redacted };
}

/**
 * Validates base64 image upload bytes (magic bytes + MIME + size <= 5MB).
 */
export function validateAndSaveImage(dataUrlOrBase64: string): {
  ok: boolean;
  error?: string;
  mimeType?: 'image/jpeg' | 'image/png';
  storedFileName?: string;
  byteLength?: number;
  base64Payload?: string;
} {
  if (!dataUrlOrBase64 || typeof dataUrlOrBase64 !== 'string') {
    return { ok: false, error: 'Image file data is missing.' };
  }

  let declaredMime = '';
  let rawBase64 = dataUrlOrBase64.trim();

  if (rawBase64.startsWith('data:')) {
    const match = rawBase64.match(/^data:(image\/(?:jpeg|jpg|png));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      return { ok: false, error: 'Only JPG, JPEG, and PNG image files are supported.' };
    }
    declaredMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    rawBase64 = match[2].replace(/\s+/g, '');
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'Uploaded file appears to be empty or corrupted.' };
  }
  const MAX_BYTES = 5 * 1024 * 1024;
  if (buffer.length > MAX_BYTES) {
    return { ok: false, error: 'Image exceeds the 5 MB file size limit.' };
  }

  // Verify actual magic bytes
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;

  if (!isJpeg && !isPng) {
    return { ok: false, error: 'File content is not a valid JPEG or PNG image.' };
  }

  const verifiedMime: 'image/jpeg' | 'image/png' = isJpeg ? 'image/jpeg' : 'image/png';
  if (declaredMime && declaredMime !== verifiedMime) {
    return { ok: false, error: 'Image file extension does not match its actual format.' };
  }

  const ext = verifiedMime === 'image/jpeg' ? '.jpg' : '.png';
  const storedFileName = `${crypto.randomUUID()}${ext}`;
  const resolvedPath = path.resolve(PRIVATE_UPLOADS_DIR, storedFileName);
  if (!resolvedPath.startsWith(PRIVATE_UPLOADS_DIR + path.sep)) {
    return { ok: false, error: 'Invalid upload storage path.' };
  }

  ensurePrivateUploadsDir();
  fs.writeFileSync(resolvedPath, buffer);
  return {
    ok: true,
    mimeType: verifiedMime,
    storedFileName,
    byteLength: buffer.length,
    base64Payload: buffer.toString('base64'),
  };
}

export function resolvePrivateUpload(storedFileName: string): string | null {
  const safeBase = path.basename(storedFileName);
  const resolvedPath = path.resolve(PRIVATE_UPLOADS_DIR, safeBase);
  if (!resolvedPath.startsWith(PRIVATE_UPLOADS_DIR + path.sep)) return null;
  if (!fs.existsSync(resolvedPath)) return null;
  return resolvedPath;
}

/**
 * Simple sliding-window in-memory rate limiter.
 */
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxRequests) {
    rateBuckets.set(key, list);
    return false;
  }
  list.push(now);
  rateBuckets.set(key, list);
  return true;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
