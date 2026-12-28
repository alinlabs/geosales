import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAdminHostRequest,
  getAllowedEcosystemHostnames,
  isStrictAdminHostMode,
  resolveSalesPortalPath,
  resolveSharedCookieDomain,
} from '@/lib/keamanan/admin-host';
import {
  buildAdminLoginRedirectUrl,
  parseAuthPortalMode,
  resolvePostLoginRedirectForRequest,
} from '@/lib/keamanan/admin-route-guard';
import { isSameOriginAdminRequestUrl } from '@/lib/keamanan/admin-session-client';

test('single-domain slash routing disables all subdomain rewriting, redirects, and 404 blocks', () => {
  assert.equal(isStrictAdminHostMode(), false);
  assert.deepEqual(getAllowedEcosystemHostnames(), []);

  for (const hostname of [
    'official.geosales.my.id',
    'geosales.my.id',
    'admin.geosales.my.id',
    'dev.geosales.my.id',
    'login.geosales.my.id',
    'localhost',
    'example.run.app',
  ]) {
    for (const pathname of ['/', '/admin', '/sales', '/developer', '/auth', '/login']) {
      const result = evaluateAdminHostRequest({
        hostname,
        pathname,
        strictHostEnforced: true,
      });
      assert.equal(result.hostRole, 'other');
      assert.equal(result.isAdminHost, false);
      assert.equal(result.isSalesHost, false);
      assert.equal(result.isDeveloperHost, false);
      assert.equal(result.isOfficialHost, false);
      assert.equal(result.isLoginHost, false);
      assert.equal(result.rewrittenUrl, undefined);
      assert.equal(result.redirectUrl, undefined);
      assert.equal(result.blockReasonStatus, undefined);
    }
  }
});

test('cookies stay strictly host-only (null domain) across all hostnames', () => {
  assert.equal(resolveSharedCookieDomain('geosales.my.id'), null);
  assert.equal(resolveSharedCookieDomain('admin.geosales.my.id'), null);
  assert.equal(resolveSharedCookieDomain('login.geosales.my.id'), null);
  assert.equal(resolveSharedCookieDomain('official.geosales.my.id'), null);
  assert.equal(resolveSharedCookieDomain('localhost'), null);
  assert.equal(resolveSharedCookieDomain('example.run.app'), null);
});

test('resolveSalesPortalPath preserves slash prefixes regardless of hostRole', () => {
  assert.equal(resolveSalesPortalPath('/sales', 'sales'), '/sales');
  assert.equal(resolveSalesPortalPath('/sales/presensi', 'sales'), '/sales/presensi');
  assert.equal(
    resolveSalesPortalPath('/sales/pengaturan?tab=akun', 'sales'),
    '/sales/pengaturan?tab=akun',
  );
  assert.equal(resolveSalesPortalPath('/sales/rute', 'other'), '/sales/rute');
});

test('parseAuthPortalMode, buildAdminLoginRedirectUrl, and resolvePostLoginRedirectForRequest stay same-origin slash paths', () => {
  assert.equal(parseAuthPortalMode('sales'), 'sales');
  assert.equal(parseAuthPortalMode('admin'), 'admin');
  assert.equal(parseAuthPortalMode('dev'), 'developer');
  assert.equal(parseAuthPortalMode(''), 'all');
  assert.equal(parseAuthPortalMode(null), 'all');
  assert.equal(parseAuthPortalMode('unknown'), 'all');

  assert.equal(buildAdminLoginRedirectUrl('https://geosales.my.id/sales'), '/auth?role=sales');
  assert.equal(buildAdminLoginRedirectUrl('http://localhost:3000/sales', 'geosales.my.id'), '/auth?role=sales');
  assert.equal(buildAdminLoginRedirectUrl('https://admin.geosales.my.id/admin'), '/auth?role=admin');
  assert.equal(buildAdminLoginRedirectUrl('http://localhost:3000/admin', 'admin.geosales.my.id'), '/auth?role=admin');
  assert.equal(buildAdminLoginRedirectUrl('http://localhost:3000/developer/log'), '/auth?role=dev');
  assert.equal(buildAdminLoginRedirectUrl('http://localhost:3000/'), '/auth');

  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'admin',
      rawTarget: '/admin/keuangan',
      requestUrl: 'https://login.geosales.my.id/api/admin/login',
    }),
    '/admin/keuangan',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'sales',
      rawTarget: '/sales/rute',
      requestUrl: 'https://login.geosales.my.id/api/admin/login',
    }),
    '/sales/rute',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'developer',
      rawTarget: '/developer/log',
      requestUrl: 'https://login.geosales.my.id/api/admin/login',
    }),
    '/developer/log',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'sales',
      rawTarget: '/admin/keuangan',
      requestUrl: 'http://localhost:3000/api/admin/login',
    }),
    '/sales',
  );
});

test('isSameOriginAdminRequestUrl strictly matches slash portal/API prefixes', () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      location: {
        origin: 'https://app.example.com',
        hostname: 'app.example.com',
      },
    };
    assert.equal(isSameOriginAdminRequestUrl('/sales/rute'), true);
    assert.equal(isSameOriginAdminRequestUrl('/admin/keuangan'), true);
    assert.equal(isSameOriginAdminRequestUrl('/developer/log'), true);
    assert.equal(isSameOriginAdminRequestUrl('/api/admin/session'), true);
    assert.equal(isSameOriginAdminRequestUrl('/api/developer/traffic'), true);
    assert.equal(isSameOriginAdminRequestUrl('/presensi'), false);
    assert.equal(isSameOriginAdminRequestUrl('/api/kontak'), false);
    assert.equal(isSameOriginAdminRequestUrl('/gambar/logo-gold.webp'), false);
    assert.equal(isSameOriginAdminRequestUrl('/assets/app.js'), false);
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  }
});
