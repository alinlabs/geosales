import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveSharedCookieDomain } from '@/lib/keamanan/admin-host';
import {
  canPerformAdminAction,
  isValidAdminRole,
  MIN_ADMIN_PASSWORD_LENGTH,
  type AdminPermissionAction,
  type AdminUserPublic,
} from '@/lib/keamanan/admin-permissions';
import {
  deriveDefaultUsername,
  normalizeLoginIdentifier,
  normalizeUsername,
  validateUsername,
} from '@/lib/keamanan/username-helpers';
import { normalizeAccountGasUrl } from '@/lib/utilitas/google-workspace';
import { recordAuditLog } from '@/services/audit-log';
import { SlidingWindowRateLimiter } from '@/services/rate-limit';
import { isDevSandboxEnvEnabled } from '@/lib/dev-sandbox/sandbox-config';
import type { PeranAdmin } from '@/types/domain';

export const ADMIN_SESSION_COOKIE_NAME = 'gmg_admin_session';
export const ADMIN_SESSION_TOKEN_HEADER = 'x-gmg-admin-token';
export {
  canPerformAdminAction,
  isValidAdminRole,
  MIN_ADMIN_PASSWORD_LENGTH,
  type AdminPermissionAction,
  type AdminUserPublic,
};
export const ADMIN_SESSION_EXPIRES = false;
export const ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // 400 hari (batas maksimum browser), selalu diperpanjang otomatis
export const ADMIN_SESSION_TTL_SECONDS = ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS;
const SESSION_TTL_SECONDS = ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS;
const NEVER_EXPIRES_MS = Number.MAX_SAFE_INTEGER;

export const DEFAULT_MITRA_ID = 'mitra-gmg';

export interface AdminUserRecord {
  id: string;
  mitraId?: string;
  namaMitra?: string;
  kodeMitra?: string;
  folderIdManagement?: string;
  folderIdSales?: string;
  email: string;
  username?: string;
  nama: string;
  passwordHash: string;
  role: PeranAdmin;
  aktif: boolean;
  gasUrl?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

interface AdminSessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAtMs: number;
  revokedAtIso: string | null;
  createdAtIso: string;
}

export interface VerifiedAdminSession {
  sessionId: string;
  user: AdminUserPublic;
  /** Server-side only Cloudflare Worker D1 session token. Never serialize to clients. */
  workerToken?: string;
}

const globalAuthStore = globalThis as unknown as {
  __gmgEphemeralSessionSecret?: Buffer;
  __gmgAdminUsers?: AdminUserRecord[];
  __gmgAdminSessions?: AdminSessionRecord[];
  __gmgRevokedSessionIds?: Set<string>;
  __gmgLoginLimiter?: SlidingWindowRateLimiter;
};

const DEFAULT_SUPER_ADMIN_HASH =
  'pbkdf2_sha256$100000$bd0b3e358ee774f67ce570c48e265a3e$b64c1db99c3eb464f4df6888a4354126923f74f578d8146b18770cea8088ec32';

const DEFAULT_SALES_HASH =
  'pbkdf2_sha256$100000$b7599535879d5adca3a1946a3f22989f$7bdf0361540eb01dc43c069496556406fd73301cefc8fe217b5b633f298de6ed';

function createInitialAdminUsers(): AdminUserRecord[] {
  return [
    {
      id: 'usr-gmg-direktur',
      mitraId: DEFAULT_MITRA_ID,
      namaMitra: 'PT Galaksi Mitra Gemilang (GMG)',
      kodeMitra: 'GMG',
      email: 'pt.gmg.id@gmail.com',
      username: 'gmg@admin',
      nama: 'Harry Manaek Gultom',
      passwordHash: DEFAULT_SUPER_ADMIN_HASH,
      role: 'super_admin',
      aktif: true,
      createdAtIso: '2026-12-01T08:00:00.000Z',
      updatedAtIso: '2026-12-24T07:26:00.000Z',
    },
    {
      id: 'usr-gmg-sales',
      mitraId: DEFAULT_MITRA_ID,
      namaMitra: 'PT Galaksi Mitra Gemilang (GMG)',
      kodeMitra: 'GMG',
      email: 'sales.gmg.id@gmail.com',
      username: 'gmg@sales',
      nama: 'Tim Sales & Kemitraan B2B',
      passwordHash: DEFAULT_SALES_HASH,
      role: 'sales',
      aktif: true,
      createdAtIso: '2026-12-03T08:00:00.000Z',
      updatedAtIso: '2026-12-24T07:26:00.000Z',
    },
  ];
}

const userStore: AdminUserRecord[] =
  (globalAuthStore.__gmgAdminUsers ??= createInitialAdminUsers());
const sessionStore: AdminSessionRecord[] =
  (globalAuthStore.__gmgAdminSessions ??= []);
const revokedSessionIds: Set<string> =
  (globalAuthStore.__gmgRevokedSessionIds ??= new Set<string>());
const loginRateLimiter: SlidingWindowRateLimiter =
  (globalAuthStore.__gmgLoginLimiter ??= new SlidingWindowRateLimiter(
    8,
    15 * 60 * 1000,
  ));

function getSessionSecretTmpFilePath(): string {
  return path.join(os.tmpdir(), 'gmg-admin-session-secret.hex');
}

function loadOrCreatePersistentFallbackSecret(): Buffer {
  try {
    const tmpFile = getSessionSecretTmpFilePath();
    if (fs.existsSync(tmpFile)) {
      const hex = fs.readFileSync(tmpFile, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        return Buffer.from(hex, 'hex');
      }
    }
    const generated = crypto.randomBytes(32);
    try {
      fs.writeFileSync(tmpFile, generated.toString('hex'), {
        mode: 0o600,
        flag: 'wx',
      });
      return generated;
    } catch {
      if (fs.existsSync(tmpFile)) {
        const hex = fs.readFileSync(tmpFile, 'utf8').trim();
        if (/^[0-9a-f]{64}$/i.test(hex)) {
          return Buffer.from(hex, 'hex');
        }
      }
      return generated;
    }
  } catch {
    return crypto.randomBytes(32);
  }
}

function getSessionSigningKey(): Buffer {
  const configured =
    typeof process !== 'undefined'
      ? process.env?.SESSION_SECRET?.trim()
      : undefined;
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (!globalAuthStore.__gmgEphemeralSessionSecret) {
    globalAuthStore.__gmgEphemeralSessionSecret =
      loadOrCreatePersistentFallbackSecret();
  }
  return globalAuthStore.__gmgEphemeralSessionSecret;
}

function getWorkerTokenEncryptionKey(): Buffer {
  return crypto
    .createHash('sha256')
    .update('gmg-worker-token-aes:')
    .update(getSessionSigningKey())
    .digest();
}

