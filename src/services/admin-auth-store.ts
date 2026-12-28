import {
  deriveDefaultUsername,
  normalizeLoginIdentifier,
  normalizeUsername,
} from '@/lib/keamanan/username-helpers';
import type { AdminUserPublic } from '@/lib/keamanan/admin-permissions';
import { SlidingWindowRateLimiter } from '@/services/rate-limit';
import type { PeranAdmin } from '@/types/domain';

export const ADMIN_SESSION_COOKIE_NAME = 'gmg_admin_session';
export const ADMIN_SESSION_TOKEN_HEADER = 'x-gmg-admin-token';
export const ADMIN_SESSION_EXPIRES = false;
export const ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;
export const ADMIN_SESSION_TTL_SECONDS = ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS;
export const SESSION_TTL_SECONDS = ADMIN_SESSION_COOKIE_MAX_AGE_SECONDS;
export const NEVER_EXPIRES_MS = Number.MAX_SAFE_INTEGER;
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

export interface AdminSessionRecord {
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

export const globalAuthStore = globalThis as unknown as {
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

export const userStore: AdminUserRecord[] =
  (globalAuthStore.__gmgAdminUsers ??= createInitialAdminUsers());
export const sessionStore: AdminSessionRecord[] =
  (globalAuthStore.__gmgAdminSessions ??= []);
export const revokedSessionIds: Set<string> =
  (globalAuthStore.__gmgRevokedSessionIds ??= new Set<string>());
export const loginRateLimiter: SlidingWindowRateLimiter =
  (globalAuthStore.__gmgLoginLimiter ??= new SlidingWindowRateLimiter(
    8,
    15 * 60 * 1000,
  ));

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


export function resetAdminAuthStoreForTest(): void {
  userStore.length = 0;
  sessionStore.length = 0;
  revokedSessionIds.clear();
  loginRateLimiter.reset();
}
