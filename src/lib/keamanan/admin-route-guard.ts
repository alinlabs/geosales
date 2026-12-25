import { redirect } from 'react-router';
import {
  getConfiguredAdminHostname,
  getConfiguredDeveloperHostname,
  getConfiguredLoginHostname,
  getConfiguredOfficialHostname,
  getConfiguredSalesHostname,
} from '@/lib/keamanan/admin-host';
import {
  buildDefaultOgImageUrl,
  buildPageMeta,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
} from '@/lib/seo/metadata';
import {
  assertAdminPermission,
  verifyAdminSessionFromRequest,
  type AdminPermissionAction,
  type VerifiedAdminSession,
} from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';
import type { PeranAdmin } from '@/types/domain';

export function adminNoIndexHeaders(
  extra?: Record<string, string>,
): Record<string, string> {
  return {
    'X-Robots-Tag': 'noindex, nofollow',
    'Cache-Control': 'no-store, private',
    ...extra,
  };
}

export interface AdminNoIndexMetaOptions {
  description?: string;
  siteUrl?: string;
  pathname?: string;
}

export function adminNoIndexMeta(
  pageTitle: string,
  options?: AdminNoIndexMetaOptions,
) {

  const description =
    options?.description ??
    `Ruang kerja internal ${pageTitle} pada ekosistem Geo Mitra Sales oleh PT Galaksi Mitra Gemilang (GMG).`;
  const cleanSiteUrl = options?.siteUrl?.trim().replace(/\/+$/, '');
  const ogUrl =
    cleanSiteUrl && options?.pathname
      ? `${cleanSiteUrl}${options.pathname}`
      : undefined;
  const ogImageUrl =
    buildDefaultOgImageUrl(cleanSiteUrl) ?? DEFAULT_OG_IMAGE_PATH;

  return buildPageMeta({
    title: `${pageTitle} — Geo Mitra Sales`,
    description,
    ogUrl,
    ogImageUrl,
    ogImageAlt: DEFAULT_OG_IMAGE_ALT,
    siteName: 'Geo Mitra Sales',
    noindex: true,
  });
}

export type AuthPortalMode = 'sales' | 'admin' | 'developer' | 'all';

export const UNIFIED_LOGIN_URL = '/auth';
export const SALES_LOGIN_URL = '/auth?role=sales';
export const ADMIN_LOGIN_URL = '/auth?role=admin';
export const DEV_LOGIN_URL = '/auth?role=dev';

export function parseAuthPortalMode(
  raw: string | null | undefined,
): AuthPortalMode {
  const clean = (raw ?? '').trim().toLowerCase();
  if (clean === 'sales') return 'sales';
  if (clean === 'admin' || clean === 'management') return 'admin';
  if (clean === 'developer' || clean === 'dev') return 'developer';
  return 'all';
}

const INTERNAL_ROUTER_QUERY_PARAMS = new Set([
  '_routes',
  '_data',
  'bypass',
  'auth',
  'role',
  'target',
  'identifier',
  'email',
  'password',
  'kata_sandi',
  'pwd',
  'token',
  'sessionToken',
  'username',
]);

export function stripInternalRouteArtifacts(
  pathname: string,
  searchParams: URLSearchParams,
): { pathname: string; search: string } {
  let cleanPath = pathname.trim();
  // Buang akhiran internal single-fetch React Router (.data)
  if (cleanPath.endsWith('/index.data')) {
    cleanPath = cleanPath.slice(0, -'/index.data'.length) || '/';
  } else if (cleanPath.endsWith('.data')) {
    cleanPath = cleanPath.slice(0, -'.data'.length) || '/';
  }
  // Hapus trailing slash pada sub-rute admin agar URL selalu rapi
  if (cleanPath.length > 1 && cleanPath.endsWith('/')) {
    cleanPath = cleanPath.replace(/\/+$/, '');
  }

  const cleanParams = new URLSearchParams();
  for (const [key, value] of searchParams.entries()) {
    if (INTERNAL_ROUTER_QUERY_PARAMS.has(key)) continue;
    if (key === 'index' && value === '') continue;
    cleanParams.append(key, value);
  }
  const qs = cleanParams.toString();
  return {
    pathname: cleanPath,
    search: qs ? `?${qs}` : '',
  };
}

export function resolveDefaultPortalHome(
  role: PeranAdmin | null | undefined,
): '/sales' | '/admin' | '/developer' {
  if (role === 'sales') return '/sales';
  if (role === 'developer') return '/developer';
  return '/admin';
}