export function encryptWorkerToken(rawToken: string | undefined | null): string | undefined {
  const clean = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!clean) return undefined;
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(
      'aes-256-gcm',
      getWorkerTokenEncryptionKey(),
      iv,
    );
    const encrypted = Buffer.concat([
      cipher.update(clean, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
  } catch {
    return undefined;
  }
}

export function decryptWorkerToken(encoded: string | undefined | null): string | undefined {
  if (!encoded || typeof encoded !== 'string') return undefined;
  const parts = encoded.split('.');
  if (parts.length !== 3) return undefined;
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) return undefined;
  try {
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(dataB64, 'base64url');
    if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
      return undefined;
    }
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getWorkerTokenEncryptionKey(),
      iv,
    );
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
    return decrypted.trim() || undefined;
  } catch {
    return undefined;
  }
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordScrypt(
  password: string,
  storedHash: string,
): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexDigest, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyPasswordPbkdf2(
  password: string,
  storedHash: string,
): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const hexDigest = parts[3];
  if (
    !Number.isInteger(iterations) ||
    iterations < 10000 ||
    !saltHex ||
    !hexDigest ||
    !/^[0-9a-f]+$/i.test(saltHex) ||
    !/^[0-9a-f]+$/i.test(hexDigest)
  ) {
    return false;
  }

  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hexDigest, 'hex');
    const derived = crypto.pbkdf2Sync(
      password,
      salt,
      iterations,
      expected.length,
      'sha256',
    );
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyPasswordHash(
  password: string,
  storedHash: string,
): boolean {
  if (storedHash.startsWith('pbkdf2_sha256$')) {
    return verifyPasswordPbkdf2(password, storedHash);
  }
  return verifyPasswordScrypt(password, storedHash);
}

export function toPublicUser(user: AdminUserRecord): AdminUserPublic {
  return {
    id: user.id,
    mitraId: user.mitraId || DEFAULT_MITRA_ID,
    ...(user.namaMitra ? { namaMitra: user.namaMitra } : {}),
    ...(user.kodeMitra ? { kodeMitra: user.kodeMitra } : {}),
    ...(user.folderIdManagement ? { folderIdManagement: user.folderIdManagement } : {}),
    ...(user.folderIdSales ? { folderIdSales: user.folderIdSales } : {}),
    email: user.email,
    username: user.username || deriveDefaultUsername(user.email, user.role),
    nama: user.nama,
    role: user.role,
    aktif: user.aktif,
    ...(user.gasUrl ? { gasUrl: user.gasUrl } : {}),
    createdAtIso: user.createdAtIso,
  };
}

export function findAdminEmailByUsername(rawIdentifier: string): string | null {
  const cleanId = normalizeLoginIdentifier(rawIdentifier);
  if (!cleanId) return null;
  const matched = userStore.find((u) => {
    if (u.email === cleanId) return true;
    const storedUsername = normalizeUsername(
      u.username || deriveDefaultUsername(u.email, u.role),
    );
    return storedUsername === cleanId;
  });
  if (matched) return matched.email;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId)) return cleanId;
  return null;
}

export function needsBootstrapAdmin(): boolean {
  return !userStore.some((item) => item.role === 'super_admin' && item.aktif);
}

export function assertAdminPermission(
  session: VerifiedAdminSession | null,
  action: AdminPermissionAction,
): { ok: true; session: VerifiedAdminSession } | { ok: false; status: 401 | 403; message: string } {
  if (!session) {
    return {
      ok: false,
      status: 401,
      message: 'Autentikasi diperlukan untuk mengakses fitur admin.',
    };
  }

  if (!canPerformAdminAction(session.user, action)) {
    return {
      ok: false,
      status: 403,
      message:
        'Akses ditolak: peran akun Anda tidak memiliki izin untuk tindakan ini.',
    };
  }

  return { ok: true, session };
}

interface SignedSessionClaims {
  sid: string;
  uid: string;
  email: string;
  username?: string;
  nama: string;
  role: PeranAdmin;
  createdAtIso: string;
  exp?: number;
  wtEnc?: string;
}

function signSessionClaims(claims: SignedSessionClaims): string {
  const encodedPayload = Buffer.from(JSON.stringify(claims), 'utf8').toString(
    'base64url',
  );
  const body = `v2.${encodedPayload}`;
  const sigHex = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(body)
    .digest('hex');
  return `${body}.${sigHex}`;
}

function verifySignedSessionClaims(
  tokenValue: string,
):
  | { kind: 'v2'; claims: SignedSessionClaims }
  | { kind: 'legacy'; rawToken: string }
  | null {
  if (tokenValue.startsWith('v2.')) {
    const lastDot = tokenValue.lastIndexOf('.');
    if (lastDot <= 3) return null;
    const body = tokenValue.slice(0, lastDot);
    const sigHex = tokenValue.slice(lastDot + 1);
    if (!/^[0-9a-f]{64}$/i.test(sigHex)) return null;

    const expectedHex = crypto
      .createHmac('sha256', getSessionSigningKey())
      .update(body)
      .digest('hex');

    try {
      const a = Buffer.from(sigHex, 'hex');
      const b = Buffer.from(expectedHex, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
      }
      const encodedPayload = body.slice(3);
      const parsed = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8'),
      ) as Partial<SignedSessionClaims>;
      if (
        !parsed ||
        typeof parsed.sid !== 'string' ||
        typeof parsed.uid !== 'string' ||
        typeof parsed.email !== 'string' ||
        typeof parsed.nama !== 'string' ||
        !isValidAdminRole(parsed.role) ||
        (parsed.exp !== undefined &&
          parsed.exp !== null &&
          typeof parsed.exp !== 'number')
      ) {
        return null;
      }
      return {
        kind: 'v2',
        claims: {
          sid: parsed.sid,
          uid: parsed.uid,
          email: parsed.email,
          ...(typeof parsed.username === 'string' && parsed.username
            ? { username: parsed.username }
            : {}),
          nama: parsed.nama,
          role: parsed.role,
          createdAtIso:
            typeof parsed.createdAtIso === 'string'
              ? parsed.createdAtIso
              : new Date().toISOString(),
          exp: typeof parsed.exp === 'number' ? parsed.exp : 0,
          ...(typeof parsed.wtEnc === 'string' && parsed.wtEnc
            ? { wtEnc: parsed.wtEnc }
            : {}),
        },
      };
    } catch {
      return null;
    }
  }

  const dotIdx = tokenValue.indexOf('.');
  if (dotIdx <= 0) return null;
  const rawToken = tokenValue.slice(0, dotIdx);
  const sigHex = tokenValue.slice(dotIdx + 1);
  if (!/^[0-9a-f]{64}$/i.test(rawToken) || !/^[0-9a-f]{64}$/i.test(sigHex)) {
    return null;
  }

  const expectedHex = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(rawToken)
    .digest('hex');

  try {
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    return { kind: 'legacy', rawToken };
  } catch {
    return null;
  }
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function extractAllCookieValues(
  cookieHeader: string | null,
  targetName: string,
): string[] {
  const values: string[] = [];
  if (!cookieHeader) return values;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (key !== targetName) continue;
    const rawVal = part.slice(eq + 1).trim();
    if (!rawVal) continue;
    try {
      values.push(decodeURIComponent(rawVal));
    } catch {
      values.push(rawVal);
    }
  }
  return values;
}

