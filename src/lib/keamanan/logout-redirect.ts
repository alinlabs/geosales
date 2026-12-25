import type { HostRole } from './admin-host';
import type { PeranAdmin } from '@/types/domain';

const DEFAULT_ROOT_DOMAIN = 'geosales.my.id';
const DEFAULT_LOGIN_HOST = 'login.geosales.my.id';
const UNIFIED_AUTH_PATH = '/auth';

export function isGeoSalesDomainHost(hostname: string | null | undefined): boolean {
  const clean = (hostname ?? '').trim().toLowerCase().split(':')[0] ?? '';
  if (!clean) return false;
  return clean === DEFAULT_ROOT_DOMAIN || clean.endsWith(`.${DEFAULT_ROOT_DOMAIN}`);
}

function resolveRoleQueryFromParams(params: {
  hostname?: string | null;
  hostRole?: HostRole;
  userRole?: PeranAdmin | null;
}): 'sales' | 'admin' | 'dev' | null {
  if (params.hostRole === 'sales') return 'sales';
  if (params.hostRole === 'admin') return 'admin';
  if (params.hostRole === 'developer') return 'dev';
  if (params.hostRole === 'official' || params.hostRole === 'login') return null;

  const cleanHost = (params.hostname ?? '').trim().toLowerCase().split(':')[0] ?? '';
  if (cleanHost === `dev.${DEFAULT_ROOT_DOMAIN}` || cleanHost === `www.dev.${DEFAULT_ROOT_DOMAIN}`) {
    return 'dev';
  }
  if (cleanHost === `admin.${DEFAULT_ROOT_DOMAIN}` || cleanHost === `www.admin.${DEFAULT_ROOT_DOMAIN}`) {
    return 'admin';
  }
  if (cleanHost === DEFAULT_ROOT_DOMAIN || cleanHost === `www.${DEFAULT_ROOT_DOMAIN}`) {
    return 'sales';
  }
  if (
    cleanHost === `official.${DEFAULT_ROOT_DOMAIN}` ||
    cleanHost === `www.official.${DEFAULT_ROOT_DOMAIN}` ||
    cleanHost === DEFAULT_LOGIN_HOST ||
    cleanHost === `www.${DEFAULT_LOGIN_HOST}`
  ) {
    return null;
  }

  if (params.userRole === 'sales') return 'sales';
  if (params.userRole === 'developer') return 'dev';
  if (params.userRole) return 'admin';
  return null;
}

export function resolveServerLogoutRedirectUrl(params: {
  hostname: string;
  hostRole?: HostRole;
  loginHostname?: string;
  salesHostname?: string;
  isConfiguredPortalHost: boolean;
  userRole?: PeranAdmin | null;
}): string {
  const cleanHost = (params.hostname ?? '').trim().toLowerCase().split(':')[0] ?? '';
  const cleanLoginHost = (params.loginHostname ?? DEFAULT_LOGIN_HOST)
    .trim()
    .toLowerCase()
    .split(':')[0] || DEFAULT_LOGIN_HOST;

  const roleQuery = resolveRoleQueryFromParams({
    hostname: cleanHost,
    hostRole: params.hostRole,
    userRole: params.userRole,
  });

  if (params.isConfiguredPortalHost || isGeoSalesDomainHost(cleanHost)) {
    return roleQuery
      ? `https://${cleanLoginHost}${UNIFIED_AUTH_PATH}?role=${roleQuery}`
      : `https://${cleanLoginHost}`;
  }

  return roleQuery ? `${UNIFIED_AUTH_PATH}?role=${roleQuery}` : UNIFIED_AUTH_PATH;
}

const ALLOWED_LOGOUT_ROLE_PARAMS = new Set(['sales', 'admin', 'dev']);

export function resolveClientLogoutUrl(
  currentHostname?: string | null,
  serverRedirectTo?: string | null,
): string {
  const host =
    (
      currentHostname ??
      (typeof window !== 'undefined' ? window.location.hostname : '')
    )
      .trim()
      .toLowerCase()
      .split(':')[0] ?? '';
  const candidate = (serverRedirectTo ?? '').trim();

  if (candidate.startsWith(UNIFIED_AUTH_PATH)) {
    try {
      const parsedLocal = new URL(candidate, 'http://internal.local');
      if (parsedLocal.pathname === UNIFIED_AUTH_PATH) {
        const role = parsedLocal.searchParams.get('role');
        if (role && ALLOWED_LOGOUT_ROLE_PARAMS.has(role)) {
          return `${UNIFIED_AUTH_PATH}?role=${role}`;
        }
        return UNIFIED_AUTH_PATH;
      }
    } catch {
      return UNIFIED_AUTH_PATH;
    }
  }

  if (candidate) {
    try {
      const parsed = new URL(candidate);
      const isAllowedTargetHost =
        isGeoSalesDomainHost(parsed.hostname) ||
        parsed.hostname.toLowerCase() === host;
      if (parsed.protocol === 'https:' && !parsed.hash && isAllowedTargetHost) {
        if (parsed.pathname === '/' && !parsed.search) {
          return parsed.origin;
        }
        if (parsed.pathname === UNIFIED_AUTH_PATH) {
          const role = parsed.searchParams.get('role');
          if (role && ALLOWED_LOGOUT_ROLE_PARAMS.has(role)) {
            return `${parsed.origin}${UNIFIED_AUTH_PATH}?role=${role}`;
          }
          if (!parsed.search) {
            return `${parsed.origin}${UNIFIED_AUTH_PATH}`;
          }
          return parsed.origin;
        }
      }
    } catch {
      // Abaikan URL tidak valid dan lanjutkan fallback aman
    }
  }

  if (isGeoSalesDomainHost(host)) {
    const roleQuery = resolveRoleQueryFromParams({ hostname: host });
    return roleQuery
      ? `https://${DEFAULT_LOGIN_HOST}${UNIFIED_AUTH_PATH}?role=${roleQuery}`
      : `https://${DEFAULT_LOGIN_HOST}`;
  }

  return UNIFIED_AUTH_PATH;
}
