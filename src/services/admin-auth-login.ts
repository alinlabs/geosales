import crypto from 'node:crypto';
import {
  isValidAdminRole,
  MIN_ADMIN_PASSWORD_LENGTH,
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
import { isDevSandboxEnvEnabled } from '@/lib/dev-sandbox/sandbox-config';
import type { PeranAdmin } from '@/types/domain';
import { hashPasswordScrypt, verifyPasswordHash } from './admin-auth-crypto';
import {
  DEFAULT_MITRA_ID,
  loginRateLimiter,
  needsBootstrapAdmin,
  toPublicUser,
  userStore,
  type AdminUserRecord,
} from './admin-auth-store';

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
