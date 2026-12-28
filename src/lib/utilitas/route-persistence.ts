/**
 * Utilitas penyimpanan rute terakhir dalam satu sesi tab/iframe agar refresh
 * browser memuat kembali halaman terakhir alih-alih kembali ke beranda (/).
 */

export const SESSION_LAST_ROUTE_KEY = 'gmg_last_route_v1';

const NON_PERSISTABLE_PREFIXES = [
  '/api/',
  '/_dev/',
  '/assets/',
  '/build/',
  '/gambar/',
  '/__manifest',
  '/_root',
];

const NON_PERSISTABLE_EXACT = new Set([
  '/sitemap.xml',
  '/robots.txt',
  '/favicon.ico',
  '/error',
]);

const STATIC_EXT_RE = /\.(?:js|mjs|cjs|css|map|png|jpg|jpeg|webp|gif|svg|ico|woff2?|ttf|eot|json|xml|txt|data)$/i;

export function normalizePersistableRoute(
  pathname: string,
  search = '',
  hash = '',
): string | null {
  const cleanPath = (pathname || '').trim();
  if (!cleanPath.startsWith('/') || cleanPath.startsWith('//')) {
    return null;
  }
  if (NON_PERSISTABLE_EXACT.has(cleanPath)) {
    return null;
  }
  if (NON_PERSISTABLE_PREFIXES.some((prefix) => cleanPath.startsWith(prefix))) {
    return null;
  }
  if (STATIC_EXT_RE.test(cleanPath)) {
    return null;
  }

  let cleanSearch = '';
  if (search) {
    const raw = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(raw);
    params.delete('_routes');
    params.delete('_data');
    params.delete('bypass');
    params.delete('auth');
    params.delete('target');
    params.delete('identifier');
    params.delete('email');
    params.delete('password');
    params.delete('kata_sandi');
    params.delete('pwd');
    params.delete('token');
    params.delete('sessionToken');
    params.delete('username');
    const serialized = params.toString();
    cleanSearch = serialized ? `?${serialized}` : '';
  }

  const cleanHash = hash && hash.startsWith('#') ? hash : '';
  return `${cleanPath}${cleanSearch}${cleanHash}`;
}

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin SecurityError berarti aplikasi berjalan di dalam iframe
    return true;
  }
}

export function shouldRestoreSavedRouteOnBoot(params: {
  currentRoute: string;
  savedRoute: string | null;
  isInIframe: boolean;
  explicitHomeNavigation?: boolean;
}): string | null {
  if (!params.isInIframe) return null;
  if (params.explicitHomeNavigation) return null;
  if (params.currentRoute !== '/') return null;
  if (!params.savedRoute || params.savedRoute === '/') return null;

  try {
    const parsed = new URL(params.savedRoute, 'https://gmg.local');
    const normalized = normalizePersistableRoute(
      parsed.pathname,
      parsed.search,
      parsed.hash,
    );
    if (!normalized || normalized === '/') return null;
    return normalized;
  } catch {
    return null;
  }
}

export function saveAppRoute(
  pathname: string,
  search = '',
  hash = '',
): void {
  if (typeof window === 'undefined') return;
  const cleanPath = pathname.trim();
  if (cleanPath === '/auth' || cleanPath === '/login') {
    return;
  }
  if (cleanPath === '/admin' && search) {
    const raw = search.startsWith('?') ? search.slice(1) : search;
    if (new URLSearchParams(raw).get('auth') === 'login') {
      return;
    }
  }
  const normalized = normalizePersistableRoute(pathname, search, hash);
  if (!normalized) return;
  try {
    window.sessionStorage.setItem(SESSION_LAST_ROUTE_KEY, normalized);
  } catch {
    // Abaikan jika sessionStorage dibatasi
  }
}

export function readSavedAppRoute(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_LAST_ROUTE_KEY);
    if (!raw) return null;
    const parsed = new URL(raw, 'https://gmg.local');
    return normalizePersistableRoute(
      parsed.pathname,
      parsed.search,
      parsed.hash,
    );
  } catch {
    return null;
  }
}

export function clearSavedAppRoute(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_LAST_ROUTE_KEY);
  } catch {
    // Abaikan jika sessionStorage dibatasi
  }
}
