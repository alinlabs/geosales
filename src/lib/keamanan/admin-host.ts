import {
  isCleanSalesRouteOrData,
  isRedirectableSalesPrefixPath,
  resolveSalesPortalPath,
  resolveSingleFetchHostMismatchRedirect,
  stripInternalRouterParamsFromSearch,
} from './portal-paths';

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

function extractHostname(raw: string | undefined, fallback: string): string {
  const clean = (raw ?? '').trim();
  if (!clean) return fallback;
  try {
    return new URL(clean).hostname.toLowerCase();
  } catch {
    return (clean.split('/')[0]?.split(':')[0] ?? fallback).toLowerCase();
  }
}

export function getConfiguredOfficialHostname(): string {
  const raw =
    typeof process !== 'undefined'
      ? process.env?.OFFICIAL_SITE_URL?.trim() || process.env?.SITE_URL?.trim()
      : undefined;
  return extractHostname(raw, 'official.geosales.my.id');
}

export function getConfiguredSalesHostname(): string {
  const raw =
    typeof process !== 'undefined'
      ? process.env?.SALES_SITE_URL?.trim()
      : undefined;
  return extractHostname(raw, 'geosales.my.id');
}

export function getConfiguredAdminHostname(): string {
  const raw =
    typeof process !== 'undefined'
      ? process.env?.ADMIN_SITE_URL?.trim()
      : undefined;
  return extractHostname(raw, 'admin.geosales.my.id');
}

export function getConfiguredDeveloperHostname(): string {
  const raw =
    typeof process !== 'undefined'
      ? process.env?.DEV_SITE_URL?.trim()
      : undefined;
  return extractHostname(raw, 'dev.geosales.my.id');
}

export function getConfiguredLoginHostname(): string {
  const raw =
    typeof process !== 'undefined'
      ? process.env?.LOGIN_SITE_URL?.trim()
      : undefined;
  return extractHostname(raw, 'login.geosales.my.id');
}

export function isStrictAdminHostMode(): boolean {
  return (
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV === 'production' &&
    process.env?.REQUIRE_ADMIN_HOST_IN_PROD === 'true'
  );
}

const DISALLOWED_COOKIE_SUFFIXES = [
  '.vercel.app',
  '.run.app',
  '.netlify.app',
  '.pages.dev',
  '.workers.dev',
  '.web.app',
  '.firebaseapp.com',
  '.localhost',
];

const MULTI_LABEL_PUBLIC_SUFFIXES = new Set([
  'my.id',
  'co.id',
  'ac.id',
  'go.id',
  'or.id',
  'web.id',
  'net.id',
  'sch.id',
  'mil.id',
  'desa.id',
  'biz.id',
  'co.uk',
  'org.uk',
  'ac.uk',
  'com.au',
  'net.au',
  'co.jp',
  'com.sg',
  'com.my',
]);

