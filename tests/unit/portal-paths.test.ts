import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizePortalPathForMatch,
  resolveAdminPortalPath,
  resolveCrossPortalUrl,
  resolveDeveloperPortalPath,
  resolvePortalHref,
} from '../../src/lib/keamanan/portal-paths';
import { resolveRouteTransitionScope } from '../../src/lib/utilitas/lazy-loader';
import { splitDualToneTitle } from '../../src/components/ui/section-heading';

test('resolveAdminPortalPath strips /admin only on admin host', () => {
  assert.equal(resolveAdminPortalPath('/admin', 'admin'), '/');
  assert.equal(resolveAdminPortalPath('/admin/database', 'admin'), '/database');
  assert.equal(
    resolveAdminPortalPath('/admin/database?tab=mitra', 'admin'),
    '/database?tab=mitra',
  );
  assert.equal(resolveAdminPortalPath('/admin/database', 'official'), '/admin/database');
  assert.equal(resolveAdminPortalPath('/admin/database', 'other'), '/admin/database');
});

test('resolveDeveloperPortalPath strips /developer only on developer host', () => {
  assert.equal(resolveDeveloperPortalPath('/developer', 'developer'), '/');
  assert.equal(resolveDeveloperPortalPath('/developer/log', 'developer'), '/log');
  assert.equal(resolveDeveloperPortalPath('/developer/log', 'official'), '/developer/log');
});

test('resolvePortalHref rewrites prefixed portal paths matching active hostRole', () => {
  assert.equal(resolvePortalHref('/sales/rute', 'sales'), '/rute');
  assert.equal(resolvePortalHref('/admin/dokumen', 'admin'), '/dokumen');
  assert.equal(resolvePortalHref('/developer/sistem', 'developer'), '/sistem');
  assert.equal(resolvePortalHref('/admin/dokumen', 'sales'), '/admin/dokumen');
  assert.equal(resolvePortalHref('https://example.com/x', 'admin'), 'https://example.com/x');
});

test('normalizePortalPathForMatch maps clean subdomain paths back to canonical prefixed routes', () => {
  assert.equal(normalizePortalPathForMatch('/', 'sales'), '/sales');
  assert.equal(normalizePortalPathForMatch('/rute', 'sales'), '/sales/rute');
  assert.equal(normalizePortalPathForMatch('/', 'admin'), '/admin');
  assert.equal(normalizePortalPathForMatch('/database', 'admin'), '/admin/database');
  assert.equal(normalizePortalPathForMatch('/api/health', 'admin'), '/api/health');
  assert.equal(normalizePortalPathForMatch('/auth', 'admin'), '/auth');
  assert.equal(normalizePortalPathForMatch('/', 'developer'), '/developer');
  assert.equal(normalizePortalPathForMatch('/log', 'developer'), '/developer/log');
  assert.equal(normalizePortalPathForMatch('/tentang', 'official'), '/tentang');
});

test('resolveCrossPortalUrl handles local, same-host, and cross-host navigation', () => {
  assert.deepEqual(resolveCrossPortalUrl('admin', 'other', '/database'), {
    href: '/admin/database',
    external: false,
  });
  assert.deepEqual(resolveCrossPortalUrl('sales', 'sales', '/rute'), {
    href: '/rute',
    external: false,
  });
  assert.deepEqual(resolveCrossPortalUrl('official', 'official', '/tentang'), {
    href: '/tentang',
    external: false,
  });
  const cross = resolveCrossPortalUrl('admin', 'sales', '/database');
  assert.equal(cross.external, true);
  assert.match(cross.href, /^https:\/\/.+\/database$/);
});

test('resolveRouteTransitionScope respects hostRole for clean subdomain routes', () => {
  assert.equal(
    resolveRouteTransitionScope('/presensi', '/rute', '', '', 'sales'),
    'panel',
  );
  assert.equal(
    resolveRouteTransitionScope('/database', '/dokumen', '', '', 'admin'),
    'panel',
  );
  assert.equal(
    resolveRouteTransitionScope('/log', '/sistem', '', '', 'developer'),
    'panel',
  );
  assert.equal(
    resolveRouteTransitionScope('/tentang', '/layanan', '', '', 'official'),
    'panel',
  );
  assert.equal(
    resolveRouteTransitionScope('/tentang', '/admin', '', '', 'official'),
    'fullscreen',
  );
});

test('splitDualToneTitle splits colon, comma, and multi-word headings cleanly', () => {
  assert.deepEqual(
    splitDualToneTitle('Katalog Solusi Terpadu: IT System Integrator & RuangKarya'),
    ['Katalog Solusi Terpadu:', 'IT System Integrator & RuangKarya'],
  );
  assert.deepEqual(
    splitDualToneTitle('Solusi Penjualan & Pemasaran, Teknologi, serta Fasilitasi Produk'),
    ['Solusi Penjualan & Pemasaran', 'Teknologi, serta Fasilitasi Produk'],
  );
  assert.deepEqual(
    splitDualToneTitle('Sales & Paid Ads'),
    ['Sales &', 'Paid Ads'],
  );
  assert.deepEqual(splitDualToneTitle('Ringkasan'), ['Ringkasan', '']);
});
