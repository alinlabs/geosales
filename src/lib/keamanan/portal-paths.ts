import type { HostRole } from './admin-host';

export const CLEAN_SALES_ROUTES = [
  '/presensi',
  '/rute',
  '/klien',
  '/penawaran',
  '/pengaturan',
] as const;

const KNOWN_CROSS_PORTAL_HOSTS: Record<
  'official' | 'sales' | 'admin' | 'developer' | 'login',
  string
> = {
  official: 'official.geosales.my.id',
  sales: 'geosales.my.id',
  admin: 'admin.geosales.my.id',
  developer: 'dev.geosales.my.id',
  login: 'login.geosales.my.id',
};

const ENV_PORTAL_URL_KEYS: Record<
  'official' | 'sales' | 'admin' | 'developer' | 'login',
  string
> = {
  official: 'OFFICIAL_SITE_URL',
  sales: 'SALES_SITE_URL',
  admin: 'ADMIN_SITE_URL',
  developer: 'DEV_SITE_URL',
  login: 'LOGIN_SITE_URL',
};

function readConfiguredPortalHost(
  target: 'official' | 'sales' | 'admin' | 'developer' | 'login',
): string {
  const envKey = ENV_PORTAL_URL_KEYS[target];
  const raw =
    typeof process !== 'undefined' ? process.env?.[envKey]?.trim() : undefined;
  const fallback = KNOWN_CROSS_PORTAL_HOSTS[target];
  if (!raw) return fallback;
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return (raw.split('/')[0]?.split(':')[0] ?? fallback).toLowerCase();
  }
}

export function stripInternalRouterParamsFromSearch(search: string): string {
  if (!search) return '';
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  params.delete('_routes');
  params.delete('_data');
  const cleaned = params.toString();
  return cleaned ? `?${cleaned}` : '';
}

function stripPortalPrefix(path: string, prefix: string): string {
  const clean = path.trim() || '/';
  if (clean === prefix || clean === `${prefix}/`) return '/';
  if (clean.startsWith(`${prefix}?`)) return `/${clean.slice(prefix.length)}`;
  if (clean.startsWith(`${prefix}/`)) {
    return clean.slice(prefix.length) || '/';
  }
  return clean;
}

export function resolveSalesPortalPath(
  path: string,
  hostRole?: HostRole,
): string {
  const clean = path.trim() || '/';
  if (hostRole !== 'sales') return clean;
  return stripPortalPrefix(clean, '/sales');
}

export function resolveAdminPortalPath(
  path: string,
  hostRole?: HostRole,
): string {
  const clean = path.trim() || '/';
  if (hostRole !== 'admin') return clean;
  return stripPortalPrefix(clean, '/admin');
}

export function resolveDeveloperPortalPath(
  path: string,
  hostRole?: HostRole,
): string {
  const clean = path.trim() || '/';
  if (hostRole !== 'developer') return clean;
  return stripPortalPrefix(clean, '/developer');
}

export function resolvePortalHref(
  path: string,
  hostRole?: HostRole,
): string {
  const clean = path.trim() || '/';
  if (!clean.startsWith('/')) return clean;
  if (hostRole === 'sales' && (clean === '/sales' || clean.startsWith('/sales/') || clean.startsWith('/sales?'))) {
    return resolveSalesPortalPath(clean, hostRole);
  }
  if (hostRole === 'admin' && (clean === '/admin' || clean.startsWith('/admin/') || clean.startsWith('/admin?'))) {
    return resolveAdminPortalPath(clean, hostRole);
  }
  if (hostRole === 'developer' && (clean === '/developer' || clean.startsWith('/developer/') || clean.startsWith('/developer?'))) {
    return resolveDeveloperPortalPath(clean, hostRole);
  }
  return clean;
}

export function normalizePortalPathForMatch(
  pathname: string,
  hostRole?: HostRole,
): string {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (hostRole === 'sales') {
    if (clean === '/') return '/sales';
    if (CLEAN_SALES_ROUTES.some((p) => clean === p || clean.startsWith(`${p}/`))) {
      return `/sales${clean}`;
    }
  }
  if (hostRole === 'admin') {
    if (clean === '/') return '/admin';
    if (
      !clean.startsWith('/admin') &&
      !clean.startsWith('/sales') &&
      !clean.startsWith('/developer') &&
      !clean.startsWith('/api/') &&
      clean !== '/auth' &&
      clean !== '/login' &&
      clean !== '/error'
    ) {
      return `/admin${clean}`;
    }
  }
  if (hostRole === 'developer') {
    if (clean === '/') return '/developer';
    if (
      !clean.startsWith('/developer') &&
      !clean.startsWith('/admin') &&
      !clean.startsWith('/sales') &&
      !clean.startsWith('/api/') &&
      clean !== '/auth' &&
      clean !== '/login' &&
      clean !== '/error'
    ) {
      return `/developer${clean}`;
    }
  }
  return clean;
}