function isIpOrLocalhost(host: string): boolean {
  if (!host || host === 'localhost' || host.endsWith('.localhost')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  if (host.includes(':')) return true;
  return false;
}

function isDisallowedSharedSuffix(domain: string): boolean {
  const clean = domain.replace(/^\.+/, '').toLowerCase();
  if (!clean || !clean.includes('.')) return true;
  if (MULTI_LABEL_PUBLIC_SUFFIXES.has(clean)) return true;
  return DISALLOWED_COOKIE_SUFFIXES.some(
    (s) => clean === s.slice(1) || clean.endsWith(s),
  );
}

function findCommonRegistrableDomain(hostA: string, hostB: string): string | null {
  const partsA = hostA.split('.').filter(Boolean);
  const partsB = hostB.split('.').filter(Boolean);
  const common: string[] = [];
  let i = partsA.length - 1;
  let j = partsB.length - 1;
  while (i >= 0 && j >= 0 && partsA[i] === partsB[j]) {
    common.unshift(partsA[i]!);
    i -= 1;
    j -= 1;
  }
  if (common.length < 2) return null;
  const candidate = common.join('.');
  if (isDisallowedSharedSuffix(candidate)) return null;
  return candidate;
}

export function getAllowedEcosystemHostnames(): string[] {
  const hosts = new Set<string>();
  for (const h of [
    getConfiguredOfficialHostname(),
    getConfiguredSalesHostname(),
    getConfiguredAdminHostname(),
    getConfiguredDeveloperHostname(),
    getConfiguredLoginHostname(),
  ]) {
    const clean = h.trim().toLowerCase();
    if (!clean) continue;
    hosts.add(clean);
    if (!clean.startsWith('www.')) {
      hosts.add(`www.${clean}`);
    }
  }
  return Array.from(hosts);
}

/**
 * Mengembalikan domain cookie bersama (mis. `.geosales.my.id` atau `.domainanda.com`)
 * agar sesi login lintas subdomain langsung terbaca pada domain kustom maupun Vercel.
 * Pada localhost, IP, `.vercel.app`, atau `.run.app` mengembalikan null (host-only cookie).
 */
export function resolveSharedCookieDomain(
  hostname: string,
  salesHostname?: string,
): string | null {
  const cleanHost = (hostname.split(':')[0] ?? '').trim().toLowerCase();
  if (isIpOrLocalhost(cleanHost)) return null;
  if (
    DISALLOWED_COOKIE_SUFFIXES.some(
      (s) => cleanHost === s.slice(1) || cleanHost.endsWith(s),
    )
  ) {
    return null;
  }

  const explicitEnvDomain =
    typeof process !== 'undefined'
      ? process.env?.COOKIE_DOMAIN?.trim().toLowerCase()
      : '';
  if (explicitEnvDomain) {
    const normalized = explicitEnvDomain.startsWith('.')
      ? explicitEnvDomain.slice(1)
      : explicitEnvDomain;
    if (
      !isDisallowedSharedSuffix(normalized) &&
      (cleanHost === normalized || cleanHost.endsWith(`.${normalized}`))
    ) {
      return `.${normalized}`;
    }
  }

  const baseDomain = (salesHostname ?? getConfiguredSalesHostname())
    .trim()
    .toLowerCase();
  if (!baseDomain || isIpOrLocalhost(baseDomain)) return null;

  // Mendukung subdomain saudara pada custom domain (mis. sales.contoh.co.id & admin.contoh.co.id -> .contoh.co.id)
  const ecosystemHosts = [
    baseDomain,
    getConfiguredOfficialHostname(),
    getConfiguredAdminHostname(),
    getConfiguredDeveloperHostname(),
    getConfiguredLoginHostname(),
  ];
  const matchesConfigured = ecosystemHosts.some(
    (h) => cleanHost === h || cleanHost === `www.${h}`,
  );
  if (matchesConfigured) {
    let bestShared: string | null = null;
    for (const h of ecosystemHosts) {
      if (!h || h === baseDomain || isIpOrLocalhost(h)) continue;
      const shared = findCommonRegistrableDomain(h, baseDomain);
      if (shared && (cleanHost === shared || cleanHost.endsWith(`.${shared}`))) {
        if (!bestShared || shared.length < bestShared.length) {
          bestShared = shared;
        }
      }
    }
    if (bestShared) return `.${bestShared}`;
  }

  if (cleanHost === baseDomain || cleanHost.endsWith(`.${baseDomain}`)) {
    if (isDisallowedSharedSuffix(baseDomain)) return null;
    return `.${baseDomain}`;
  }

  return null;
}

function isSharedPassthroughPath(pathname: string): boolean {
  return (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/build/') ||
    pathname.startsWith('/code/') ||
    pathname.startsWith('/gambar/') ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/.well-known/') ||
    pathname.startsWith('/_root') ||
    pathname.startsWith('/__manifest') ||
    pathname === '/_.data' ||
    pathname === '/error' ||
    pathname === '/error.data' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname === '/favicon.ico' ||
    pathname === '/favicon.png' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/apple-touch-icon-precomposed.png' ||
    pathname === '/offline.html' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname === '/admin/manifest.webmanifest' ||
    pathname === '/admin/sw.js' ||
    pathname === '/sales/manifest.webmanifest' ||
    pathname === '/sales/sw.js' ||
    pathname === '/developer/manifest.webmanifest' ||
    pathname === '/developer/sw.js' ||
    pathname === '/pwa-192x192.png' ||
    pathname === '/pwa-512x512.png' ||
    pathname === '/pwa-maskable-512x512.png'
  );
}

/**
 * Mengatur host-aware routing untuk 5 domain Geo Mitra Sales:
 * - official.geosales.my.id -> situs profil & katalog PT Galaksi Mitra Gemilang (brand Geo Mitra Sales)
 * - geosales.my.id          -> web app tim sales lapangan (/)
 * - admin.geosales.my.id    -> portal admin / manajemen mitra (/admin)
 * - dev.geosales.my.id      -> portal developer internal Geo Mitra Sales (/developer)
 * - login.geosales.my.id    -> portal autentikasi terpusat (/, /auth?role=sales|admin|dev)
 */

function buildLoginSubdomainRedirectUrl(
  loginHost: string,
  defaultRole: 'sales' | 'admin' | 'dev',
  search: string,
): string {
  const incomingParams = new URLSearchParams(
    search.startsWith('?') ? search.slice(1) : search,
  );
  const rawRole = (
    incomingParams.get('role') ||
    incomingParams.get('auth') ||
    ''
  )
    .trim()
    .toLowerCase();
  const roleParam =
    rawRole === 'sales'
      ? 'sales'
      : rawRole === 'admin' || rawRole === 'management'
        ? 'admin'
        : rawRole === 'dev' || rawRole === 'developer'
          ? 'dev'
          : defaultRole;
  const nextParams = new URLSearchParams({ role: roleParam });
  const rawTarget = (incomingParams.get('target') ?? '').trim();
  const isSafeTarget =
    rawTarget &&
    !rawTarget.startsWith('//') &&
    !/%40/i.test(rawTarget) &&
    !/[?&](?:identifier|email|password|kata_sandi|pwd|token|sessionToken|username)=/i.test(
      rawTarget,
    ) &&
    (rawTarget.startsWith('/admin') ||
      rawTarget.startsWith('/sales') ||
      rawTarget.startsWith('/developer')) &&
    !/\.[a-z0-9]{1,8}($|[?#])/i.test(rawTarget);
  if (isSafeTarget) {
    nextParams.set('target', rawTarget);
  }
  return `https://${loginHost}/auth?${nextParams.toString()}`;
}

export function evaluateAdminHostRequest(params: {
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
  const hostname = params.hostname.split(':')[0]?.toLowerCase() ?? '';
  const officialHost = (
    params.officialHostname ?? getConfiguredOfficialHostname()
  ).toLowerCase();
  const salesHost = (
    params.salesHostname ?? getConfiguredSalesHostname()
  ).toLowerCase();
  const adminHost = (
    params.adminHostname ?? getConfiguredAdminHostname()
  ).toLowerCase();
  const devHost = (
    params.developerHostname ?? getConfiguredDeveloperHostname()
  ).toLowerCase();
  const loginHost = (
    params.loginHostname ?? getConfiguredLoginHostname()
  ).toLowerCase();
  const strict = params.strictHostEnforced ?? isStrictAdminHostMode();
  const search = params.search ?? '';
  const pathname = params.pathname || '/';

  const isLoginHost = Boolean(
    loginHost && (hostname === loginHost || hostname === `www.${loginHost}`),
  );
  const isDeveloperHost = Boolean(
    devHost &&
      !isLoginHost &&
      (hostname === devHost || hostname === `www.${devHost}`),
  );
  const isAdminHost = Boolean(
    adminHost &&
      !isLoginHost &&
      !isDeveloperHost &&
      (hostname === adminHost || hostname === `www.${adminHost}`),
  );
  const isSalesHost = Boolean(
    salesHost &&
      !isLoginHost &&
      !isDeveloperHost &&
      !isAdminHost &&
      (hostname === salesHost || hostname === `www.${salesHost}`),
  );
  const isOfficialHost = Boolean(
    officialHost &&
      !isLoginHost &&
      !isDeveloperHost &&
      !isAdminHost &&
      !isSalesHost &&
      (hostname === officialHost || hostname === `www.${officialHost}`),
  );

  const method = (params.method ?? 'GET').toUpperCase();
  const isSafeNavMethod = method === 'GET' || method === 'HEAD';

  // -1) Domain Autentikasi Terpusat: login.geosales.my.id
  if (isLoginHost) {
    if (pathname === '/' || pathname === '') {
      return {
        hostRole: 'login',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: true,
        rewrittenUrl: `/auth${search}`,
      };
    }
    if (
      pathname === '/auth' ||
      pathname === '/auth.data' ||
      pathname === '/login' ||
      pathname === '/login.data' ||
      isSharedPassthroughPath(pathname)
    ) {
      return {
        hostRole: 'login',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: true,
      };
    }
    if (
      strict &&
      (pathname.startsWith('/admin') ||
        pathname.startsWith('/sales') ||
        pathname.startsWith('/developer'))
    ) {
      return {
        hostRole: 'login',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: true,
        blockReasonStatus: 404,
      };
    }
    return {
      hostRole: 'login',
      isAdminHost: false,
      isSalesHost: false,
      isDeveloperHost: false,
      isOfficialHost: false,
      isLoginHost: true,
    };
  }

  // 0) Domain Developer Internal GMS: dev.geosales.my.id
  if (isDeveloperHost) {
    if (pathname === '/' || pathname === '') {
      return {
        hostRole: 'developer',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: true,
        isOfficialHost: false,
        isLoginHost: false,
        rewrittenUrl: `/developer${search}`,
      };
    }
    if (pathname === '/login' || pathname === '/auth') {
      return {
        hostRole: 'developer',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: true,
        isOfficialHost: false,
        isLoginHost: false,
        redirectUrl: buildLoginSubdomainRedirectUrl(loginHost, 'dev', search),
      };
    }
    if (pathname === '/login.data' || pathname === '/auth.data') {
      return {
        hostRole: 'developer',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: true,
        isOfficialHost: false,
        isLoginHost: false,
      };
    }
    if (
      !pathname.startsWith('/developer') &&
      !pathname.startsWith('/admin') &&
      !pathname.startsWith('/sales') &&
      !isSharedPassthroughPath(pathname)
    ) {
      return {
        hostRole: 'developer',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: true,
        isOfficialHost: false,
        isLoginHost: false,
        rewrittenUrl: `/developer${pathname}${search}`,
      };
    }
    return {
      hostRole: 'developer',
      isAdminHost: false,
      isSalesHost: false,
      isDeveloperHost: true,
      isOfficialHost: false,
      isLoginHost: false,
    };
  }

  // 1) Domain Admin / Manajemen: admin.geosales.my.id
  if (isAdminHost) {
    if (strict && pathname.startsWith('/developer')) {
      return {
        hostRole: 'admin',
        isAdminHost: true,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        blockReasonStatus: 404,
      };
    }
    if (pathname === '/' || pathname === '') {
      return {
        hostRole: 'admin',
        isAdminHost: true,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        rewrittenUrl: `/admin${search}`,
      };
    }
    if (pathname === '/login' || pathname === '/auth') {
      return {
        hostRole: 'admin',
        isAdminHost: true,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        redirectUrl: buildLoginSubdomainRedirectUrl(loginHost, 'admin', search),
      };
    }
    if (pathname === '/login.data' || pathname === '/auth.data') {
      return {
        hostRole: 'admin',
        isAdminHost: true,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
      };
    }
    if (
      !pathname.startsWith('/admin') &&
      !pathname.startsWith('/sales') &&
      !isSharedPassthroughPath(pathname)
    ) {
      return {
        hostRole: 'admin',
        isAdminHost: true,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        rewrittenUrl: `/admin${pathname}${search}`,
      };
    }
    return {
      hostRole: 'admin',
      isAdminHost: true,
      isSalesHost: false,
      isDeveloperHost: false,
      isOfficialHost: false,
      isLoginHost: false,
    };
  }

  // 2) Domain Utama Sales: geosales.my.id
  if (isSalesHost) {
    if (pathname === '/' || pathname === '') {
      return {
        hostRole: 'sales',
        isAdminHost: false,
        isSalesHost: true,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        rewrittenUrl: `/sales${search}`,
      };
    }
    if ((pathname === '/login' || pathname === '/auth') && isSafeNavMethod) {
      return {
        hostRole: 'sales',
        isAdminHost: false,
        isSalesHost: true,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        redirectUrl: buildLoginSubdomainRedirectUrl(loginHost, 'sales', search),
      };
    }
    if (pathname === '/login.data' || pathname === '/auth.data') {
      return {
        hostRole: 'sales',
        isAdminHost: false,
        isSalesHost: true,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
      };
    }
    if (isSharedPassthroughPath(pathname)) {
      return {
        hostRole: 'sales',
        isAdminHost: false,
        isSalesHost: true,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
      };
    }
    // Arahkan akses langsung /sales atau /sales/subrute ke URL bersih (/, /presensi, /rute, dll.)
    if (isSafeNavMethod && isRedirectableSalesPrefixPath(pathname)) {
      const cleanPath = resolveSalesPortalPath(pathname, 'sales');
      const cleanRedirectSearch = stripInternalRouterParamsFromSearch(search);
      return {
        hostRole: 'sales',
        isAdminHost: false,
        isSalesHost: true,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        redirectUrl: `${cleanPath}${cleanRedirectSearch}`,
      };
    }
    if (pathname.startsWith('/sales')) {
      return {
        hostRole: 'sales',
        isAdminHost: false,
        isSalesHost: true,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
      };
    }
    // Sub-rute bersih untuk sales (termasuk .data single-fetch): /presensi, /rute, /klien, /penawaran, /pengaturan
    if (isCleanSalesRouteOrData(pathname)) {
      return {
        hostRole: 'sales',
        isAdminHost: false,
        isSalesHost: true,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        rewrittenUrl: `/sales${pathname}${search}`,
      };
    }
    if (
      strict &&
      (pathname.startsWith('/admin') || pathname.startsWith('/developer'))
    ) {
      return {
        hostRole: 'sales',
        isAdminHost: false,
        isSalesHost: true,
        isDeveloperHost: false,
        isOfficialHost: false,
        isLoginHost: false,
        blockReasonStatus: 404,
      };
    }
    return {
      hostRole: 'sales',
      isAdminHost: false,
      isSalesHost: true,
      isDeveloperHost: false,
      isOfficialHost: false,
      isLoginHost: false,
    };
  }

  // 3) Domain Publik Resmi: official.geosales.my.id
  if (isOfficialHost) {
    if ((pathname === '/login' || pathname === '/auth') && isSafeNavMethod) {
      return {
        hostRole: 'official',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: true,
        isLoginHost: false,
        redirectUrl: `https://${loginHost}`,
      };
    }
    if (
      strict &&
      (pathname.startsWith('/admin') ||
        pathname.startsWith('/sales') ||
        pathname.startsWith('/developer'))
    ) {
      return {
        hostRole: 'official',
        isAdminHost: false,
        isSalesHost: false,
        isDeveloperHost: false,
        isOfficialHost: true,
        isLoginHost: false,
        blockReasonStatus: 404,
      };
    }
    return {
      hostRole: 'official',
      isAdminHost: false,
      isSalesHost: false,
      isDeveloperHost: false,
      isOfficialHost: true,
      isLoginHost: false,
    };
  }

  // 4) Mode ketat pada host lain (selain official/sales/admin/dev/login)
  if (
    strict &&
    (pathname.startsWith('/admin') || pathname.startsWith('/developer'))
  ) {
    return {
      hostRole: 'other',
      isAdminHost: false,
      isSalesHost: false,
      isDeveloperHost: false,
      isOfficialHost: false,
      isLoginHost: false,
      blockReasonStatus: 404,
    };
  }

  return {
    hostRole: 'other',
    isAdminHost: false,
    isSalesHost: false,
    isDeveloperHost: false,
    isOfficialHost: false,
    isLoginHost: false,
  };
}