export function sanitizeAdminLoginTarget(rawTarget: string | null | undefined): string | null {
  const clean = (rawTarget ?? '').trim();
  if (!clean) return null;
  if (clean.startsWith('//')) return null;
  if (/%40/i.test(clean)) return null;
  const isAdminPrefix = clean.startsWith('/admin');
  const isSalesPrefix = clean.startsWith('/sales');
  const isDeveloperPrefix = clean.startsWith('/developer');
  if (!isAdminPrefix && !isSalesPrefix && !isDeveloperPrefix) return null;
  if (clean === '/admin/login' || clean.startsWith('/admin/login?') || clean.startsWith('/admin/login/')) {
    return null;
  }
  try {
    const parsed = new URL(clean, 'http://internal.local');
    if (
      parsed.pathname === '/admin' &&
      parsed.searchParams.get('auth') === 'login'
    ) {
      return null;
    }
    const normalized = stripInternalRouteArtifacts(
      parsed.pathname,
      parsed.searchParams,
    );
    const validAdminPath =
      normalized.pathname === '/admin' ||
      normalized.pathname.startsWith('/admin/');
    const validSalesPath =
      normalized.pathname === '/sales' ||
      normalized.pathname.startsWith('/sales/');
    const validDeveloperPath =
      normalized.pathname === '/developer' ||
      normalized.pathname.startsWith('/developer/');
    if (!validAdminPath && !validSalesPath && !validDeveloperPath) {
      return null;
    }
    if (
      normalized.pathname === '/admin/login' ||
      normalized.pathname.startsWith('/admin/login/')
    ) {
      return null;
    }
    // Tolak path dengan ekstensi berkas internal seperti .json/.xml/.js
    if (/\.[a-z0-9]{1,8}$/i.test(normalized.pathname)) {
      return null;
    }
    return `${normalized.pathname}${normalized.search}`;
  } catch {
    return null;
  }
}

export function resolveSafePostLoginRedirect(
  role: PeranAdmin | null | undefined,
  rawTarget: string | null | undefined,
): string {
  const defaultHome = resolveDefaultPortalHome(role);
  const safeTarget = sanitizeAdminLoginTarget(rawTarget);
  if (!safeTarget) return defaultHome;
  if (role === 'sales') {
    return safeTarget === '/sales' || safeTarget.startsWith('/sales/') || safeTarget.startsWith('/sales?')
      ? safeTarget
      : '/sales';
  }
  if (
    role !== 'developer' &&
    (safeTarget === '/developer' ||
      safeTarget.startsWith('/developer/') ||
      safeTarget.startsWith('/developer?'))
  ) {
    return '/admin';
  }
  return safeTarget;
}

export function buildAdminLoginRedirectUrl(
  requestUrl: string,
  forwardedHost?: string | null,
): string {
  const loginHost = getConfiguredLoginHostname();
  const salesHost = getConfiguredSalesHostname();
  const adminHost = getConfiguredAdminHostname();
  const devHost = getConfiguredDeveloperHostname();
  const officialHost = getConfiguredOfficialHostname();
  let parsedHostname = '';
  let parsedPathname = '';
  try {
    const parsed = new URL(requestUrl, 'http://internal.local');
    parsedHostname = parsed.hostname.toLowerCase();
    parsedPathname = parsed.pathname.toLowerCase();
  } catch {
    parsedPathname = '';
  }
  const effectiveHost = (
    forwardedHost?.split(',')[0]?.trim().split(':')[0] || parsedHostname
  ).toLowerCase();

  if (devHost && (effectiveHost === devHost || effectiveHost === `www.${devHost}`)) {
    return `https://${loginHost}/auth?role=dev`;
  }
  if (adminHost && (effectiveHost === adminHost || effectiveHost === `www.${adminHost}`)) {
    return `https://${loginHost}/auth?role=admin`;
  }
  if (
    salesHost &&
    (effectiveHost === salesHost || effectiveHost === `www.${salesHost}`)
  ) {
    return `https://${loginHost}/auth?role=sales`;
  }
  if (
    (loginHost && (effectiveHost === loginHost || effectiveHost === `www.${loginHost}`)) ||
    (officialHost &&
      (effectiveHost === officialHost || effectiveHost === `www.${officialHost}`))
  ) {
    return `https://${loginHost}`;
  }
  if (
    parsedPathname === '/developer' ||
    parsedPathname.startsWith('/developer/')
  ) {
    return DEV_LOGIN_URL;
  }
  if (
    parsedPathname === '/sales' ||
    parsedPathname.startsWith('/sales/')
  ) {
    return SALES_LOGIN_URL;
  }
  if (parsedPathname === '/') {
    return UNIFIED_LOGIN_URL;
  }
  return ADMIN_LOGIN_URL;
}

function stripPortalPrefixWithQuery(
  localPath: string,
  prefix: '/sales' | '/admin' | '/developer',
): string {
  if (localPath === prefix || localPath === `${prefix}/`) return '/';
  if (localPath.startsWith(`${prefix}?`)) {
    return `/${localPath.slice(prefix.length)}`;
  }
  if (localPath.startsWith(`${prefix}/`)) {
    return localPath.slice(prefix.length) || '/';
  }
  return '/';
}

