export interface WorkerHealthStatus {
  ok: boolean;
  databaseSiap: boolean;
  imagekitSiap: boolean;
  gdriveSiap: boolean;
}

const LOCAL_DEV_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

let cachedHealth: { url: string; expiresAt: number; status: WorkerHealthStatus } | null =
  null;

export function validateCloudflareWorkerUrl(
  rawUrl: string | undefined | null,
): string | null {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const hostname = parsed.hostname.toLowerCase();
    const isLocalDev = LOCAL_DEV_HOSTS.has(hostname);
    if (parsed.protocol !== 'https:' && !(isLocalDev && parsed.protocol === 'http:')) {
      return null;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export const DEFAULT_CLOUDFLARE_WORKER_URL =
  'https://web.pt-gmg-id.workers.dev';

export function getCloudflareWorkerUrl(): string | null {
  const viteEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_CLOUDFLARE_WORKER_URL as string | undefined)
      : undefined;
  const serverEnv =
    typeof process !== 'undefined' && process.env
      ? process.env.CLOUDFLARE_WORKER_URL || process.env.VITE_CLOUDFLARE_WORKER_URL
      : undefined;

  return validateCloudflareWorkerUrl(
    serverEnv || viteEnv || DEFAULT_CLOUDFLARE_WORKER_URL,
  );
}

export function isCloudflareWorkerConfigured(): boolean {
  return Boolean(getCloudflareWorkerUrl());
}

export function buildWorkerEndpointUrl(
  endpointPath: string,
  baseUrl?: string | null,
): string | null {
  const resolvedBase = validateCloudflareWorkerUrl(
    baseUrl ?? getCloudflareWorkerUrl(),
  );
  if (!resolvedBase) return null;
  const cleanPath = endpointPath.startsWith('/')
    ? endpointPath
    : `/${endpointPath}`;
  return `${resolvedBase}${cleanPath}`;
}

function extractCookieSessionToken(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (key !== 'gmg_admin_session') continue;
    const val = part.slice(eq + 1).trim();
    if (!val) return null;
    try {
      return decodeURIComponent(val);
    } catch {
      return val;
    }
  }
  return null;
}

export function buildForwardedWorkerAuthHeaders(
  request: Request,
  extra?: Record<string, string>,
  workerTokenOverride?: string | null,
): Headers {
  const headers = new Headers(extra);
  const cleanOverride =
    typeof workerTokenOverride === 'string' && workerTokenOverride.trim()
      ? workerTokenOverride.trim()
      : '';
  if (cleanOverride) {
    headers.set('Authorization', `Bearer ${cleanOverride}`);
    headers.set('X-GMG-Admin-Token', cleanOverride);
    return headers;
  }

  const authHeader = request.headers.get('Authorization');
  const adminToken =
    request.headers.get('x-gmg-admin-token')?.trim() ||
    extractCookieSessionToken(request.headers.get('cookie'));
  if (authHeader) {
    headers.set('Authorization', authHeader);
  } else if (adminToken) {
    headers.set('Authorization', `Bearer ${adminToken}`);
    headers.set('X-GMG-Admin-Token', adminToken);
  }
  return headers;
}

export interface WorkerAuthUser {
  id: string;
  mitra_id?: string;
  nama_mitra?: string | null;
  kode_mitra?: string | null;
  folder_id_management?: string | null;
  folder_id_sales?: string | null;
  email: string;
  username?: string;
  nama_lengkap: string;
  peran: string;
  aktif: number;
}

export type WorkerLoginResult =
  | {
      ok: true;
      token: string;
      user: WorkerAuthUser;
      status: number;
      expiresAt?: string;
    }
  | {
      ok: false;
      status: number;
      reason: 'not_configured' | 'rejected' | 'network_error' | 'invalid_response';
      message: string;
    };

