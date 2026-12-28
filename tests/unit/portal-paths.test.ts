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

test('portal path helpers keep canonical slash prefixes on single domain', () => {
  assert.equal(resolveAdminPortalPath('/admin', 'admin'), '/admin');
  assert.equal(resolveAdminPortalPath('/admin/database', 'admin'), '/admin/database');
  assert.equal(
    resolveAdminPortalPath('/admin/database?tab=mitra', 'admin'),
    '/admin/database?tab=mitra',
  );
  assert.equal(resolveAdminPortalPath('/admin/database', 'official'), '/admin/database');
  assert.equal(resolveAdminPortalPath('/admin/database', 'other'), '/admin/database');

  assert.equal(resolveDeveloperPortalPath('/developer', 'developer'), '/developer');
  assert.equal(resolveDeveloperPortalPath('/developer/log', 'developer'), '/developer/log');
  assert.equal(resolveDeveloperPortalPath('/developer/log', 'official'), '/developer/log');

  assert.equal(resolvePortalHref('/sales/rute', 'sales'), '/sales/rute');
  assert.equal(resolvePortalHref('/admin/dokumen', 'admin'), '/admin/dokumen');
  assert.equal(resolvePortalHref('/developer/sistem', 'developer'), '/developer/sistem');
  assert.equal(resolvePortalHref('/admin/dokumen', 'sales'), '/admin/dokumen');
  assert.equal(resolvePortalHref('https://example.com/x', 'admin'), 'https://example.com/x');
});

test('normalizePortalPathForMatch trims trailing slashes without subdomain prefix rewriting', () => {
  assert.equal(normalizePortalPathForMatch('/', 'sales'), '/');
  assert.equal(normalizePortalPathForMatch('/sales/', 'sales'), '/sales');
  assert.equal(normalizePortalPathForMatch('/admin/database/', 'admin'), '/admin/database');
  assert.equal(normalizePortalPathForMatch('/api/health', 'admin'), '/api/health');
  assert.equal(normalizePortalPathForMatch('/auth', 'admin'), '/auth');
  assert.equal(normalizePortalPathForMatch('/developer/log/', 'developer'), '/developer/log');
  assert.equal(normalizePortalPathForMatch('/tentang', 'official'), '/tentang');
});

test('resolveCrossPortalUrl always returns same-origin non-external slash paths', () => {
  assert.deepEqual(resolveCrossPortalUrl('admin', 'other', '/database'), {
    href: '/admin/database',
    external: false,
  });
  assert.deepEqual(resolveCrossPortalUrl('sales', 'sales', '/rute'), {
    href: '/sales/rute',
    external: false,
  });
  assert.deepEqual(resolveCrossPortalUrl('official', 'official', '/tentang'), {
    href: '/tentang',
    external: false,
  });
  assert.deepEqual(resolveCrossPortalUrl('admin', 'sales', '/database'), {
    href: '/admin/database',
    external: false,
  });
  assert.deepEqual(resolveCrossPortalUrl('developer', 'admin', '/log'), {
    href: '/developer/log',
    external: false,
  });
});

test('resolveRouteTransitionScope scopes transitions purely by slash path prefix', () => {
  assert.equal(
    resolveRouteTransitionScope('/sales/presensi', '/sales/rute', '', '', 'other'),
    'panel',
  );
  assert.equal(
    resolveRouteTransitionScope('/admin/database', '/admin/dokumen', '', '', 'other'),
    'panel',
  );
  assert.equal(
    resolveRouteTransitionScope('/developer/log', '/developer/sistem', '', '', 'other'),
    'panel',
  );
  assert.equal(
    resolveRouteTransitionScope('/tentang', '/layanan', '', '', 'other'),
    'panel',
  );
  assert.equal(
    resolveRouteTransitionScope('/tentang', '/admin', '', '', 'other'),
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