export function resolvePostLoginRedirectForRequest(params: {
  role: PeranAdmin | null | undefined;
  rawTarget: string | null | undefined;
  requestUrl: string;
  forwardedHost?: string | null;
}): string {
  const localPath = resolveSafePostLoginRedirect(params.role, params.rawTarget);
  const salesHost = getConfiguredSalesHostname();
  const adminHost = getConfiguredAdminHostname();
  const devHost = getConfiguredDeveloperHostname();
  const loginHost = getConfiguredLoginHostname();
  const officialHost = getConfiguredOfficialHostname();
  let parsedHostname = '';
  try {
    parsedHostname = new URL(params.requestUrl, 'http://internal.local').hostname.toLowerCase();
  } catch {
    parsedHostname = '';
  }
  const effectiveHost = (
    params.forwardedHost?.split(',')[0]?.trim().split(':')[0] || parsedHostname
  ).toLowerCase();

  const isSales =
    effectiveHost === salesHost || effectiveHost === `www.${salesHost}`;
  const isAdmin =
    effectiveHost === adminHost || effectiveHost === `www.${adminHost}`;
  const isDev =
    effectiveHost === devHost || effectiveHost === `www.${devHost}`;
  const isLogin =
    effectiveHost === loginHost || effectiveHost === `www.${loginHost}`;
  const isOfficial =
    effectiveHost === officialHost || effectiveHost === `www.${officialHost}`;
  const onEcosystemDomain = isSales || isAdmin || isDev || isLogin || isOfficial;
  if (!onEcosystemDomain) {
    return localPath;
  }

  if (params.role === 'developer' && localPath.startsWith('/developer')) {
    const cleanDevPath = stripPortalPrefixWithQuery(localPath, '/developer');
    return isDev ? cleanDevPath : `https://${devHost}${cleanDevPath}`;
  }

  if (params.role === 'sales') {
    const cleanSalesPath = stripPortalPrefixWithQuery(localPath, '/sales');
    return isSales ? cleanSalesPath : `https://${salesHost}${cleanSalesPath}`;
  }

  if (localPath.startsWith('/admin')) {
    const cleanAdminPath = stripPortalPrefixWithQuery(localPath, '/admin');
    return isAdmin ? cleanAdminPath : `https://${adminHost}${cleanAdminPath}`;
  }

  return localPath;
}

export interface AdminBackTarget {
  href: string;
  label: string;
}

export function resolveAdminBackTarget(params: {
  state: unknown;
  fallbackHref: string;
  fallbackLabel: string;
  allowedPrefix: string;
}): AdminBackTarget {
  const fallback: AdminBackTarget = {
    href: params.fallbackHref,
    label: params.fallbackLabel,
  };
  if (!params.state || typeof params.state !== 'object') return fallback;
  const candidate = params.state as { backTo?: unknown; backLabel?: unknown };
  if (typeof candidate.backTo !== 'string') return fallback;
  const raw = candidate.backTo.trim();
  if (
    (!raw.startsWith('/admin') &&
      !raw.startsWith('/sales') &&
      !raw.startsWith('/developer')) ||
    raw.startsWith('//')
  ) {
    return fallback;
  }
  const safeHref = sanitizeAdminLoginTarget(raw);
  if (!safeHref) return fallback;
  if (
    safeHref !== params.allowedPrefix &&
    !safeHref.startsWith(`${params.allowedPrefix}/`) &&
    !safeHref.startsWith(`${params.allowedPrefix}?`)
  ) {
    return fallback;
  }
  const label =
    typeof candidate.backLabel === 'string' && candidate.backLabel.trim()
      ? candidate.backLabel.trim()
      : params.fallbackLabel;
  return { href: safeHref, label };
}

export function requireAdminLoader(
  request: Request,
  action: AdminPermissionAction,
): VerifiedAdminSession {
  const session = verifyAdminSessionFromRequest(request);
  if (!session) {
    throw redirect(
      buildAdminLoginRedirectUrl(
        request.url,
        request.headers.get('x-forwarded-host'),
      ),
      {
        headers: adminNoIndexHeaders(),
      },
    );
  }

  const perm = assertAdminPermission(session, action);
  if (!perm.ok) {
    throw new Response(perm.message, {
      status: perm.status,
      statusText: perm.status === 401 ? 'Unauthorized' : 'Forbidden',
      headers: adminNoIndexHeaders({
        'Content-Type': 'text/plain; charset=utf-8',
      }),
    });
  }

  return perm.session;
}

export function requireAdminAction(
  request: Request,
  action: AdminPermissionAction,
):
  | { ok: true; session: VerifiedAdminSession }
  | { ok: false; status: 401 | 403; message: string } {
  if (!verifySameOriginRequest(request)) {
    return {
      ok: false,
      status: 403,
      message: 'Permintaan ditolak karena asal permintaan (Origin) tidak sah.',
    };
  }

  const session = verifyAdminSessionFromRequest(request);
  const perm = assertAdminPermission(session, action);
  if (!perm.ok) {
    return {
      ok: false,
      status: perm.status,
      message: perm.message,
    };
  }

  return { ok: true, session: perm.session };
}
