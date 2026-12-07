import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { db } from '../db/sqlite.js';

export const SESSION_COOKIE_NAME = 'iso_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthUser {
  uid: string;
  email: string;
  name: string;
  picture?: string;
  role: 'admin' | 'instructor' | 'content_editor';
  isAdmin: true;
  accountStatus: 'active';
  bio?: string;
}

export interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

export function timingSafeSecretMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

interface TokenPayload {
  uid: string;
  email: string;
  iat: number;
  exp: number;
}

export function createSessionToken(uid: string, email: string): string {
  const now = Date.now();
  const payload: TokenPayload = {
    uid,
    email,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', env.SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', env.SESSION_SECRET).update(body).digest('base64url');
  try {
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function extractRequestToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return { token: t, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) return { token: cookieToken, viaCookie: true };
  return { token: null, viaCookie: false };
}

function isMutatingMethod(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

function passesCsrfCheck(req: Request): boolean {
  if (!isMutatingMethod(req.method)) return true;
  if (req.headers['x-requested-with'] === 'ISOSENTINEL') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || env.isProduction;
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || env.isProduction;
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  });
}

function resolveAdminByUid(uid: string): AuthUser | null {
  const userRow = db
    .prepare('SELECT uid, fullName, email, photoURL, accountStatus, bio FROM users WHERE uid = ?')
    .get(uid) as
    | {
        uid: string;
        fullName: string;
        email: string;
        photoURL: string;
        accountStatus: string;
        bio: string;
      }
    | undefined;

  if (!userRow || userRow.accountStatus !== 'active') {
    return null;
  }

  const adminRow = db
    .prepare("SELECT role, status FROM admins WHERE uid = ? AND status = 'active'")
    .get(uid) as { role: 'admin' | 'instructor' | 'content_editor'; status: string } | undefined;

  if (!adminRow) {
    return null;
  }

  return {
    uid: userRow.uid,
    email: userRow.email,
    name: userRow.fullName || userRow.email.split('@')[0],
    picture: userRow.photoURL || '',
    role: adminRow.role,
    isAdmin: true,
    accountStatus: 'active',
    bio: userRow.bio || '',
  };
}

export async function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const { token, viaCookie } = extractRequestToken(req);
  if (!token) return next();
  if (viaCookie && !passesCsrfCheck(req)) return next();

  const payload = verifySessionToken(token);
  if (!payload) return next();

  const adminUser = resolveAdminByUid(payload.uid);
  if (adminUser) {
    req.authUser = adminUser;
  }
  return next();
}

export async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const { token, viaCookie } = extractRequestToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Administrator authentication required.' });
  }
  if (viaCookie && !passesCsrfCheck(req)) {
    return res.status(403).json({ error: 'Request failed origin/CSRF validation.' });
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired administrator session.' });
  }

  const adminUser = resolveAdminByUid(payload.uid);
  if (!adminUser) {
    return res.status(403).json({ error: 'Active administrator privileges required.' });
  }

  req.authUser = adminUser;
  return next();
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(options: { windowMs: number; max: number; keyPrefix: string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (bucket.count >= options.max) {
      return res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
    }

    bucket.count += 1;
    return next();
  };
}