export function isCleanSalesRouteOrData(pathname: string): boolean {
  return CLEAN_SALES_ROUTES.some(
    (prefix) =>
      pathname === prefix ||
      pathname.startsWith(`${prefix}/`) ||
      pathname === `${prefix}.data`,
  );
}

export function isRedirectableSalesPrefixPath(pathname: string): boolean {
  if (pathname.endsWith('.data')) return false;
  if (pathname === '/sales' || pathname === '/sales/') return true;
  return CLEAN_SALES_ROUTES.some(
    (prefix) =>
      pathname === `/sales${prefix}` ||
      pathname.startsWith(`/sales${prefix}/`),
  );
}

export function resolveCrossPortalUrl(
  target: 'official' | 'sales' | 'admin' | 'developer' | 'login',
  currentHostRole?: HostRole,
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

  if (
    !currentHostRole ||
    currentHostRole === 'other'
  ) {
    return {
      href: `${localPrefix}${normalizedSub}` || '/',
      external: false,
    };
  }

  if (currentHostRole === target) {
    if (target === 'official') {
      return { href: normalizedSub || '/', external: false };
    }
    return { href: normalizedSub || '/', external: false };
  }

  const host = readConfiguredPortalHost(target);
  return {
    href: `https://${host}${normalizedSub}`,
    external: true,
  };
}

export function resolveSingleFetchHostMismatchRedirect(params: {
  hostRole: HostRole;
  pathname: string;
  search?: string;
  rewrittenUrl?: string;
}): string | null {
  if (
    params.hostRole === 'official' ||
    params.hostRole === 'other' ||
    !params.pathname.endsWith('.data')
  ) {
    return null;
  }

  const rawSearch = (params.search ?? '').startsWith('?')
    ? (params.search ?? '').slice(1)
    : (params.search ?? '');
  const searchParams = new URLSearchParams(rawSearch);
  const rawRoutes = searchParams.get('_routes') ?? '';
  if (!rawRoutes) return null;

  const requestedRouteIds = rawRoutes
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (requestedRouteIds.length === 0) return null;

  const cleanSearch = stripInternalRouterParamsFromSearch(params.search ?? '');
  const basePath =
    params.pathname === '/_.data'
      ? '/'
      : params.pathname.slice(0, -'.data'.length) || '/';

  const requestsPublicHome = requestedRouteIds.includes(
    'pages/public/beranda/route',
  );
  const requestsNotFound = requestedRouteIds.includes(
    'pages/error/not-found.route',
  );

  if (
    requestsPublicHome &&
    (params.pathname === '/_.data' ||
      params.pathname === '/sales.data' ||
      params.pathname === '/admin.data' ||
      params.pathname === '/developer.data' ||
      params.pathname === '/auth.data')
  ) {
    return `${basePath === '/sales' || basePath === '/admin' || basePath === '/developer' || basePath === '/auth' ? '/' : basePath}${cleanSearch}`;
  }

  if (
    params.hostRole === 'sales' &&
    params.pathname === '/_.data' &&
    requestedRouteIds.includes('pages/sales/dashboard/route')
  ) {
    return `/${cleanSearch}`;
  }
  if (
    params.hostRole === 'admin' &&
    params.pathname === '/_.data' &&
    requestedRouteIds.includes('pages/admin/dashboard/route')
  ) {
    return `/${cleanSearch}`;
  }
  if (
    params.hostRole === 'developer' &&
    params.pathname === '/_.data' &&
    requestedRouteIds.includes('pages/developer/dashboard/route')
  ) {
    return `/${cleanSearch}`;
  }
  if (
    params.hostRole === 'login' &&
    params.pathname === '/_.data' &&
    (requestedRouteIds.includes('pages/auth/login/route') ||
      requestedRouteIds.includes('routes/auth'))
  ) {
    return `/${cleanSearch}`;
  }

  if (requestsNotFound && params.rewrittenUrl) {
    return `${basePath}${cleanSearch}`;
  }

  return null;
}