export function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  if (proto) {
    return proto.toLowerCase() === 'https';
  }
  const forwarded = request.headers.get('forwarded');
  if (forwarded && /proto=https\b/i.test(forwarded)) {
    return true;
  }
  if (request.headers.get('x-forwarded-ssl')?.trim().toLowerCase() === 'on') {
    return true;
  }
  const host = (
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host')?.trim() ||
    ''
  ).toLowerCase();
  if (host.endsWith('.run.app')) {
    return true;
  }
  const hostnameOnly =
    host.replace(/^\[([^\]]+)\](?::\d+)?$/, '$1').split(':')[0] ?? '';
  const isLoopback =
    hostnameOnly === 'localhost' ||
    hostnameOnly === '127.0.0.1' ||
    hostnameOnly === '::1';
  if (isLoopback) {
    try {
      return new URL(request.url).protocol === 'https:';
    } catch {
      return false;
    }
  }
  const origin = request.headers.get('origin')?.trim();
  if (origin && origin.toLowerCase().startsWith('https://')) {
    return true;
  }
  const referer = request.headers.get('referer')?.trim();
  if (referer && referer.toLowerCase().startsWith('https://')) {
    return true;
  }
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function isCrossSiteIframeRequest(request: Request): boolean {
  const secFetchDest = request.headers.get('sec-fetch-dest')?.trim().toLowerCase();
  if (secFetchDest === 'iframe' || secFetchDest === 'embed' || secFetchDest === 'object') {
    return true;
  }
  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return true;
  }
  const host = (
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host')?.trim() ||
    ''
  ).toLowerCase();
  if (host.endsWith('.run.app')) {
    return true;
  }
  return false;
}

function getRequestHostname(request: Request): string {
  const fwd = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (fwd) return fwd;
  const hostHdr = request.headers.get('host')?.trim();
  if (hostHdr) return hostHdr;
  try {
    return new URL(request.url).hostname;
  } catch {
    return '';
  }
}

export function buildSessionSetCookieHeader(
  signedValue: string,
  request: Request,
  maxAgeSeconds = SESSION_TTL_SECONDS,
): string {
  const https = isHttpsRequest(request);
  const crossSite = isCrossSiteIframeRequest(request);
  const sharedDomain = resolveSharedCookieDomain(getRequestHostname(request));
  const domainAttr = sharedDomain ? `; Domain=${sharedDomain}` : '';
  const base = `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(signedValue)}; Path=/${domainAttr}; HttpOnly; Max-Age=${maxAgeSeconds}`;
  if (!https) {
    return `${base}; SameSite=Lax`;
  }
  return crossSite
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; Secure; SameSite=Lax`;
}

export function buildClearSessionCookieHeader(request: Request): string {
  const https = isHttpsRequest(request);
  const crossSite = isCrossSiteIframeRequest(request);
  const sharedDomain = resolveSharedCookieDomain(getRequestHostname(request));
  const domainAttr = sharedDomain ? `; Domain=${sharedDomain}` : '';
  const base = `${ADMIN_SESSION_COOKIE_NAME}=; Path=/${domainAttr}; HttpOnly; Max-Age=0`;
  if (!https) {
    return `${base}; SameSite=Lax`;
  }
  return crossSite
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; Secure; SameSite=Lax`;
}

export function createSessionForUser(
  user: AdminUserRecord,
  request: Request,
  options?: { workerToken?: string | null },
): {
  signedCookieHeader: string;
  clientToken: string;
  session: VerifiedAdminSession;
} {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();
  const expiresAtMs = NEVER_EXPIRES_MS;
  const sessionId = `ses_${crypto.randomUUID()}`;
  const cleanWorkerToken =
    typeof options?.workerToken === 'string' && options.workerToken.trim()
      ? options.workerToken.trim()
      : undefined;
  const wtEnc = cleanWorkerToken
    ? encryptWorkerToken(cleanWorkerToken)
    : undefined;

  sessionStore.push({
    id: sessionId,
    userId: user.id,
    tokenHash,
    expiresAtMs,
    revokedAtIso: null,
    createdAtIso: new Date(now).toISOString(),
  });

  const signedVal = signSessionClaims({
    sid: sessionId,
    uid: user.id,
    email: user.email,
    username: user.username || deriveDefaultUsername(user.email, user.role),
    nama: user.nama,
    role: user.role,
    createdAtIso: user.createdAtIso,
    exp: 0,
    ...(wtEnc ? { wtEnc } : {}),
  });

  return {
    signedCookieHeader: buildSessionSetCookieHeader(signedVal, request),
    clientToken: signedVal,
    session: {
      sessionId,
      user: toPublicUser(user),
      ...(cleanWorkerToken ? { workerToken: cleanWorkerToken } : {}),
    },
  };
}

export function buildRefreshedSessionCredentials(
  session: VerifiedAdminSession,
  request: Request,
): { signedCookieHeader: string; clientToken: string } {
  const wtEnc = session.workerToken
    ? encryptWorkerToken(session.workerToken)
    : undefined;

  const signedVal = signSessionClaims({
    sid: session.sessionId,
    uid: session.user.id,
    email: session.user.email,
    ...(session.user.username ? { username: session.user.username } : {}),
    nama: session.user.nama,
    role: session.user.role,
    createdAtIso: session.user.createdAtIso,
    exp: 0,
    ...(wtEnc ? { wtEnc } : {}),
  });

  return {
    signedCookieHeader: buildSessionSetCookieHeader(signedVal, request),
    clientToken: signedVal,
  };
}

function extractCandidateSessionTokens(request: Request): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (val: string | undefined) => {
    if (!val || seen.has(val)) return;
    seen.add(val);
    candidates.push(val);
  };

  const cookieValues = extractAllCookieValues(
    request.headers.get('cookie'),
    ADMIN_SESSION_COOKIE_NAME,
  );
  // Periksa seluruh cookie sesi duplikat (host-only lama vs domain bersama .geosales.my.id)
  for (const val of cookieValues) {
    pushUnique(val);
  }

  const headerToken = request.headers.get(ADMIN_SESSION_TOKEN_HEADER)?.trim();
  pushUnique(headerToken);

  const authHeader = request.headers.get('authorization')?.trim();
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (bearer) candidates.push(bearer);
  }

  return candidates;
}

export type SessionDiagnosisReason =
  | 'ok'
  | 'missing_credentials'
  | 'invalid_signature'
  | 'revoked_session'
  | 'inactive_user'
  | 'session_not_found';

export interface AdminSessionDiagnosis {
  session: VerifiedAdminSession | null;
  reason: SessionDiagnosisReason;
  candidateCount: number;
  hasWorkerToken: boolean;
  envSessionSecretConfigured: boolean;
}

