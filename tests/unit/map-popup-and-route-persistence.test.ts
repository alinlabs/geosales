import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  computePinCenterOffsetPx,
  resolveMapPinDetailHref,
} from '../../src/lib/peta/map-popup.ts';
import {
  SESSION_LAST_ROUTE_KEY,
  normalizePersistableRoute,
  saveAppRoute,
  shouldRestoreSavedRouteOnBoot,
} from '../../src/lib/utilitas/route-persistence.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('computePinCenterOffsetPx memposisikan pin sedikit di bawah tengah dengan batas aman', () => {
  assert.equal(computePinCenterOffsetPx(320), 51);
  assert.equal(computePinCenterOffsetPx(180), 29);
  assert.equal(computePinCenterOffsetPx(60), 28);
  assert.equal(computePinCenterOffsetPx(720), 96);
  assert.equal(computePinCenterOffsetPx(Number.NaN), 51);
  assert.equal(computePinCenterOffsetPx(0), 51);
});

test('resolveMapPinDetailHref mengarahkan ke halaman detail klien atau mitra dengan benar', () => {
  assert.equal(
    resolveMapPinDetailHref({
      id: 'klien-01',
      kategori: 'klien_aktif',
    }),
    '/admin/database/klien/klien-01',
  );

  assert.equal(
    resolveMapPinDetailHref({
      id: 'mitra-pin-princ-12',
      kategori: 'mitra_strategis',
      principalId: 'princ-12',
    }),
    '/admin/database/mitra/princ-12',
  );

  assert.equal(
    resolveMapPinDetailHref({
      id: 'mitra-geo-09',
      kategori: 'mitra_strategis',
    }),
    '/admin/database/mitra/mitra-geo-09',
  );

  assert.equal(
    resolveMapPinDetailHref({
      id: 'klien/abc 1',
      kategori: 'prospek',
    }),
    '/admin/database/klien/klien%2Fabc%201',
  );
});

test('geomarketing-map.tsx memusatkan teks popup, membuat judul dapat diklik, dan mematikan autoPan Leaflet', () => {
  const src = readProjectFile(
    'src/pages/admin/crm/components/geomarketing-map.tsx',
  );

  assert.match(src, /text-align:center;/);
  assert.match(src, /data-pin-detail-link="true"/);
  assert.match(src, /gmg-map-popup-title/);
  assert.match(src, /autoPan:\s*false/);
  assert.match(src, /computePinCenterOffsetPx/);
  assert.match(src, /resolveMapPinDetailHref/);
  assert.match(src, /escapeHtml\(pin\.namaLokasi\)/);
  assert.match(src, /escapeHtml\(detailHref\)/);

  const css = readProjectFile('src/styles/global.css');
  assert.match(
    css,
    /\.leaflet-container\s+\.leaflet-popup-content\s+a\.gmg-map-popup-title[\s\S]*?color:\s*var\(--warna-teks-utama\);/,
  );
});

test('normalizePersistableRoute membersihkan parameter internal dan menolak path non-halaman', () => {
  assert.equal(
    normalizePersistableRoute('/admin/database', '?tab=mitra&_routes=foo&_data=bar&bypass=1', '#peta'),
    '/admin/database?tab=mitra#peta',
  );
  assert.equal(
    normalizePersistableRoute('/admin', '?auth=login&target=%2Fadmin%2Fkeuangan%2Ffin_123'),
    '/admin',
  );
  assert.equal(normalizePersistableRoute('/'), '/');
  assert.equal(normalizePersistableRoute('/api/admin/me'), null);
  assert.equal(normalizePersistableRoute('/_dev/ping'), null);
  assert.equal(normalizePersistableRoute('/gambar/logo-gold.webp'), null);
  assert.equal(normalizePersistableRoute('/admin/keuangan.data'), null);
  assert.equal(normalizePersistableRoute('//evil.example/admin'), null);
  assert.equal(normalizePersistableRoute('admin/database'), null);
});

test('saveAppRoute tidak menimpa rute tersimpan ketika pengguna diarahkan ke /admin?auth=login', () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>();
  try {
    (globalThis as { window?: unknown }).window = {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };
    saveAppRoute('/admin/keuangan/fin_123');
    assert.equal(store.get(SESSION_LAST_ROUTE_KEY), '/admin/keuangan/fin_123');

    saveAppRoute('/admin', '?auth=login');
    assert.equal(store.get(SESSION_LAST_ROUTE_KEY), '/admin/keuangan/fin_123');

    saveAppRoute('/admin', '?auth=login&target=%2Fadmin%2Fkeuangan%2Ffin_123');
    assert.equal(store.get(SESSION_LAST_ROUTE_KEY), '/admin/keuangan/fin_123');
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  }
});

test('shouldRestoreSavedRouteOnBoot hanya memulihkan rute tersimpan di dalam iframe saat boot di /', () => {
  assert.equal(SESSION_LAST_ROUTE_KEY, 'gmg_last_route_v1');

  assert.equal(
    shouldRestoreSavedRouteOnBoot({
      currentRoute: '/',
      savedRoute: '/admin/database?tab=klien',
      isInIframe: true,
    }),
    '/admin/database?tab=klien',
  );

  assert.equal(
    shouldRestoreSavedRouteOnBoot({
      currentRoute: '/',
      savedRoute: '/admin/database?tab=klien',
      isInIframe: false,
    }),
    null,
  );

  assert.equal(
    shouldRestoreSavedRouteOnBoot({
      currentRoute: '/',
      savedRoute: '/admin/database?tab=klien',
      isInIframe: true,
      explicitHomeNavigation: true,
    }),
    null,
  );

  assert.equal(
    shouldRestoreSavedRouteOnBoot({
      currentRoute: '/produk',
      savedRoute: '/admin/database?tab=klien',
      isInIframe: true,
    }),
    null,
  );

  assert.equal(
    shouldRestoreSavedRouteOnBoot({
      currentRoute: '/',
      savedRoute: '/',
      isInIframe: true,
    }),
    null,
  );

  assert.equal(
    shouldRestoreSavedRouteOnBoot({
      currentRoute: '/',
      savedRoute: '/api/admin/me',
      isInIframe: true,
    }),
    null,
  );
});

test('RouteSessionGuard terpasang di root, logout membersihkan rute, dan history.state tetap terjaga', () => {
  const rootSrc = readProjectFile('src/root.tsx');
  assert.match(rootSrc, /<RouteSessionGuard\s*\/>/);

  const adminLayoutSrc = readProjectFile('src/components/layout/admin-layout.tsx');
  assert.match(adminLayoutSrc, /clearSavedAppRoute\(\);/);

  const filesWithReplaceState = [
    'src/pages/admin/dokumen/route.tsx',
    'src/pages/admin/database/route.tsx',
    'src/pages/admin/catatan/detail/route.tsx',
    'src/pages/admin/catatan/route.tsx',
    'src/pages/admin/milestone/route.tsx',
    'src/pages/admin/keuangan/route.tsx',
  ];

  for (const filePath of filesWithReplaceState) {
    const content = readProjectFile(filePath);
    assert.doesNotMatch(
      content,
      /window\.history\.replaceState\(\{\},\s*''\)/,
      `${filePath} masih menghapus history.state React Router`,
    );
  }
});
