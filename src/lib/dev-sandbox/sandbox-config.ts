/**
 * Konfigurasi & helper murni untuk Mode Sandbox Lokal (IndexedDB) khusus
 * akun uji developer sementara (`sales@geosales.my.id`, `admin@geosales.my.id`,
 * `dev@geosales.my.id`). Tidak pernah aktif untuk akun D1 asli atau produksi.
 */

export const DEV_SANDBOX_USER_STORAGE_KEY = 'gmg_dev_sandbox_user_v1';
export const DEV_SANDBOX_DB_NAME = 'gmg_dev_sandbox_v1';
export const DEV_SANDBOX_DB_VERSION = 1;
export const DEV_SANDBOX_SEED_VERSION = '2026-12-25.v4';

export const TEMP_DEV_SANDBOX_USER_IDS = new Set([
  'usr-temp-dev-sales',
  'usr-temp-dev-admin',
  'usr-temp-dev-developer',
]);

export const TEMP_DEV_SANDBOX_EMAILS = new Set([
  'sales@geosales.my.id',
  'admin@geosales.my.id',
  'dev@geosales.my.id',
]);

export interface DevSandboxUser {
  id: string;
  mitraId?: string;
  namaMitra?: string;
  kodeMitra?: string;
  nama: string;
  email: string;
  username?: string;
  role: 'sales' | 'super_admin' | 'developer' | string;
}

const SAFE_RASTER_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/;

export function isTempDevSandboxUser(
  user: { id?: unknown; email?: unknown } | null | undefined,
): boolean {
  if (!user || typeof user !== 'object') return false;
  if (typeof user.id === 'string' && TEMP_DEV_SANDBOX_USER_IDS.has(user.id.trim())) {
    return true;
  }
  return false;
}

export function isTempDevSandboxIdentifier(
  rawIdentifier: string | null | undefined,
): boolean {
  if (typeof rawIdentifier !== 'string') return false;
  const clean = rawIdentifier.trim().toLowerCase();
  return Boolean(clean && TEMP_DEV_SANDBOX_EMAILS.has(clean));
}

export function isDevSandboxEnvEnabled(): boolean {
  if (typeof process === 'undefined' || !process.env) {
    return false;
  }
  const flag = (process.env.ENABLE_DEV_SANDBOX ?? '').trim().toLowerCase();
  if (flag === 'false' || flag === '0') return false;
  if (flag === 'true' || flag === '1') return true;
  const vercelEnv = (process.env.VERCEL_ENV ?? '').trim().toLowerCase();
  if (vercelEnv === 'preview' || vercelEnv === 'development') return true;
  return process.env.NODE_ENV !== 'production';
}

export function isDevSandboxRuntimeAllowed(): boolean {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="gmg-dev-sandbox"]',
    );
    const val = meta?.getAttribute('content')?.trim().toLowerCase();
    if (val === '1' || val === 'true') return true;
    if (val === '0' || val === 'false') return false;
  }
  if (typeof process !== 'undefined' && process.env) {
    const flag = (process.env.ENABLE_DEV_SANDBOX ?? '').trim().toLowerCase();
    if (flag === 'true' || flag === '1') return true;
    if (flag === 'false' || flag === '0') return false;
    const vercelEnv = (process.env.VERCEL_ENV ?? '').trim().toLowerCase();
    if (vercelEnv === 'preview' || vercelEnv === 'development') return true;
    if (process.env.NODE_ENV === 'production') {
      return false;
    }
  }
  try {
    if (
      typeof import.meta !== 'undefined' &&
      (import.meta as { env?: { PROD?: boolean } }).env?.PROD === true
    ) {
      return false;
    }
  } catch {
    // Abaikan di lingkungan non-Vite
  }
  return true;
}

export function isSafeSandboxRasterDataUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 10 * 1024 * 1024) return false;
  return SAFE_RASTER_DATA_URL_RE.test(trimmed);
}

export function setDevSandboxSession(user: DevSandboxUser | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user && isDevSandboxRuntimeAllowed() && isTempDevSandboxUser(user)) {
      const normalized: DevSandboxUser = {
        id: user.id,
        mitraId: user.mitraId || 'mitra-gmg',
        namaMitra: user.namaMitra || 'PT Galaksi Mitra Gemilang (GMG)',
        kodeMitra: user.kodeMitra || 'GMG',
        nama: user.nama,
        email: user.email,
        username: user.username,
        role: user.role,
      };
      window.localStorage.setItem(
        DEV_SANDBOX_USER_STORAGE_KEY,
        JSON.stringify(normalized),
      );
      window.sessionStorage.setItem(
        DEV_SANDBOX_USER_STORAGE_KEY,
        JSON.stringify(normalized),
      );
      return;
    }
    window.localStorage.removeItem(DEV_SANDBOX_USER_STORAGE_KEY);
    window.sessionStorage.removeItem(DEV_SANDBOX_USER_STORAGE_KEY);
  } catch {
    // Abaikan jika storage dibatasi browser
  }
}

export function getDevSandboxUser(): DevSandboxUser | null {
  if (typeof window === 'undefined' || !isDevSandboxRuntimeAllowed()) {
    return null;
  }
  try {
    const raw =
      window.sessionStorage.getItem(DEV_SANDBOX_USER_STORAGE_KEY) ||
      window.localStorage.getItem(DEV_SANDBOX_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DevSandboxUser | null;
    if (!parsed || !isTempDevSandboxUser(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isDevSandboxActive(): boolean {
  return getDevSandboxUser() !== null;
}
