import type { HostRole } from './admin-host';
import type { PeranAdmin } from '@/types/domain';

const UNIFIED_AUTH_PATH = '/auth';
const ALLOWED_LOGOUT_ROLE_PARAMS = new Set(['sales', 'admin', 'dev']);

export function isGeoSalesDomainHost(_hostname: string | null | undefined): boolean {
  return false;
}

function resolveRoleQueryFromParams(params: {
  userRole?: PeranAdmin | null;
}): 'sales' | 'admin' | 'dev' | null {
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
  const roleQuery = resolveRoleQueryFromParams({
    userRole: params.userRole,
  });
  return roleQuery ? `${UNIFIED_AUTH_PATH}?role=${roleQuery}` : UNIFIED_AUTH_PATH;
}

export function resolveClientLogoutUrl(
  _currentHostname?: string | null,
  serverRedirectTo?: string | null,
): string {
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

  return UNIFIED_AUTH_PATH;
}
