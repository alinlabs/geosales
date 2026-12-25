import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAdminHostRequest,
  resolveSalesPortalPath,
  resolveSharedCookieDomain,
} from '@/lib/keamanan/admin-host';
import {
  buildAdminLoginRedirectUrl,
  parseAuthPortalMode,
  resolvePostLoginRedirectForRequest,
} from '@/lib/keamanan/admin-route-guard';
import { isSameOriginAdminRequestUrl } from '@/lib/keamanan/admin-session-client';

test('official.geosales.my.id menyajikan situs publik dan memblokir /admin saat mode ketat aktif', () => {
  const home = evaluateAdminHostRequest({
    hostname: 'official.geosales.my.id',
    pathname: '/',
    strictHostEnforced: true,
  });
  assert.equal(home.hostRole, 'official');
  assert.equal(home.isOfficialHost, true);
  assert.equal(home.rewrittenUrl, undefined);
  assert.equal(home.blockReasonStatus, undefined);

  const blockedMgmt = evaluateAdminHostRequest({
    hostname: 'official.geosales.my.id',
    pathname: '/admin',
    strictHostEnforced: true,
  });
  assert.equal(blockedMgmt.blockReasonStatus, 404);
});

test('geosales.my.id mengarahkan root ke /sales, meloloskan /login terpusat, subrute sales bersih, dan meloloskan /admin?auth=login', () => {
  const root = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/',
    strictHostEnforced: true,
  });
  assert.equal(root.hostRole, 'sales');
  assert.equal(root.isSalesHost, true);
  assert.equal(root.rewrittenUrl, '/sales');

  const loginBare = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/login',
    strictHostEnforced: true,
  });
  assert.equal(loginBare.rewrittenUrl, undefined);
  assert.equal(loginBare.redirectUrl, undefined);
  assert.equal(loginBare.blockReasonStatus, undefined);

  const loginSales = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/login',
    search: '?role=sales',
    strictHostEnforced: true,
  });
  assert.equal(loginSales.rewrittenUrl, undefined);
  assert.equal(loginSales.redirectUrl, undefined);

  const loginAdmin = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/login',
    search: '?role=admin',
    strictHostEnforced: true,
  });
  assert.equal(loginAdmin.rewrittenUrl, undefined);
  assert.equal(loginAdmin.redirectUrl, undefined);

  const loginPassthrough = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/admin',
    search: '?auth=login',
    strictHostEnforced: true,
  });
  assert.equal(loginPassthrough.rewrittenUrl, undefined);
  assert.equal(loginPassthrough.blockReasonStatus, undefined);

  const presensi = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/presensi',
    strictHostEnforced: true,
  });
  assert.equal(presensi.rewrittenUrl, '/sales/presensi');

  const rute = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/rute',
    strictHostEnforced: true,
  });
  assert.equal(rute.rewrittenUrl, '/sales/rute');

  const klien = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/klien',
    strictHostEnforced: true,
  });
  assert.equal(klien.rewrittenUrl, '/sales/klien');

  const pengaturan = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/pengaturan',
    strictHostEnforced: true,
  });
  assert.equal(pengaturan.rewrittenUrl, '/sales/pengaturan');

  const pengaturanData = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/pengaturan.data',
    strictHostEnforced: true,
  });
  assert.equal(pengaturanData.rewrittenUrl, '/sales/pengaturan.data');

  const salesRootRedirect = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/sales',
    method: 'GET',
    strictHostEnforced: true,
  });
  assert.equal(salesRootRedirect.redirectUrl, '/');

  const salesRuteRedirect = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/sales/rute',
    search: '?tab=hari-ini',
    method: 'GET',
    strictHostEnforced: true,
  });
  assert.equal(salesRuteRedirect.redirectUrl, '/rute?tab=hari-ini');

  const salesDataNoRedirect = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/sales/rute.data',
    method: 'GET',
    strictHostEnforced: true,
  });
  assert.equal(salesDataNoRedirect.redirectUrl, undefined);

  const salesPostNoRedirect = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/sales/presensi',
    method: 'POST',
    strictHostEnforced: true,
  });
  assert.equal(salesPostNoRedirect.redirectUrl, undefined);

  const salesSwNoRedirect = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/sales/sw.js',
    method: 'GET',
    strictHostEnforced: true,
  });
  assert.equal(salesSwNoRedirect.redirectUrl, undefined);

  assert.equal(resolveSalesPortalPath('/sales', 'sales'), '/');
  assert.equal(resolveSalesPortalPath('/sales/presensi', 'sales'), '/presensi');
  assert.equal(resolveSalesPortalPath('/sales/pengaturan?tab=akun', 'sales'), '/pengaturan?tab=akun');
  assert.equal(resolveSalesPortalPath('/sales/rute', 'other'), '/sales/rute');

  const blockedDeepMgmt = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/admin/keuangan',
    strictHostEnforced: true,
  });
  assert.equal(blockedDeepMgmt.blockReasonStatus, 404);

  const asset = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/gambar/logo-gold.webp',
    strictHostEnforced: true,
  });
  assert.equal(asset.rewrittenUrl, undefined);
});

