export type PwaAppKey = 'public' | 'admin' | 'developer' | 'sales';
export type PwaHostRole =
  | 'official'
  | 'sales'
  | 'admin'
  | 'developer'
  | 'login'
  | 'other';

export interface PwaIconSpec {
  src: string;
  sizes: '192x192' | '512x512';
  type: 'image/png';
  purpose: 'any' | 'maskable';
}

export interface PwaAppConfig {
  key: PwaAppKey;
  id: string;
  name: string;
  shortName: string;
  description: string;
  startUrl: string;
  scope: string;
  manifestUrl: string;
  swUrl: string;
  swScope: string;
  themeColor: string;
  backgroundColor: string;
  favicon: string;
  appleTouchIcon: string;
  installLabel: string;
  installSubtitle: string;
  icons: readonly PwaIconSpec[];
}

export const PWA_APP_CONFIGS: Record<PwaAppKey, PwaAppConfig> = {
  public: {
    key: 'public',
    id: '/',
    name: 'Geo Mitra Sales',
    shortName: 'GeoMitra',
    description:
      'Geo Mitra Sales — ekosistem sales lapangan, manajemen terpadu, dan solusi IT & RuangKarya oleh PT Galaksi Mitra Gemilang (GMG).',
    startUrl: '/',
    scope: '/',
    manifestUrl: '/manifest.webmanifest',
    swUrl: '/sw.js',
    swScope: '/',
    themeColor: '#dc0003',
    backgroundColor: '#ffffff',
    favicon: '/gambar/logo/official.ico',
    appleTouchIcon: '/icons/public-apple-touch-icon.png',
    installLabel: 'Install Aplikasi',
    installSubtitle:
      'Pasang situs resmi Geo Mitra Sales di perangkat Anda untuk akses cepat.',
    icons: [
      {
        src: '/icons/public-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/public-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/public-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },
  admin: {
    key: 'admin',
    id: '/admin',
    name: 'Geo Mitra Sales Admin',
    shortName: 'GMS Admin',
    description:
      'Portal manajemen internal Geo Mitra Sales (PT Galaksi Mitra Gemilang) untuk operasional, keuangan, dokumen, database mitra, dan CMS.',
    startUrl: '/admin',
    scope: '/admin',
    manifestUrl: '/admin/manifest.webmanifest',
    swUrl: '/admin/sw.js',
    swScope: '/admin',
    themeColor: '#dc0003',
    backgroundColor: '#ffffff',
    favicon: '/gambar/logo/official.ico',
    appleTouchIcon: '/icons/admin-apple-touch-icon.png',
    installLabel: 'Install Manajemen',
    installSubtitle:
      'Pasang aplikasi Geo Mitra Sales Admin sebagai jendela mandiri di perangkat ini.',
    icons: [
      {
        src: '/icons/admin-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/admin-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/admin-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },
  developer: {
    key: 'developer',
    id: '/developer',
    name: 'Geo Mitra Sales Developer',
    shortName: 'GMS Dev',
    description:
      'Portal developer internal Geo Mitra Sales (PT Galaksi Mitra Gemilang) untuk pemantauan traffic, log request, kontrol domain, dan status layanan.',
    startUrl: '/developer',
    scope: '/developer',
    manifestUrl: '/developer/manifest.webmanifest',
    swUrl: '/developer/sw.js',
    swScope: '/developer',
    themeColor: '#dc0003',
    backgroundColor: '#ffffff',
    favicon: '/gambar/logo/official.ico',
    appleTouchIcon: '/icons/developer-apple-touch-icon.png',
    installLabel: 'Install Developer',
    installSubtitle:
      'Pasang aplikasi Geo Mitra Sales Developer sebagai jendela mandiri di perangkat ini.',
    icons: [
      {
        src: '/icons/developer-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/developer-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/developer-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },
  sales: {
    key: 'sales',
    id: '/sales',
    name: 'Geo Mitra Sales Field',
    shortName: 'GMS Sales',
    description:
      'Aplikasi kerja lapangan tim sales Geo Mitra Sales (PT Galaksi Mitra Gemilang) untuk presensi, rute kunjungan, database klien, dan penawaran harga.',
    startUrl: '/sales',
    scope: '/sales',
    manifestUrl: '/sales/manifest.webmanifest',
    swUrl: '/sales/sw.js',
    swScope: '/sales',
    themeColor: '#dc0003',
    backgroundColor: '#dc0003',
    favicon: '/gambar/logo/sales.ico',
    appleTouchIcon: '/icons/sales-apple-touch-icon.png',
    installLabel: 'Install Sales',
    installSubtitle:
      'Pasang aplikasi Geo Mitra Sales di ponsel atau desktop untuk akses lapangan cepat.',
    icons: [
      {
        src: '/icons/sales-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/sales-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/sales-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },
};

export const ALL_PWA_APP_KEYS: readonly PwaAppKey[] = [
  'public',
  'admin',
  'developer',
  'sales',
];

export function isLoginPath(pathname: string): boolean {
  const clean = (pathname || '').trim();
  return (
    clean === '/auth' ||
    clean.startsWith('/auth/') ||
    clean === '/login' ||
    clean.startsWith('/login/')
  );
}

export function isAdminPath(pathname: string): boolean {
  const clean = (pathname || '').trim();
  return clean === '/admin' || clean.startsWith('/admin/');
}

export function isDeveloperPath(pathname: string): boolean {
  const clean = (pathname || '').trim();
  return clean === '/developer' || clean.startsWith('/developer/');
}

export function isSalesPath(pathname: string): boolean {
  const clean = (pathname || '').trim();
  return clean === '/sales' || clean.startsWith('/sales/');
}

export function resolvePwaAppKeyForPath(
  pathname: string,
  hostRole?: PwaHostRole,
): PwaAppKey {
  if (hostRole === 'login' || isLoginPath(pathname)) return 'public';
  if (isSalesPath(pathname)) return 'sales';
  if (isDeveloperPath(pathname)) return 'developer';
  if (isAdminPath(pathname)) return 'admin';
  if (hostRole === 'sales') return 'sales';
  if (hostRole === 'developer') return 'developer';
  if (hostRole === 'admin') return 'admin';
  return 'public';
}

export function resolvePwaAppForPath(
  pathname: string,
  hostRole?: PwaHostRole,
): PwaAppConfig {
  return PWA_APP_CONFIGS[resolvePwaAppKeyForPath(pathname, hostRole)];
}

export function shouldBypassPublicSw(pathname: string): boolean {
  const clean = (pathname || '').trim();
  return (
    isAdminPath(clean) ||
    isSalesPath(clean) ||
    isDeveloperPath(clean) ||
    clean === '/api' ||
    clean.startsWith('/api/') ||
    clean === '/_dev' ||
    clean.startsWith('/_dev/') ||
    clean.startsWith('/admin') ||
    clean.startsWith('/management')
  );
}

const MANIFEST_RELATED_URLS: Record<PwaAppKey, string> = {
  public: 'https://official.geosales.my.id/manifest.webmanifest',
  sales: 'https://geosales.my.id/sales/manifest.webmanifest',
  admin: 'https://admin.geosales.my.id/admin/manifest.webmanifest',
  developer: 'https://dev.geosales.my.id/developer/manifest.webmanifest',
};

export function buildPwaManifestObject(appKey: PwaAppKey) {
  const cfg = PWA_APP_CONFIGS[appKey];
  return {
    id: cfg.id,
    name: cfg.name,
    short_name: cfg.shortName,
    description: cfg.description,
    lang: 'id',
    dir: 'ltr',
    start_url: cfg.startUrl,
    scope: cfg.scope,
    display: 'standalone',
    orientation: 'any',
    theme_color: cfg.themeColor,
    background_color: cfg.backgroundColor,
    prefer_related_applications: false,
    related_applications: [
      {
        platform: 'webapp',
        url: MANIFEST_RELATED_URLS[appKey],
      },
    ],
    categories:
      appKey === 'public'
        ? ['business', 'productivity']
        : ['business', 'productivity', 'utilities'],
    icons: cfg.icons.map((icon) => ({ ...icon })),
  };
}

export function isPwaStaticAssetPath(pathname: string): boolean {
  const clean = (pathname || '').trim();
  return (
    clean === '/manifest.webmanifest' ||
    clean === '/admin/manifest.webmanifest' ||
    clean === '/developer/manifest.webmanifest' ||
    clean === '/sales/manifest.webmanifest' ||
    clean === '/sw.js' ||
    clean === '/admin/sw.js' ||
    clean === '/developer/sw.js' ||
    clean === '/sales/sw.js' ||
    clean === '/offline.html' ||
    clean === '/apple-touch-icon.png' ||
    clean === '/pwa-192x192.png' ||
    clean === '/pwa-512x512.png' ||
    clean === '/pwa-maskable-512x512.png' ||
    clean.startsWith('/icons/')
  );
}