export function diagnoseAdminSessionFromRequest(
  request: Request,
): AdminSessionDiagnosis {
  const envSessionSecretConfigured = Boolean(
    typeof process !== 'undefined' &&
      process.env?.SESSION_SECRET?.trim() &&
      process.env.SESSION_SECRET.trim().length >= 16,
  );
  const candidates = extractCandidateSessionTokens(request);
  if (candidates.length === 0) {
    return {
      session: null,
      reason: 'missing_credentials',
      candidateCount: 0,
      hasWorkerToken: false,
      envSessionSecretConfigured,
    };
  }

  let lastReason: SessionDiagnosisReason = 'invalid_signature';

  for (const tokenCandidate of candidates) {
    const verified = verifySignedSessionClaims(tokenCandidate);
    if (!verified) {
      lastReason = 'invalid_signature';
      continue;
    }

    if (verified.kind === 'v2') {
      const { claims } = verified;
      if (revokedSessionIds.has(claims.sid)) {
        lastReason = 'revoked_session';
        continue;
      }

      const existingSession = sessionStore.find((s) => s.id === claims.sid);
      if (existingSession && existingSession.revokedAtIso !== null) {
        lastReason = 'revoked_session';
        continue;
      }

      const workerToken = decryptWorkerToken(claims.wtEnc);
      const userInStore = userStore.find(
        (u) => u.id === claims.uid || u.email === claims.email,
      );
      if (userInStore) {
        if (!userInStore.aktif || !isValidAdminRole(userInStore.role)) {
          lastReason = 'inactive_user';
          continue;
        }
        return {
          session: {
            sessionId: claims.sid,
            user: toPublicUser(userInStore),
            ...(workerToken ? { workerToken } : {}),
          },
          reason: 'ok',
          candidateCount: candidates.length,
          hasWorkerToken: Boolean(workerToken),
          envSessionSecretConfigured,
        };
      }

      return {
        session: {
          sessionId: claims.sid,
          user: {
            id: claims.uid,
            email: claims.email,
            ...(claims.username ? { username: claims.username } : {}),
            nama: claims.nama,
            role: claims.role,
            aktif: true,
            createdAtIso: claims.createdAtIso,
          },
          ...(workerToken ? { workerToken } : {}),
        },
        reason: 'ok',
        candidateCount: candidates.length,
        hasWorkerToken: Boolean(workerToken),
        envSessionSecretConfigured,
      };
    }

    const tokenHash = hashSessionToken(verified.rawToken);
    const session = sessionStore.find((item) => item.tokenHash === tokenHash);
    if (!session) {
      lastReason = 'session_not_found';
      continue;
    }
    if (session.revokedAtIso !== null || revokedSessionIds.has(session.id)) {
      lastReason = 'revoked_session';
      continue;
    }

    const user = userStore.find((u) => u.id === session.userId);
    if (!user || !user.aktif || !isValidAdminRole(user.role)) {
      lastReason = 'inactive_user';
      continue;
    }

    return {
      session: {
        sessionId: session.id,
        user: toPublicUser(user),
      },
      reason: 'ok',
      candidateCount: candidates.length,
      hasWorkerToken: false,
      envSessionSecretConfigured,
    };
  }

  return {
    session: null,
    reason: lastReason,
    candidateCount: candidates.length,
    hasWorkerToken: false,
    envSessionSecretConfigured,
  };
}

export function verifyAdminSessionFromRequest(
  request: Request,
): VerifiedAdminSession | null {
  return diagnoseAdminSessionFromRequest(request).session;
}

export function revokeAdminSessionWithDetails(request: Request): {
  clearCookieHeader: string;
  session: VerifiedAdminSession | null;
} {
  const verified = verifyAdminSessionFromRequest(request);
  if (verified) {
    revokedSessionIds.add(verified.sessionId);
    const session = sessionStore.find((s) => s.id === verified.sessionId);
    if (session) {
      session.revokedAtIso = new Date().toISOString();
    }
    recordAuditLog({
      actorUserId: verified.user.id,
      actorEmail: verified.user.email,
      actorRole: verified.user.role,
      action: 'LOGOUT',
      resourceType: 'sesi_admin',
      resourceId: verified.sessionId,
    });
  }
  return {
    clearCookieHeader: buildClearSessionCookieHeader(request),
    session: verified,
  };
}

export function revokeAdminSession(request: Request): string {
  return revokeAdminSessionWithDetails(request).clearCookieHeader;
}