test('admin.geosales.my.id mengarahkan root ke /admin, /login ke https://geosales.my.id/login?role=admin, dan subrute ke /admin/*', () => {
  const root = evaluateAdminHostRequest({
    hostname: 'admin.geosales.my.id',
    pathname: '/',
    strictHostEnforced: true,
  });
  assert.equal(root.hostRole, 'admin');
  assert.equal(root.isAdminHost, true);
  assert.equal(root.rewrittenUrl, '/admin');

  const login = evaluateAdminHostRequest({
    hostname: 'admin.geosales.my.id',
    pathname: '/login',
    strictHostEnforced: true,
  });
  assert.equal(login.redirectUrl, 'https://geosales.my.id/login?role=admin');
  assert.equal(login.rewrittenUrl, undefined);

  const loginSalesHint = evaluateAdminHostRequest({
    hostname: 'admin.geosales.my.id',
    pathname: '/login',
    search: '?role=sales',
    strictHostEnforced: true,
  });
  assert.equal(loginSalesHint.redirectUrl, 'https://geosales.my.id/login?role=sales');

  const keuangan = evaluateAdminHostRequest({
    hostname: 'admin.geosales.my.id',
    pathname: '/keuangan/tambah',
    strictHostEnforced: true,
  });
  assert.equal(keuangan.rewrittenUrl, '/admin/keuangan/tambah');

  const salesPassthrough = evaluateAdminHostRequest({
    hostname: 'admin.geosales.my.id',
    pathname: '/sales/rute',
    strictHostEnforced: true,
  });
  assert.equal(salesPassthrough.rewrittenUrl, undefined);
});

test('resolveSharedCookieDomain, parseAuthPortalMode, buildAdminLoginRedirectUrl, dan resolvePostLoginRedirectForRequest bekerja lintas subdomain', () => {
  assert.equal(resolveSharedCookieDomain('geosales.my.id'), '.geosales.my.id');
  assert.equal(resolveSharedCookieDomain('admin.geosales.my.id'), '.geosales.my.id');
  assert.equal(resolveSharedCookieDomain('official.geosales.my.id'), '.geosales.my.id');
  assert.equal(resolveSharedCookieDomain('localhost'), null);
  assert.equal(resolveSharedCookieDomain('example.run.app'), null);

  assert.equal(parseAuthPortalMode('sales'), 'sales');
  assert.equal(parseAuthPortalMode('admin'), 'admin');
  assert.equal(parseAuthPortalMode(''), 'all');
  assert.equal(parseAuthPortalMode(null), 'all');
  assert.equal(parseAuthPortalMode('unknown'), 'all');

  assert.equal(
    buildAdminLoginRedirectUrl('https://geosales.my.id/sales'),
    '/login?role=sales',
  );
  assert.equal(
    buildAdminLoginRedirectUrl('http://localhost:3000/sales', 'geosales.my.id'),
    '/login?role=sales',
  );
  assert.equal(
    buildAdminLoginRedirectUrl('https://admin.geosales.my.id/admin'),
    'https://geosales.my.id/login?role=admin',
  );
  assert.equal(
    buildAdminLoginRedirectUrl('http://localhost:3000/admin', 'admin.geosales.my.id'),
    'https://geosales.my.id/login?role=admin',
  );
  assert.equal(
    buildAdminLoginRedirectUrl('http://localhost:3000/sales'),
    '/login?role=sales',
  );
  assert.equal(
    buildAdminLoginRedirectUrl('http://localhost:3000/admin'),
    '/login?role=admin',
  );

  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'admin',
      rawTarget: '/admin/keuangan',
      requestUrl: 'https://geosales.my.id/api/admin/login',
    }),
    'https://admin.geosales.my.id/keuangan',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'admin',
      rawTarget: '/admin/keuangan',
      requestUrl: 'https://admin.geosales.my.id/api/admin/login',
    }),
    '/keuangan',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'sales',
      rawTarget: '/sales/rute',
      requestUrl: 'https://admin.geosales.my.id/api/admin/login',
    }),
    'https://geosales.my.id/rute',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'sales',
      rawTarget: '/sales',
      requestUrl: 'https://geosales.my.id/api/admin/login',
    }),
    '/',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'sales',
      rawTarget: '/sales/rute',
      requestUrl: 'https://geosales.my.id/api/admin/login',
    }),
    '/rute',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'developer',
      rawTarget: '/developer/log',
      requestUrl: 'https://dev.geosales.my.id/api/admin/login',
    }),
    '/log',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'admin',
      rawTarget: '/admin/keuangan',
      requestUrl: 'http://localhost:3000/api/admin/login',
    }),
    '/admin/keuangan',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'sales',
      rawTarget: '/sales',
      requestUrl: 'http://localhost:3000/api/admin/login',
    }),
    '/sales',
  );
});

