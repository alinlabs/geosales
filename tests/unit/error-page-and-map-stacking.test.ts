import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  extractStructuredRouteErrorData,
  formatRouteErrorDisplay,
  isRouteIdMismatchError,
  resolveErrorLoginUrl,
  resolveErrorRecoveryTarget,
} from '../../src/lib/utilitas/error-boundary';
import {
  evaluateAdminHostRequest,
  resolveSingleFetchHostMismatchRedirect,
} from '../../src/lib/keamanan/admin-host';

const ROOT_DIR = process.cwd();

test('formatRouteErrorDisplay provides structured Indonesian error diagnostics for 404, 403, 401, 502, and runtime errors', () => {
  const err404 = formatRouteErrorDisplay({
    isRouteError: true,
    status: 404,
    data: {
      message: 'Rute "/tidak-ada" tidak tersedia pada host official.geosales.my.id.',
      requestedPath: '/tidak-ada',
      hostname: 'official.geosales.my.id',
    },
  });
  assert.equal(err404.status, 404);
  assert.equal(err404.statusLabel, 'HTTP 404 · NOT FOUND');
  assert.match(err404.title, /404/);
  assert.match(err404.cause, /official\.geosales\.my\.id/);

  const err403 = formatRouteErrorDisplay({
    isRouteError: true,
    status: 403,
    data: 'Role akun tidak diizinkan mengakses modul ini.',
    pathname: '/admin/pengguna',
  });
  assert.equal(err403.status, 403);
  assert.equal(err403.statusLabel, 'HTTP 403 · FORBIDDEN');
  assert.equal(err403.cause, 'Role akun tidak diizinkan mengakses modul ini.');

  const err401 = formatRouteErrorDisplay({
    isRouteError: true,
    status: 401,
    pathname: '/sales/rute',
  });
  assert.equal(err401.status, 401);
  assert.equal(err401.statusLabel, 'HTTP 401 · UNAUTHORIZED');

  const err502 = formatRouteErrorDisplay({
    isRouteError: true,
    status: 502,
    data: '<html><body><h1>502 Bad Gateway</h1><center>nginx/1.25.0</center></body></html>',
    pathname: '/admin/crm',
  });
  assert.equal(err502.status, 502);
  assert.equal(err502.isGatewayError, true);
  assert.doesNotMatch(err502.cause, /nginx|<html>/i);
  assert.match(err502.cause, /\/admin\/crm/);

  const runtimeErr = formatRouteErrorDisplay({
    isRouteError: false,
    errorMessage: 'Gagal memuat data produk dari API.',
  });
  assert.equal(runtimeErr.status, null);
  assert.equal(runtimeErr.statusLabel, 'RUNTIME ERROR');
  assert.equal(runtimeErr.cause, 'Gagal memuat data produk dari API.');
});

test('extractStructuredRouteErrorData handles string, object, and sanitizes raw HTML', () => {
  assert.deepEqual(extractStructuredRouteErrorData('Pesan error bersih'), {
    message: 'Pesan error bersih',
    requestedPath: '',
    hostname: '',
  });
  assert.deepEqual(
    extractStructuredRouteErrorData({
      message: '<!doctype html><html><body>502 Bad Gateway</body></html>',
      requestedPath: '/foo',
      hostname: 'geosales.my.id',
    }),
    {
      message: '',
      requestedPath: '/foo',
      hostname: 'geosales.my.id',
    },
  );
});

test('resolveErrorLoginUrl and resolveErrorRecoveryTarget map host roles and portal paths accurately', () => {
  assert.equal(
    resolveErrorLoginUrl('sales', '/').href,
    'https://login.geosales.my.id/auth?role=sales',
  );
  assert.equal(
    resolveErrorLoginUrl('admin', '/').href,
    'https://login.geosales.my.id/auth?role=admin',
  );
  assert.equal(
    resolveErrorLoginUrl('developer', '/').href,
    'https://login.geosales.my.id/auth?role=dev',
  );
  assert.equal(
    resolveErrorLoginUrl('official', '/').href,
    'https://login.geosales.my.id',
  );
  assert.equal(resolveErrorLoginUrl('other', '/sales/rute').href, '/auth?role=sales');
  assert.equal(resolveErrorLoginUrl('other', '/admin/crm').href, '/auth?role=admin');
  assert.equal(resolveErrorLoginUrl('other', '/developer/log').href, '/auth?role=dev');

  assert.equal(resolveErrorRecoveryTarget('/sales/dokumen')?.href, '/sales');
  assert.equal(resolveErrorRecoveryTarget('/sales/rute')?.href, '/sales');
  assert.equal(resolveErrorRecoveryTarget('/developer/log')?.href, '/developer');
  assert.equal(resolveErrorRecoveryTarget('/admin/produk')?.href, '/admin');
  assert.equal(resolveErrorRecoveryTarget('/tidak-ada'), null);
});

