export {
  isCleanSalesRouteOrData,
  isRedirectableSalesPrefixPath,
  resolveAdminPortalPath,
  resolveCrossPortalUrl,
  resolveDeveloperPortalPath,
  resolvePortalHref,
  resolveSalesPortalPath,
  resolveSingleFetchHostMismatchRedirect,
  stripInternalRouterParamsFromSearch,
  normalizePortalPathForMatch,
} from './portal-paths';

export type HostRole =
  | 'official'
  | 'sales'
  | 'admin'
  | 'developer'
  | 'login'
  | 'other';

export interface AdminHostEvaluation {
  hostRole: HostRole;
  isAdminHost: boolean;
  isSalesHost: boolean;
  isDeveloperHost: boolean;
  isOfficialHost: boolean;
  isLoginHost: boolean;
  rewrittenUrl?: string;
  redirectUrl?: string;
  blockReasonStatus?: 404;
}

export function getConfiguredOfficialHostname(): string {
  return '';
}

export function getConfiguredSalesHostname(): string {
  return '';
}

export function getConfiguredAdminHostname(): string {
  return '';
}

export function getConfiguredDeveloperHostname(): string {
  return '';
}

export function getConfiguredLoginHostname(): string {
  return '';
}

export function isStrictAdminHostMode(): boolean {
  return false;
}

export function getAllowedEcosystemHostnames(): string[] {
  return [];
}

/**
 * Mode single-domain: cookie selalu bersifat host-only (mengembalikan null)
 * sehingga bekerja konsisten di semua domain, preview, dan localhost.
 */
export function resolveSharedCookieDomain(
  _hostname: string,
  _salesHostname?: string,
): string | null {
  return null;
}

/**
 * Mode single-domain berbasis slash path:
 * - /          -> situs publik
 * - /sales/*   -> portal sales lapangan
 * - /admin/*   -> portal admin / manajemen mitra
 * - /developer/* -> portal developer internal
 * - /auth      -> portal login terpusat
 */
export function evaluateAdminHostRequest(_params: {
  hostname: string;
  pathname: string;
  search?: string;
  method?: string;
  officialHostname?: string;
  salesHostname?: string;
  adminHostname?: string;
  developerHostname?: string;
  loginHostname?: string;
  strictHostEnforced?: boolean;
}): AdminHostEvaluation {
  return {
    hostRole: 'other',
    isAdminHost: false,
    isSalesHost: false,
    isDeveloperHost: false,
    isOfficialHost: false,
    isLoginHost: false,
  };
}