export function upsertAdminUserFromWorker(params: {
  id: string;
  mitraId?: string;
  namaMitra?: string;
  kodeMitra?: string;
  folderIdManagement?: string;
  folderIdSales?: string;
  email: string;
  username?: string;
  nama: string;
  role: PeranAdmin;
  aktif: boolean;
  gasUrl?: string;
  passwordForLocalCache?: string;
}): AdminUserRecord {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanNama = params.nama.trim() || cleanEmail;
  const cleanMitraId = (params.mitraId || '').trim() || DEFAULT_MITRA_ID;
  const explicitUsername = params.username ? normalizeUsername(params.username) : '';
  const gasCheck =
    params.gasUrl !== undefined ? normalizeAccountGasUrl(params.gasUrl) : null;
  const nowIso = new Date().toISOString();
  const existing = userStore.find((u) => u.email === cleanEmail);
  if (existing) {
    existing.nama = cleanNama;
    existing.role = params.role;
    existing.aktif = params.aktif;
    existing.mitraId = cleanMitraId;
    if (params.namaMitra !== undefined) {
      if (params.namaMitra.trim()) existing.namaMitra = params.namaMitra.trim();
      else delete existing.namaMitra;
    }
    if (params.kodeMitra !== undefined) {
      if (params.kodeMitra.trim()) existing.kodeMitra = params.kodeMitra.trim();
      else delete existing.kodeMitra;
    }
    if (params.folderIdManagement !== undefined) {
      if (params.folderIdManagement.trim()) existing.folderIdManagement = params.folderIdManagement.trim();
      else delete existing.folderIdManagement;
    }
    if (params.folderIdSales !== undefined) {
      if (params.folderIdSales.trim()) existing.folderIdSales = params.folderIdSales.trim();
      else delete existing.folderIdSales;
    }
    if (explicitUsername) {
      existing.username = explicitUsername;
    } else if (!existing.username) {
      existing.username = deriveDefaultUsername(cleanEmail, params.role);
    }
    if (gasCheck && gasCheck.ok) {
      if (gasCheck.gasUrl) {
        existing.gasUrl = gasCheck.gasUrl;
      } else {
        delete existing.gasUrl;
      }
    }
    if (params.passwordForLocalCache && params.passwordForLocalCache.length >= 1) {
      existing.passwordHash = hashPasswordScrypt(params.passwordForLocalCache);
    }
    existing.updatedAtIso = nowIso;
    return existing;
  }
  const hasIdCollision = Boolean(params.id) && userStore.some((u) => u.id === params.id);
  const resolvedId = params.id
    ? hasIdCollision
      ? `${params.id}__${cleanEmail.replace(/[^a-z0-9]/gi, '_')}`
      : params.id
    : `usr_${crypto.randomUUID()}`;
  const created: AdminUserRecord = {
    id: resolvedId,
    mitraId: cleanMitraId,
    ...(params.namaMitra?.trim() ? { namaMitra: params.namaMitra.trim() } : {}),
    ...(params.kodeMitra?.trim() ? { kodeMitra: params.kodeMitra.trim() } : {}),
    ...(params.folderIdManagement?.trim() ? { folderIdManagement: params.folderIdManagement.trim() } : {}),
    ...(params.folderIdSales?.trim() ? { folderIdSales: params.folderIdSales.trim() } : {}),
    email: cleanEmail,
    username: explicitUsername || deriveDefaultUsername(cleanEmail, params.role),
    nama: cleanNama,
    passwordHash: params.passwordForLocalCache
      ? hashPasswordScrypt(params.passwordForLocalCache)
      : hashPasswordScrypt(crypto.randomBytes(32).toString('hex')),
    role: params.role,
    aktif: params.aktif,
    ...(gasCheck && gasCheck.ok && gasCheck.gasUrl
      ? { gasUrl: gasCheck.gasUrl }
      : {}),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  userStore.push(created);
  return created;
}

export async function bootstrapFirstSuperAdmin(params: {
  nama: string;
  email: string;
  username?: string;
  password: string;
  bootstrapToken?: string;
}): Promise<
  | { ok: true; user: AdminUserRecord }
  | { ok: false; status: 400 | 403 | 409; message: string }
> {
  if (!needsBootstrapAdmin()) {
    return {
      ok: false,
      status: 409,
      message:
        'Akun Super Admin pertama sudah diaktivasi. Gunakan formulir login reguler.',
    };
  }

  const requiredToken =
    typeof process !== 'undefined'
      ? process.env?.ADMIN_BOOTSTRAP_TOKEN?.trim()
      : undefined;
  if (requiredToken) {
    const provided = params.bootstrapToken?.trim() ?? '';
    const a = Buffer.from(provided);
    const b = Buffer.from(requiredToken);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return {
        ok: false,
        status: 403,
        message: 'Token aktivasi awal tidak valid.',
      };
    }
  }

  const cleanNama = params.nama.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  if (cleanNama.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      status: 400,
      message: 'Nama lengkap dan format email resmi wajib valid.',
    };
  }

  if (params.password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      status: 400,
      message: `Kata sandi minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
    };
  }

  let resolvedUsername = deriveDefaultUsername(cleanEmail, 'super_admin');
  if (params.username && params.username.trim()) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    resolvedUsername = uCheck.username;
  }

  const nowIso = new Date().toISOString();
  const created: AdminUserRecord = {
    id: `usr_${crypto.randomUUID()}`,
    email: cleanEmail,
    username: resolvedUsername,
    nama: cleanNama,
    passwordHash: hashPasswordScrypt(params.password),
    role: 'super_admin',
    aktif: true,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  userStore.push(created);

  recordAuditLog({
    actorUserId: created.id,
    actorEmail: created.email,
    actorRole: 'super_admin',
    action: 'BOOTSTRAP_SUPER_ADMIN',
    resourceType: 'pengguna_admin',
    resourceId: created.id,
  });

  return { ok: true, user: created };
}

export function authenticateAdminCredentials(params: {
  email: string;
  identifier?: string;
  password: string;
  clientKey: string;
  preferredAuthMode?: 'sales' | 'admin' | 'developer' | 'all';
}):
  | { ok: true; user: AdminUserRecord }
  | { ok: false; status: 401 | 429; message: string; retryAfterSeconds?: number } {
  const rate = loginRateLimiter.consume(params.clientKey);
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      retryAfterSeconds: rate.retryAfterSeconds,
      message: `Terlalu banyak percobaan masuk. Coba kembali dalam ${rate.retryAfterSeconds} detik.`,
    };
  }

  const cleanIdentifier = normalizeLoginIdentifier(
    params.identifier ?? params.email,
  );
  const matchesIdentifier = (u: AdminUserRecord) => {
    if (u.email === cleanIdentifier) return true;
    const storedUsername = normalizeUsername(
      u.username || deriveDefaultUsername(u.email, u.role),
    );
    return Boolean(cleanIdentifier) && storedUsername === cleanIdentifier;
  };
  const mode = params.preferredAuthMode ?? 'all';
  const matched =
    mode === 'sales'
      ? userStore.find((u) => u.role === 'sales' && matchesIdentifier(u)) ??
        userStore.find(matchesIdentifier)
      : mode === 'developer'
        ? userStore.find((u) => u.role === 'developer' && matchesIdentifier(u)) ??
          userStore.find(matchesIdentifier)
        : mode === 'admin'
          ? userStore.find(
              (u) => u.role !== 'sales' && u.role !== 'developer' && matchesIdentifier(u),
            ) ?? userStore.find(matchesIdentifier)
          : userStore.find(matchesIdentifier);

  const genericInvalid =
    'Username/email atau kata sandi tidak valid, atau akun belum aktif.';

  if (!matched || !matched.aktif || !isValidAdminRole(matched.role)) {
    recordAuditLog({
      actorEmail: cleanIdentifier || null,
      action: 'LOGIN_GAGAL',
      resourceType: 'sesi_admin',
      detail: { reason: 'kredensial_tidak_cocok' },
    });
    return { ok: false, status: 401, message: genericInvalid };
  }

  if (!verifyPasswordHash(params.password, matched.passwordHash)) {
    recordAuditLog({
      actorUserId: matched.id,
      actorEmail: matched.email,
      actorRole: matched.role,
      action: 'LOGIN_GAGAL',
      resourceType: 'sesi_admin',
      detail: { reason: 'sandi_tidak_cocok' },
    });
    return { ok: false, status: 401, message: genericInvalid };
  }

  recordAuditLog({
    actorUserId: matched.id,
    actorEmail: matched.email,
    actorRole: matched.role,
    action: 'LOGIN_BERHASIL',
    resourceType: 'sesi_admin',
  });

  return { ok: true, user: matched };
}

const TEMP_DEV_PREVIEW_USERS: readonly AdminUserRecord[] = [
  {
    id: 'usr-temp-dev-sales',
    mitraId: DEFAULT_MITRA_ID,
    namaMitra: 'PT Galaksi Mitra Gemilang (GMG)',
    kodeMitra: 'GMG',
    email: 'sales@geosales.my.id',
    username: 'sales@geosales.my.id',
    nama: 'Sales Preview (Dev)',
    passwordHash:
      'pbkdf2_sha256$100000$d5648d70b2dcf5e6d08efb4e9c8426ab$f9217861b0b0de8076166495ba71696c33fc0392ef000b550378497084f3476e',
    role: 'sales',
    aktif: true,
    createdAtIso: '2026-12-24T00:00:00.000Z',
    updatedAtIso: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'usr-temp-dev-developer',
    mitraId: DEFAULT_MITRA_ID,
    namaMitra: 'PT Galaksi Mitra Gemilang (GMG)',
    kodeMitra: 'GMG',
    email: 'dev@geosales.my.id',
    username: 'dev@geosales.my.id',
    nama: 'Developer Preview (Dev)',
    passwordHash:
      'pbkdf2_sha256$100000$d683cabc8b7af15af990a66fd806302b$4ebb38e022424a0ed63f546ce2eb9b001167d266ae043b5067db45c9ff113c86',
    role: 'developer',
    aktif: true,
    createdAtIso: '2026-12-24T00:00:00.000Z',
    updatedAtIso: '2026-12-24T00:00:00.000Z',
  },
  {
    id: 'usr-temp-dev-admin',
    mitraId: DEFAULT_MITRA_ID,
    namaMitra: 'PT Galaksi Mitra Gemilang (GMG)',
    kodeMitra: 'GMG',
    email: 'admin@geosales.my.id',
    username: 'admin@geosales.my.id',
    nama: 'Admin Preview (Dev)',
    passwordHash:
      'pbkdf2_sha256$100000$11a2921f9c970ddb0209b3bbd8d4d360$277a874e06ac9ebe7689dcd19c96bd8b298da375d926657288ba383bb678103f',
    role: 'super_admin',
    aktif: true,
    createdAtIso: '2026-12-24T00:00:00.000Z',
    updatedAtIso: '2026-12-24T00:00:00.000Z',
  },
];

export const isTempDevLoginEnabled = isDevSandboxEnvEnabled;

export function tryAuthenticateTempDevAccount(params: {
  identifier: string;
  password: string;
  clientKey: string;
}):
  | null
  | { ok: true; user: AdminUserRecord }
  | { ok: false; status: 401 | 429; message: string; retryAfterSeconds?: number } {
  if (!isTempDevLoginEnabled()) {
    return null;
  }
  const cleanIdentifier = normalizeLoginIdentifier(params.identifier);
  const candidate = TEMP_DEV_PREVIEW_USERS.find(
    (u) => u.email === cleanIdentifier || u.username === cleanIdentifier,
  );
  if (!candidate) {
    return null;
  }

  const rate = loginRateLimiter.consume(params.clientKey);
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      retryAfterSeconds: rate.retryAfterSeconds,
      message: `Terlalu banyak percobaan masuk. Coba kembali dalam ${rate.retryAfterSeconds} detik.`,
    };
  }

  if (!verifyPasswordHash(params.password, candidate.passwordHash)) {
    return {
      ok: false,
      status: 401,
      message: 'Username/email atau kata sandi tidak valid.',
    };
  }

  loginRateLimiter.reset(params.clientKey);
  let stored = userStore.find((u) => u.id === candidate.id || u.email === candidate.email);
  if (!stored) {
    stored = { ...candidate };
    userStore.push(stored);
  }
  recordAuditLog({
    actorUserId: stored.id,
    actorEmail: stored.email,
    actorRole: stored.role,
    action: 'LOGIN_BERHASIL',
    resourceType: 'sesi_admin',
    detail: { tempDev: true },
  });
  return { ok: true, user: stored };
}

export function checkAndRecordWorkerLoginAttempt(
  clientKey: string,
  succeeded?: boolean,
): { allowed: true } | { allowed: false; retryAfterSeconds: number; message: string } {
  const cleanKey = clientKey.trim() || 'unknown';
  if (succeeded) {
    loginRateLimiter.reset(cleanKey);
    return { allowed: true };
  }
  const rate = loginRateLimiter.consume(cleanKey);
  if (!rate.allowed) {
    return {
      allowed: false,
      retryAfterSeconds: rate.retryAfterSeconds,
      message: `Terlalu banyak percobaan masuk. Coba kembali dalam ${rate.retryAfterSeconds} detik.`,
    };
  }
  return { allowed: true };
}

export function isLoginRateLimited(clientKey: string): {
  limited: boolean;
  retryAfterSeconds: number;
  message?: string;
} {
  const rate = loginRateLimiter.consume(clientKey);
  if (!rate.allowed) {
    return {
      limited: true,
      retryAfterSeconds: rate.retryAfterSeconds,
      message: `Terlalu banyak percobaan masuk. Coba kembali dalam ${rate.retryAfterSeconds} detik.`,
    };
  }
  return { limited: false, retryAfterSeconds: 0 };
}

export function listAdminUsersForSuperAdmin(): AdminUserPublic[] {
  return userStore.map(toPublicUser);
}

export function createAdminUserBySuperAdmin(params: {
  actor: AdminUserPublic;
  mitraId?: string;
  nama: string;
  email: string;
  username?: string;
  password: string;
  role: PeranAdmin;
  gasUrl?: string;
}):
  | { ok: true; user: AdminUserPublic }
  | { ok: false; status: 400 | 403 | 409; message: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak membuat akun admin baru.',
    };
  }

  const cleanEmail = params.email.trim().toLowerCase();
  const cleanNama = params.nama.trim();
  if (cleanNama.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      status: 400,
      message: 'Nama dan email pengguna harus valid.',
    };
  }

  if (!isValidAdminRole(params.role)) {
    return { ok: false, status: 400, message: 'Peran admin tidak dikenali.' };
  }

  if (params.password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      status: 400,
      message: `Kata sandi minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
    };
  }

  if (userStore.some((u) => u.email === cleanEmail)) {
    return {
      ok: false,
      status: 409,
      message: 'Email tersebut sudah terdaftar pada panel admin.',
    };
  }

  let resolvedUsername = deriveDefaultUsername(cleanEmail, params.role);
  if (params.username !== undefined && params.username.trim().length > 0) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    resolvedUsername = uCheck.username;
  }
  if (
    userStore.some(
      (u) =>
        normalizeUsername(u.username || deriveDefaultUsername(u.email, u.role)) ===
        resolvedUsername,
    )
  ) {
    return {
      ok: false,
      status: 409,
      message: `Username @${resolvedUsername} sudah digunakan oleh akun lain.`,
    };
  }

  const gasCheck = normalizeAccountGasUrl(params.gasUrl);
  if (!gasCheck.ok) {
    return { ok: false, status: 400, message: gasCheck.message };
  }

  const nowIso = new Date().toISOString();
  const created: AdminUserRecord = {
    id: `usr_${crypto.randomUUID()}`,
    mitraId: (params.mitraId || '').trim() || DEFAULT_MITRA_ID,
    email: cleanEmail,
    username: resolvedUsername,
    nama: cleanNama,
    passwordHash: hashPasswordScrypt(params.password),
    role: params.role,
    aktif: true,
    ...(gasCheck.gasUrl ? { gasUrl: gasCheck.gasUrl } : {}),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  userStore.push(created);

  recordAuditLog({
    actorUserId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'TAMBAH_PENGGUNA_ADMIN',
    resourceType: 'pengguna_admin',
    resourceId: created.id,
    detail: {
      roleBaru: created.role,
      username: created.username ?? null,
      gasUrlDikonfigurasi: Boolean(created.gasUrl),
    },
  });

  return { ok: true, user: toPublicUser(created) };
}

