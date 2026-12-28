import crypto from 'node:crypto';
import { resolveSharedCookieDomain } from '@/lib/keamanan/admin-host';
import {
  canPerformAdminAction,
  isValidAdminRole,
  MIN_ADMIN_PASSWORD_LENGTH,
  type AdminPermissionAction,
  type AdminUserPublic,
} from '@/lib/keamanan/admin-permissions';
import { deriveDefaultUsername } from '@/lib/keamanan/username-helpers';
import { recordAuditLog } from '@/services/audit-log';
import type { PeranAdmin } from '@/types/domain';
import {
  ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS,
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_EXPIRES,
  ADMIN_SESSION_TOKEN_HEADER,
  ADMIN_SESSION_TTL_SECONDS,
  DEFAULT_MITRA_ID,
  findAdminEmailByUsername,
  globalAuthStore,
  needsBootstrapAdmin,
  NEVER_EXPIRES_MS,
  resetAdminAuthStoreForTest,
  revokedSessionIds,
  SESSION_TTL_SECONDS,
  sessionStore,
  toPublicUser,
  userStore,
  type AdminSessionRecord,
  type AdminUserRecord,
  type VerifiedAdminSession,
} from './admin-auth-store';

export {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_TOKEN_HEADER,
  ADMIN_SESSION_EXPIRES,
  ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS,
  ADMIN_SESSION_TTL_SECONDS,
  DEFAULT_MITRA_ID,
  canPerformAdminAction,
  isValidAdminRole,
  MIN_ADMIN_PASSWORD_LENGTH,
  findAdminEmailByUsername,
  needsBootstrapAdmin,
  toPublicUser,
  resetAdminAuthStoreForTest,
  type AdminPermissionAction,
  type AdminUserPublic,
  type AdminUserRecord,
  type VerifiedAdminSession,
};
export {
  hashPasswordScrypt,
  verifyPasswordScrypt,
  verifyPasswordPbkdf2,
  verifyPasswordHash,
} from './admin-auth-crypto';
export {
  upsertAdminUserFromWorker,
  bootstrapFirstSuperAdmin,
  authenticateAdminCredentials,
  isTempDevLoginEnabled,
  tryAuthenticateTempDevAccount,
  checkAndRecordWorkerLoginAttempt,
  isLoginRateLimited,
} from './admin-auth-login';
export {
  listAdminUsersForSuperAdmin,
  createAdminUserBySuperAdmin,
  updateAdminUserRoleOrStatus,
  updateAdminUserDetails,
  removeAdminUserFromLocalCache,
  deleteAdminUserBySuperAdmin,
  updateOwnAdminProfile,
  changeOwnAdminPassword,
} from './admin-auth-users';

let warnedMissingSessionSecret = false;

function deriveDeterministicCrossInstanceFallbackSecret(): Buffer {
  const env = typeof process !== 'undefined' && process.env ? process.env : {};
  // Hanya gunakan nilai konfigurasi yang identik di seluruh Lambda instance
  // (hindari random /tmp atau VERCEL_URL yang berubah per deployment/kontainer).
  const stableSeeds = [
    env.CLOUDFLARE_WORKER_URL || env.VITE_CLOUDFLARE_WORKER_URL || 'https://web.pt-gmg-id.workers.dev',
    env.OFFICIAL_SITE_URL || 'https://official.geosales.my.id',
    env.SALES_SITE_URL || 'https://geosales.my.id',
    env.ADMIN_SITE_URL || 'https://admin.geosales.my.id',
    env.DEV_SITE_URL || 'https://dev.geosales.my.id',
    env.LOGIN_SITE_URL || 'https://login.geosales.my.id',
    'gmg-geosales-deterministic-fallback-secret-v1',
  ];
  return crypto
    .createHash('sha256')
    .update(stableSeeds.join('|'))
    .digest();
}

function getSessionSigningKey(): Buffer {
  const configured =
    typeof process !== 'undefined'
      ? process.env?.SESSION_SECRET?.trim()
      : undefined;
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (
    !warnedMissingSessionSecret &&
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV === 'production'
  ) {
    warnedMissingSessionSecret = true;
    console.warn(
      '[admin-auth] SESSION_SECRET belum dikonfigurasi (>= 16 karakter); menggunakan kunci fallback deterministik lintas-instance.',
    );
  }
  if (!globalAuthStore.__gmgEphemeralSessionSecret) {
    globalAuthStore.__gmgEphemeralSessionSecret =
      deriveDeterministicCrossInstanceFallbackSecret();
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
  mitraId?: string;
  namaMitra?: string;
  kodeMitra?: string;
  folderIdManagement?: string;
  folderIdSales?: string;
  gasUrl?: string;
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
          ...(typeof parsed.mitraId === 'string' && parsed.mitraId
            ? { mitraId: parsed.mitraId }
            : {}),
          ...(typeof parsed.namaMitra === 'string' && parsed.namaMitra
            ? { namaMitra: parsed.namaMitra }
            : {}),
          ...(typeof parsed.kodeMitra === 'string' && parsed.kodeMitra
            ? { kodeMitra: parsed.kodeMitra }
            : {}),
          ...(typeof parsed.folderIdManagement === 'string' && parsed.folderIdManagement
            ? { folderIdManagement: parsed.folderIdManagement }
            : {}),
          ...(typeof parsed.folderIdSales === 'string' && parsed.folderIdSales
            ? { folderIdSales: parsed.folderIdSales }
            : {}),
          ...(typeof parsed.gasUrl === 'string' && parsed.gasUrl
            ? { gasUrl: parsed.gasUrl }
            : {}),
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
    ...(user.mitraId ? { mitraId: user.mitraId } : {}),
    ...(user.namaMitra ? { namaMitra: user.namaMitra } : {}),
    ...(user.kodeMitra ? { kodeMitra: user.kodeMitra } : {}),
    ...(user.folderIdManagement ? { folderIdManagement: user.folderIdManagement } : {}),
    ...(user.folderIdSales ? { folderIdSales: user.folderIdSales } : {}),
    ...(user.gasUrl ? { gasUrl: user.gasUrl } : {}),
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
    ...(session.user.mitraId ? { mitraId: session.user.mitraId } : {}),
    ...(session.user.namaMitra ? { namaMitra: session.user.namaMitra } : {}),
    ...(session.user.kodeMitra ? { kodeMitra: session.user.kodeMitra } : {}),
    ...(session.user.folderIdManagement
      ? { folderIdManagement: session.user.folderIdManagement }
      : {}),
    ...(session.user.folderIdSales
      ? { folderIdSales: session.user.folderIdSales }
      : {}),
    ...(session.user.gasUrl ? { gasUrl: session.user.gasUrl } : {}),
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
            mitraId: claims.mitraId || DEFAULT_MITRA_ID,
            ...(claims.namaMitra ? { namaMitra: claims.namaMitra } : {}),
            ...(claims.kodeMitra ? { kodeMitra: claims.kodeMitra } : {}),
            ...(claims.folderIdManagement
              ? { folderIdManagement: claims.folderIdManagement }
              : {}),
            ...(claims.folderIdSales ? { folderIdSales: claims.folderIdSales } : {}),
            ...(claims.gasUrl ? { gasUrl: claims.gasUrl } : {}),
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