test('isSameOriginAdminRequestUrl mengenali geosales.my.id dan rute sales same-origin', () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      location: {
        origin: 'https://geosales.my.id',
        hostname: 'geosales.my.id',
      },
    };
    assert.equal(isSameOriginAdminRequestUrl('/sales/rute'), true);
    assert.equal(isSameOriginAdminRequestUrl('/presensi'), true);
    assert.equal(isSameOriginAdminRequestUrl('/api/admin/session'), true);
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

test('custom domain, sibling subdomain, www variant, dan penolakan suffix Vercel/publik bekerja aman', () => {
  const prevSales = process.env.SALES_SITE_URL;
  const prevAdmin = process.env.ADMIN_SITE_URL;
  const prevOfficial = process.env.OFFICIAL_SITE_URL;
  const prevDev = process.env.DEV_SITE_URL;
  const prevCookie = process.env.COOKIE_DOMAIN;

  try {
    process.env.OFFICIAL_SITE_URL = 'https://contoh.co.id';
    process.env.SALES_SITE_URL = 'https://sales.contoh.co.id';
    process.env.ADMIN_SITE_URL = 'https://admin.contoh.co.id';
    process.env.DEV_SITE_URL = 'https://dev.contoh.co.id';
    delete process.env.COOKIE_DOMAIN;

    assert.equal(resolveSharedCookieDomain('sales.contoh.co.id'), '.contoh.co.id');
    assert.equal(resolveSharedCookieDomain('admin.contoh.co.id'), '.contoh.co.id');
    assert.equal(resolveSharedCookieDomain('dev.contoh.co.id'), '.contoh.co.id');
    assert.equal(resolveSharedCookieDomain('contoh.co.id'), '.contoh.co.id');

    // Vercel & preview / public suffixes wajib host-only (null)
    assert.equal(resolveSharedCookieDomain('gmg-web.vercel.app'), null);
    assert.equal(resolveSharedCookieDomain('preview-123.run.app'), null);
    assert.equal(resolveSharedCookieDomain('co.id'), null);
    assert.equal(resolveSharedCookieDomain('my.id'), null);
    assert.equal(resolveSharedCookieDomain('127.0.0.1'), null);

    // Explicit COOKIE_DOMAIN override
    process.env.COOKIE_DOMAIN = '.contoh.co.id';
    assert.equal(resolveSharedCookieDomain('sales.contoh.co.id'), '.contoh.co.id');
    assert.equal(resolveSharedCookieDomain('evil.com'), null);

    // www variants dikenali sesuai peran domain
    const wwwAdmin = evaluateAdminHostRequest({
      hostname: 'www.admin.contoh.co.id',
      pathname: '/',
    });
    assert.equal(wwwAdmin.hostRole, 'admin');
    assert.equal(wwwAdmin.rewrittenUrl, '/admin');

    const wwwDev = evaluateAdminHostRequest({
      hostname: 'www.dev.contoh.co.id',
      pathname: '/',
    });
    assert.equal(wwwDev.hostRole, 'developer');
    assert.equal(wwwDev.rewrittenUrl, '/developer');

    const wwwOfficial = evaluateAdminHostRequest({
      hostname: 'www.contoh.co.id',
      pathname: '/',
    });
    assert.equal(wwwOfficial.hostRole, 'official');
  } finally {
    if (prevSales === undefined) delete process.env.SALES_SITE_URL;
    else process.env.SALES_SITE_URL = prevSales;
    if (prevAdmin === undefined) delete process.env.ADMIN_SITE_URL;
    else process.env.ADMIN_SITE_URL = prevAdmin;
    if (prevOfficial === undefined) delete process.env.OFFICIAL_SITE_URL;
    else process.env.OFFICIAL_SITE_URL = prevOfficial;
    if (prevDev === undefined) delete process.env.DEV_SITE_URL;
    else process.env.DEV_SITE_URL = prevDev;
    if (prevCookie === undefined) delete process.env.COOKIE_DOMAIN;
    else process.env.COOKIE_DOMAIN = prevCookie;
  }
});

test('isSameOriginAdminRequestUrl mengenali custom domain lewat meta gmg-host-role', () => {
  const origWindow = (globalThis as { window?: unknown }).window;
  const origDocument = (globalThis as { document?: unknown }).document;
  try {
    (globalThis as { window?: unknown }).window = {
      location: {
        origin: 'https://sales.perusahaan-klien.com',
        hostname: 'sales.perusahaan-klien.com',
      },
    };
    (globalThis as { document?: unknown }).document = {
      querySelector: (selector: string) =>
        selector === 'meta[name="gmg-host-role"]'
          ? { getAttribute: () => 'sales' }
          : null,
    };
    assert.equal(isSameOriginAdminRequestUrl('/presensi'), true);
    assert.equal(isSameOriginAdminRequestUrl('/rute'), true);
    assert.equal(isSameOriginAdminRequestUrl('/api/kontak'), false);
    assert.equal(isSameOriginAdminRequestUrl('/gambar/logo-gold.webp'), false);
  } finally {
    if (origWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = origWindow;
    if (origDocument === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = origDocument;
  }
});