export async function authenticateWithCloudflareWorker(
  email: string,
  password: string,
  timeoutMs = 8000,
): Promise<WorkerLoginResult> {
  const endpoint = buildWorkerEndpointUrl('/api/auth/login');
  if (!endpoint) {
    return {
      ok: false,
      status: 0,
      reason: 'not_configured',
      message: 'Cloudflare Worker belum dikonfigurasi.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        identifier: email.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        kata_sandi: password,
      }),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      token?: string;
      kedaluwarsa_pada?: string;
      pesan?: string;
      message?: string;
      pengguna?: Partial<WorkerAuthUser>;
    } | null;

    if (!response.ok || !data?.ok) {
      return {
        ok: false,
        status: response.status,
        reason: 'rejected',
        message:
          data?.pesan ||
          data?.message ||
          `Autentikasi Cloudflare Worker ditolak (HTTP ${response.status}).`,
      };
    }

    if (
      typeof data.token !== 'string' ||
      !data.token.trim() ||
      !data.pengguna ||
      typeof data.pengguna.email !== 'string'
    ) {
      return {
        ok: false,
        status: response.status,
        reason: 'invalid_response',
        message: 'Respons autentikasi Cloudflare Worker tidak lengkap.',
      };
    }

    return {
      ok: true,
      status: response.status,
      token: data.token.trim(),
      expiresAt:
        typeof data.kedaluwarsa_pada === 'string'
          ? data.kedaluwarsa_pada
          : undefined,
      user: {
        id: String(data.pengguna.id ?? ''),
        ...(typeof data.pengguna.mitra_id === 'string' && data.pengguna.mitra_id.trim()
          ? { mitra_id: data.pengguna.mitra_id.trim() }
          : {}),
        ...(typeof data.pengguna.nama_mitra === 'string' && data.pengguna.nama_mitra.trim()
          ? { nama_mitra: data.pengguna.nama_mitra.trim() }
          : {}),
        ...(typeof data.pengguna.kode_mitra === 'string' && data.pengguna.kode_mitra.trim()
          ? { kode_mitra: data.pengguna.kode_mitra.trim() }
          : {}),
        ...(typeof data.pengguna.folder_id_management === 'string' &&
        data.pengguna.folder_id_management.trim()
          ? { folder_id_management: data.pengguna.folder_id_management.trim() }
          : {}),
        ...(typeof data.pengguna.folder_id_sales === 'string' &&
        data.pengguna.folder_id_sales.trim()
          ? { folder_id_sales: data.pengguna.folder_id_sales.trim() }
          : {}),
        email: String(data.pengguna.email).trim().toLowerCase(),
        ...(typeof data.pengguna.username === 'string' && data.pengguna.username.trim()
          ? { username: data.pengguna.username.trim().toLowerCase() }
          : {}),
        nama_lengkap: String(data.pengguna.nama_lengkap ?? data.pengguna.email),
        peran: String(data.pengguna.peran ?? ''),
        aktif: Number(data.pengguna.aktif ?? 0),
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      reason: 'network_error',
      message: isAbort
        ? 'Koneksi ke Cloudflare Worker melewati batas waktu.'
        : 'Gagal menghubungi Cloudflare Worker saat login.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function logoutFromCloudflareWorker(
  workerToken: string | undefined | null,
  timeoutMs = 4000,
): Promise<boolean> {
  const cleanToken = typeof workerToken === 'string' ? workerToken.trim() : '';
  if (!cleanToken) return false;
  const endpoint = buildWorkerEndpointUrl('/api/auth/logout');
  if (!endpoint) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        'X-GMG-Admin-Token': cleanToken,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchWorkerHealthStatus(
  options?: { forceRefresh?: boolean; timeoutMs?: number },
): Promise<WorkerHealthStatus | null> {
  const baseUrl = getCloudflareWorkerUrl();
  if (!baseUrl) return null;

  const now = Date.now();
  if (
    !options?.forceRefresh &&
    cachedHealth &&
    cachedHealth.url === baseUrl &&
    cachedHealth.expiresAt > now
  ) {
    return cachedHealth.status;
  }

  const endpoint = buildWorkerEndpointUrl('/api/kesehatan', baseUrl);
  if (!endpoint) return null;

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? 2500,
  );

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return cachedHealth?.url === baseUrl ? cachedHealth.status : null;
    }
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      database_siap?: boolean;
      imagekit_siap?: boolean;
      gdrive_siap?: boolean;
    } | null;
    if (!data?.ok) {
      return cachedHealth?.url === baseUrl ? cachedHealth.status : null;
    }

    const status: WorkerHealthStatus = {
      ok: true,
      databaseSiap: Boolean(data.database_siap),
      imagekitSiap: Boolean(data.imagekit_siap),
      gdriveSiap: Boolean(data.gdrive_siap),
    };
    cachedHealth = {
      url: baseUrl,
      expiresAt: now + 30_000,
      status,
    };
    return status;
  } catch {
    return cachedHealth?.url === baseUrl ? cachedHealth.status : null;
  } finally {
    clearTimeout(timeout);
  }
}
