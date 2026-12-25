/* Service Worker — GMG Public PWA (scope: /) */
const CACHE_VERSION = 'gmg-public-v2';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/public-192x192.png',
  '/icons/public-512x512.png',
  '/icons/public-apple-touch-icon.png',
  '/gambar/logo/official-light.webp',
  '/gambar/logo/official-red.webp',
  '/gambar/logo/official.ico',
];

function shouldBypass(pathname) {
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/sales' ||
    pathname.startsWith('/sales/') ||
    pathname === '/developer' ||
    pathname.startsWith('/developer/') ||
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/_dev' ||
    pathname.startsWith('/_dev/') ||
    pathname.startsWith('/admin')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('gmg-public-') && key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    if (
      url.hostname === 'fonts.googleapis.com' ||
      url.hostname === 'fonts.gstatic.com'
    ) {
      event.respondWith(
        caches.open(STATIC_CACHE).then(async (cache) => {
          const cached = await cache.match(request);
          if (cached) return cached;
          const response = await fetch(request);
          if (response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        }),
      );
    }
    return;
  }

  if (shouldBypass(url.pathname)) return;

  // Never intercept React Router single-fetch data requests
  if (url.pathname.endsWith('.data') || url.searchParams.has('_data')) return;

  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/gambar/') ||
    url.pathname.startsWith('/icons/')
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      }),
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        return (await cache.match('/offline.html')) || Response.error();
      }),
    );
  }
});