test('dedicated ErrorPage tsx, catch-all 404 route, and root ErrorBoundary wiring exist', () => {
  const errorPagePath = path.join(ROOT_DIR, 'src/pages/error/error-page.tsx');
  const errorRoutePath = path.join(ROOT_DIR, 'src/pages/error/error.route.tsx');
  const notFoundRoutePath = path.join(ROOT_DIR, 'src/pages/error/not-found.route.tsx');
  const routesPath = path.join(ROOT_DIR, 'src/routes.ts');
  const rootPath = path.join(ROOT_DIR, 'src/root.tsx');

  assert.ok(fs.existsSync(errorPagePath));
  assert.ok(fs.existsSync(errorRoutePath));
  assert.ok(fs.existsSync(notFoundRoutePath));

  const errorPageSrc = fs.readFileSync(errorPagePath, 'utf-8');
  assert.match(errorPageSrc, /data-testid="full-error-page"/);
  assert.match(errorPageSrc, /fixed inset-0/);
  assert.match(errorPageSrc, /gmg-header-surface/);
  assert.match(errorPageSrc, /bg-\[var\(--warna-header-bg\)\]/);
  assert.match(errorPageSrc, /data-testid="error-page-copy-btn"/);
  assert.match(errorPageSrc, /Informasi &amp; Penyebab Error|Informasi & Penyebab Error/);

  const routesSrc = fs.readFileSync(routesPath, 'utf-8');
  assert.match(routesSrc, /route\('auth',\s*'\.\/pages\/auth\/login\/route\.tsx'/);
  assert.match(routesSrc, /route\('error',\s*'\.\/pages\/error\/error\.route\.tsx'\)/);
  assert.match(routesSrc, /route\('\*',\s*'\.\/pages\/error\/not-found\.route\.tsx'\)/);

  const rootSrc = fs.readFileSync(rootPath, 'utf-8');
  assert.match(rootSrc, /ErrorPage/);
  assert.match(rootSrc, /SPLASH_PENDING_CLASS/);
});

test('single-fetch host mismatch detection prevents No result found for routeId crashes', () => {
  assert.equal(
    isRouteIdMismatchError('No result found for routeId "pages/public/beranda/route"'),
    true,
  );
  assert.equal(isRouteIdMismatchError('Network timeout'), false);

  const mismatchFormatted = formatRouteErrorDisplay({
    isRouteError: false,
    errorMessage: 'No result found for routeId "pages/public/beranda/route"',
  });
  assert.equal(mismatchFormatted.statusLabel, 'ROUTE MISMATCH');
  assert.equal(mismatchFormatted.isRouteMismatch, true);
  assert.ok(mismatchFormatted.suggestion);

  // /_.data and /error must never be rewritten under /admin or /developer
  const adminRootData = evaluateAdminHostRequest({
    hostname: 'admin.geosales.my.id',
    pathname: '/_.data',
    search: '?_routes=pages/public/beranda/route',
  });
  assert.equal(adminRootData.rewrittenUrl, undefined);

  const devAuthData = evaluateAdminHostRequest({
    hostname: 'dev.geosales.my.id',
    pathname: '/auth.data',
  });
  assert.equal(devAuthData.rewrittenUrl, undefined);

  const adminErrorPage = evaluateAdminHostRequest({
    hostname: 'admin.geosales.my.id',
    pathname: '/error',
  });
  assert.equal(adminErrorPage.rewrittenUrl, undefined);

  // /sales redirect strips leaked _routes parameter
  const salesRedirect = evaluateAdminHostRequest({
    hostname: 'geosales.my.id',
    pathname: '/sales',
    search: '?_routes=pages/public/beranda/route',
    method: 'GET',
  });
  assert.equal(salesRedirect.redirectUrl, '/');

  // Mismatch helper returns clean reload targets
  assert.equal(
    resolveSingleFetchHostMismatchRedirect({
      hostRole: 'sales',
      pathname: '/sales.data',
      search: '?_routes=pages/public/beranda/route',
    }),
    '/',
  );
  assert.equal(
    resolveSingleFetchHostMismatchRedirect({
      hostRole: 'sales',
      pathname: '/_.data',
      search: '?_routes=pages/sales/dashboard/route',
    }),
    '/',
  );
  assert.equal(
    resolveSingleFetchHostMismatchRedirect({
      hostRole: 'sales',
      pathname: '/presensi.data',
      search: '?_routes=pages/error/not-found.route',
      rewrittenUrl: '/sales/presensi.data?_routes=pages/error/not-found.route',
    }),
    '/presensi',
  );
  assert.equal(
    resolveSingleFetchHostMismatchRedirect({
      hostRole: 'official',
      pathname: '/_.data',
      search: '?_routes=pages/public/beranda/route',
    }),
    null,
  );
});

test('mobile sidebar drawer stacks cleanly above Leaflet map containers and disables map pointer events while open', () => {
  const globalCss = fs.readFileSync(path.join(ROOT_DIR, 'src/styles/global.css'), 'utf-8');
  const sidebarSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/layout/sidebar.tsx'), 'utf-8');
  const loginViewSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src/pages/admin/dashboard/components/admin-login-view.tsx'),
    'utf-8',
  );
  const pwaProviderSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/shared/pwa-provider.tsx'),
    'utf-8',
  );

  assert.match(globalCss, /html\.gmg-mobile-sidebar-open\s+\[data-map-root="true"\]/);
  assert.match(globalCss, /\.leaflet-container\s*\{[^}]*isolation:\s*isolate/);
  assert.match(sidebarSrc, /gmg-mobile-sidebar-open/);
  assert.match(sidebarSrc, /z-\[1250\]/);

  const mapFiles = [
    'src/pages/admin/crm/components/geomarketing-map.tsx',
    'src/pages/admin/database/components/klien-route-map.tsx',
    'src/pages/admin/presensi/components/management-route-map.tsx',
    'src/pages/sales/rute/components/sales-route-map.tsx',
  ];
  for (const rel of mapFiles) {
    const src = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf-8');
    assert.match(src, /data-map-root="true"/, `${rel} must tag root with data-map-root="true"`);
    assert.match(src, /z-\[1100\]/, `${rel} fullscreen layer must sit below sidebar z-[1250]`);
  }

  assert.doesNotMatch(loginViewSrc, /PWAInstallButton/);
  assert.match(pwaProviderSrc, /hostRole === 'login' \|\| isLoginPath/);
});