export function updateAdminUserRoleOrStatus(params: {
  actor: AdminUserPublic;
  targetUserId: string;
  role?: PeranAdmin;
  aktif?: boolean;
}):
  | { ok: true; user: AdminUserPublic }
  | { ok: false; status: 400 | 403 | 404; message: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak mengubah peran atau status pengguna.',
    };
  }

  const target = userStore.find((u) => u.id === params.targetUserId);
  if (!target) {
    return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
  }

  if (target.id === params.actor.id && params.aktif === false) {
    return {
      ok: false,
      status: 400,
      message: 'Anda tidak dapat menonaktifkan akun yang sedang dipakai.',
    };
  }

  const activeSuperAdmins = userStore.filter(
    (u) => u.role === 'super_admin' && u.aktif,
  );
  const targetIsActiveSuperAdmin =
    target.role === 'super_admin' && target.aktif;
  if (targetIsActiveSuperAdmin && activeSuperAdmins.length <= 1) {
    if (params.aktif === false) {
      return {
        ok: false,
        status: 400,
        message: 'Super Admin aktif terakhir tidak dapat dinonaktifkan.',
      };
    }
    if (params.role !== undefined && params.role !== 'super_admin') {
      return {
        ok: false,
        status: 400,
        message: 'Super Admin aktif terakhir tidak dapat diturunkan perannya.',
      };
    }
  }

  if (params.role !== undefined) {
    if (!isValidAdminRole(params.role)) {
      return { ok: false, status: 400, message: 'Peran target tidak valid.' };
    }
    target.role = params.role;
  }
  if (params.aktif !== undefined) {
    target.aktif = params.aktif;
    if (!params.aktif) {
      // Revoke active sessions immediately on deactivation
      for (const s of sessionStore) {
        if (s.userId === target.id && !s.revokedAtIso) {
          s.revokedAtIso = new Date().toISOString();
          revokedSessionIds.add(s.id);
        }
      }
    }
  }
  target.updatedAtIso = new Date().toISOString();

  recordAuditLog({
    actorUserId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'UBAH_PERAN_PENGGUNA',
    resourceType: 'pengguna_admin',
    resourceId: target.id,
    detail: { role: target.role, aktif: target.aktif },
  });

  return { ok: true, user: toPublicUser(target) };
}

