import type { HostRole } from './admin-host';

export const CLEAN_SALES_ROUTES = [
  '/presensi',
  '/rute',
  '/klien',
  '/penawaran',
  '/pengaturan',
] as const;

export function stripInternalRouterParamsFromSearch(search: string): string {
  if (!search) return '';
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  params.delete('_routes');
  params.delete('_data');
  const cleaned = params.toString();
  return cleaned ? `?${cleaned}` : '';
}

export function resolveSalesPortalPath(
  path: string,
  _hostRole?: HostRole,
): string {
  return path.trim() || '/';
}

export function resolveAdminPortalPath(
  path: string,
  _hostRole?: HostRole,
): string {
  return path.trim() || '/';
}

export function resolveDeveloperPortalPath(
  path: string,
  _hostRole?: HostRole,
): string {
  return path.trim() || '/';
}

export function resolvePortalHref(
  path: string,
  _hostRole?: HostRole,
): string {
  return path.trim() || '/';
}

export function normalizePortalPathForMatch(
  pathname: string,
  _hostRole?: HostRole,
): string {
  return (pathname || '/').replace(/\/+$/, '') || '/';
}

export function isCleanSalesRouteOrData(_pathname: string): boolean {
  return false;
}

export function isRedirectableSalesPrefixPath(_pathname: string): boolean {
  return false;
}

export function resolveCrossPortalUrl(
  target: 'official' | 'sales' | 'admin' | 'developer' | 'login',
  _currentHostRole?: HostRole,
  subpath = '',
): { href: string; external: boolean } {
  const normalizedSub = subpath
    ? subpath.startsWith('/')
      ? subpath
      : `/${subpath}`
    : '';
  const localPrefix =
    target === 'official'
      ? ''
      : target === 'login'
        ? '/auth'
        : `/${target}`;

  return {
    href: `${localPrefix}${normalizedSub}` || '/',
    external: false,
  };
}

export function resolveSingleFetchHostMismatchRedirect(_params: {
  hostRole: HostRole;
  pathname: string;
  search?: string;
  rewrittenUrl?: string;
}): string | null {
  return null;
}