export function updateAdminUserDetails(params: {
  actor: AdminUserPublic;
  targetUserId: string;
  mitraId?: string;
  nama?: string;
  username?: string;
  role?: PeranAdmin;
  aktif?: boolean;
  gasUrl?: string;
  newPassword?: string;
}):
  | { ok: true; user: AdminUserPublic }
  | { ok: false; status: 400 | 403 | 404 | 409; message: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak mengubah data akun pengguna.',
    };
  }

  const target = userStore.find((u) => u.id === params.targetUserId);
  if (!target) {
    return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
  }

  if (params.mitraId !== undefined && params.mitraId.trim()) {
    target.mitraId = params.mitraId.trim();
  }

  if (target.id === params.actor.id && params.aktif === false) {
    return {
      ok: false,
      status: 400,
      message: 'Anda tidak dapat menonaktifkan akun yang sedang dipakai.',
    };
  }

  const activeSuperAdmins = userStore.filter(
    (u) => u.role === 'super_admin' && u.aktif,
  );
  const targetIsActiveSuperAdmin =
    target.role === 'super_admin' && target.aktif;
  if (targetIsActiveSuperAdmin && activeSuperAdmins.length <= 1) {
    if (params.aktif === false) {
      return {
        ok: false,
        status: 400,
        message: 'Super Admin aktif terakhir tidak dapat dinonaktifkan.',
      };
    }
    if (params.role !== undefined && params.role !== 'super_admin') {
      return {
        ok: false,
        status: 400,
        message: 'Super Admin aktif terakhir tidak dapat diturunkan perannya.',
      };
    }
  }

  if (params.nama !== undefined) {
    const cleanNama = params.nama.trim();
    if (cleanNama.length < 2 || cleanNama.length > 100) {
      return {
        ok: false,
        status: 400,
        message: 'Nama lengkap wajib terdiri dari 2 hingga 100 karakter.',
      };
    }
    target.nama = cleanNama;
  }

  if (params.username !== undefined && params.username.trim().length > 0) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    const collision = userStore.some(
      (u) =>
        u.id !== target.id &&
        normalizeUsername(u.username || deriveDefaultUsername(u.email, u.role)) ===
          uCheck.username,
    );
    if (collision) {
      return {
        ok: false,
        status: 409,
        message: `Username @${uCheck.username} sudah digunakan oleh akun lain.`,
      };
    }
    target.username = uCheck.username;
  }

  if (params.role !== undefined) {
    if (!isValidAdminRole(params.role)) {
      return { ok: false, status: 400, message: 'Peran target tidak valid.' };
    }
    target.role = params.role;
  }

  if (params.aktif !== undefined) {
    target.aktif = params.aktif;
    if (!params.aktif) {
      for (const s of sessionStore) {
        if (s.userId === target.id && !s.revokedAtIso) {
          s.revokedAtIso = new Date().toISOString();
          revokedSessionIds.add(s.id);
        }
      }
    }
  }

  let gasUrlChanged = false;
  if (params.gasUrl !== undefined) {
    const gasCheck = normalizeAccountGasUrl(params.gasUrl);
    if (!gasCheck.ok) {
      return { ok: false, status: 400, message: gasCheck.message };
    }
    const prevGasUrl = target.gasUrl ?? '';
    if (gasCheck.gasUrl) {
      target.gasUrl = gasCheck.gasUrl;
    } else {
      delete target.gasUrl;
    }
    gasUrlChanged = prevGasUrl !== gasCheck.gasUrl;
  }

  let passwordChanged = false;
  if (params.newPassword && params.newPassword.length > 0) {
    if (params.newPassword.length < MIN_ADMIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        status: 400,
        message: `Kata sandi baru minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
      };
    }
    if (params.newPassword.length > 128) {
      return {
        ok: false,
        status: 400,
        message: 'Kata sandi baru maksimal 128 karakter.',
      };
    }
    target.passwordHash = hashPasswordScrypt(params.newPassword);
    passwordChanged = true;
  }

  target.updatedAtIso = new Date().toISOString();

  recordAuditLog({
    actorUserId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'UBAH_PROFIL_PENGGUNA',
    resourceType: 'pengguna_admin',
    resourceId: target.id,
    detail: {
      role: target.role,
      aktif: target.aktif,
      sandiDiubah: passwordChanged,
      gasUrlDiubah: gasUrlChanged,
      gasUrlDikonfigurasi: Boolean(target.gasUrl),
    },
  });

  return { ok: true, user: toPublicUser(target) };
}

export function removeAdminUserFromLocalCache(targetUserId: string): boolean {
  const idx = userStore.findIndex((u) => u.id === targetUserId);
  if (idx === -1) return false;
  const nowIso = new Date().toISOString();
  for (const s of sessionStore) {
    if (s.userId === targetUserId && !s.revokedAtIso) {
      s.revokedAtIso = nowIso;
      revokedSessionIds.add(s.id);
    }
  }
  userStore.splice(idx, 1);
  return true;
}

export function deleteAdminUserBySuperAdmin(params: {
  actor: AdminUserPublic;
  targetUserId: string;
}):
  | { ok: true; deletedUser: AdminUserPublic }
  | { ok: false; status: 400 | 403 | 404; message: string } {
  if (params.actor.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      message: 'Hanya super_admin yang berhak menghapus akun pengguna.',
    };
  }

  const target = userStore.find((u) => u.id === params.targetUserId);
  if (!target) {
    return { ok: false, status: 404, message: 'Pengguna tidak ditemukan.' };
  }

  if (target.id === params.actor.id) {
    return {
      ok: false,
      status: 400,
      message: 'Anda tidak dapat menghapus akun yang sedang dipakai.',
    };
  }

  const activeSuperAdmins = userStore.filter(
    (u) => u.role === 'super_admin' && u.aktif,
  );
  if (
    target.role === 'super_admin' &&
    target.aktif &&
    activeSuperAdmins.length <= 1
  ) {
    return {
      ok: false,
      status: 400,
      message: 'Super Admin aktif terakhir tidak dapat dihapus.',
    };
  }

  const snapshot = toPublicUser(target);
  removeAdminUserFromLocalCache(target.id);

  recordAuditLog({
    actorUserId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: 'HAPUS_PENGGUNA_ADMIN',
    resourceType: 'pengguna_admin',
    resourceId: snapshot.id,
    detail: { email: snapshot.email, role: snapshot.role },
  });

  return { ok: true, deletedUser: snapshot };
}

export function updateOwnAdminProfile(params: {
  actorUserId: string;
  actorEmail: string;
  nama: string;
  username?: string;
  gasUrl?: string;
}):
  | { ok: true; user: AdminUserPublic; persistedInLocalStore: boolean }
  | { ok: false; status: 400 | 403 | 404 | 409; message: string } {
  const cleanNama = params.nama.trim();
  if (cleanNama.length < 2 || cleanNama.length > 100) {
    return {
      ok: false,
      status: 400,
      message: 'Nama tampilan wajib terdiri dari 2 hingga 100 karakter.',
    };
  }

  const cleanEmail = params.actorEmail.trim().toLowerCase();
  const target = userStore.find(
    (u) => u.id === params.actorUserId || u.email === cleanEmail,
  );
  if (!target) {
    return {
      ok: false,
      status: 404,
      message: 'Data akun lokal tidak ditemukan untuk diperbarui.',
    };
  }
  if (!target.aktif) {
    return {
      ok: false,
      status: 403,
      message: 'Akun sedang nonaktif sehingga profil tidak dapat diubah.',
    };
  }

  if (params.username !== undefined && params.username.trim().length > 0) {
    const uCheck = validateUsername(params.username);
    if (!uCheck.ok) {
      return { ok: false, status: 400, message: uCheck.message };
    }
    const collision = userStore.some(
      (u) =>
        u.id !== target.id &&
        normalizeUsername(u.username || deriveDefaultUsername(u.email, u.role)) ===
          uCheck.username,
    );
    if (collision) {
      return {
        ok: false,
        status: 409,
        message: `Username @${uCheck.username} sudah digunakan oleh akun lain.`,
      };
    }
    target.username = uCheck.username;
  }

  let gasUrlChanged = false;
  if (params.gasUrl !== undefined) {
    const gasCheck = normalizeAccountGasUrl(params.gasUrl);
    if (!gasCheck.ok) {
      return { ok: false, status: 400, message: gasCheck.message };
    }
    const prevGasUrl = target.gasUrl ?? '';
    if (gasCheck.gasUrl) {
      target.gasUrl = gasCheck.gasUrl;
    } else {
      delete target.gasUrl;
    }
    gasUrlChanged = prevGasUrl !== gasCheck.gasUrl;
  }

  target.nama = cleanNama;
  target.updatedAtIso = new Date().toISOString();

  recordAuditLog({
    actorUserId: target.id,
    actorEmail: target.email,
    actorRole: target.role,
    action: 'UBAH_PROFIL_SENDIRI',
    resourceType: 'pengguna_admin',
    resourceId: target.id,
    detail: {
      namaDiperbarui: true,
      username: target.username ?? null,
      gasUrlDiubah: gasUrlChanged,
      gasUrlDikonfigurasi: Boolean(target.gasUrl),
    },
  });

  return {
    ok: true,
    user: toPublicUser(target),
    persistedInLocalStore: true,
  };
}

export function changeOwnAdminPassword(params: {
  actorUserId: string;
  actorEmail: string;
  currentPassword: string;
  newPassword: string;
}):
  | { ok: true; user: AdminUserPublic; updatedAtIso: string }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const current = String(params.currentPassword ?? '');
  const next = String(params.newPassword ?? '');

  if (!current) {
    return {
      ok: false,
      status: 400,
      message: 'Kata sandi saat ini wajib diisi.',
    };
  }
  if (next.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      status: 400,
      message: `Kata sandi baru minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`,
    };
  }
  if (next.length > 128) {
    return {
      ok: false,
      status: 400,
      message: 'Kata sandi baru maksimal 128 karakter.',
    };
  }
  if (next === current) {
    return {
      ok: false,
      status: 400,
      message: 'Kata sandi baru harus berbeda dari kata sandi saat ini.',
    };
  }

  const cleanEmail = params.actorEmail.trim().toLowerCase();
  const target = userStore.find(
    (u) => u.id === params.actorUserId || u.email === cleanEmail,
  );
  if (!target) {
    return {
      ok: false,
      status: 404,
      message:
        'Akun ini dikelola penuh oleh Cloudflare Worker D1. Endpoint ganti kata sandi Worker belum tersedia.',
    };
  }
  if (!target.aktif) {
    return {
      ok: false,
      status: 403,
      message: 'Akun sedang nonaktif.',
    };
  }

  if (!verifyPasswordHash(current, target.passwordHash)) {
    recordAuditLog({
      actorUserId: target.id,
      actorEmail: target.email,
      actorRole: target.role,
      action: 'GANTI_SANDI_GAGAL',
      resourceType: 'pengguna_admin',
      resourceId: target.id,
      detail: { reason: 'sandi_lama_tidak_cocok' },
    });
    return {
      ok: false,
      status: 401,
      message: 'Kata sandi saat ini tidak cocok.',
    };
  }

  const nowIso = new Date().toISOString();
  target.passwordHash = hashPasswordScrypt(next);
  target.updatedAtIso = nowIso;

  recordAuditLog({
    actorUserId: target.id,
    actorEmail: target.email,
    actorRole: target.role,
    action: 'GANTI_SANDI_BERHASIL',
    resourceType: 'pengguna_admin',
    resourceId: target.id,
  });

  return {
    ok: true,
    user: toPublicUser(target),
    updatedAtIso: nowIso,
  };
}

export function resetAdminAuthStoreForTest(): void {
  userStore.length = 0;
  sessionStore.length = 0;
  revokedSessionIds.clear();
  loginRateLimiter.reset();
}
