import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_PWA_APP_KEYS,
  PWA_APP_CONFIGS,
  buildPwaManifestObject,
  isPwaStaticAssetPath,
  resolvePwaAppForPath,
  resolvePwaAppKeyForPath,
  shouldBypassPublicSw,
} from '../../src/lib/pwa/pwa-config';
import { evaluateAdminHostRequest } from '../../src/lib/keamanan/admin-host';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

test('resolvePwaAppKeyForPath maps public, login, admin, developer, and sales routes accurately', () => {
  assert.equal(resolvePwaAppKeyForPath('/'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/login'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/auth'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/login', 'sales'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/auth', 'sales'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/', 'login'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/katalog-solusi'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/berita/artikel-pertama'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/admin'), 'admin');
  assert.equal(resolvePwaAppKeyForPath('/admin/'), 'admin');
  assert.equal(resolvePwaAppKeyForPath('/admin/keuangan/123'), 'admin');
  assert.equal(resolvePwaAppKeyForPath('/developer'), 'developer');
  assert.equal(resolvePwaAppKeyForPath('/developer/log'), 'developer');
  assert.equal(resolvePwaAppKeyForPath('/sales'), 'sales');
  assert.equal(resolvePwaAppKeyForPath('/sales/presensi'), 'sales');
  assert.equal(resolvePwaAppKeyForPath('/sales/rute'), 'sales');
  assert.equal(resolvePwaAppKeyForPath('/', 'sales'), 'sales');
  assert.equal(resolvePwaAppKeyForPath('/', 'developer'), 'developer');
  assert.equal(resolvePwaAppKeyForPath('/', 'admin'), 'admin');
  assert.equal(resolvePwaAppKeyForPath('/admin-other'), 'public');
  assert.equal(resolvePwaAppKeyForPath('/sales-other'), 'public');
});

test('all 4 PWA apps have distinct identities, scopes, favicons, backgrounds, and valid short_names', () => {
  const ids = new Set<string>();
  const startUrls = new Set<string>();
  const manifestUrls = new Set<string>();
  const swUrls = new Set<string>();

  for (const key of ALL_PWA_APP_KEYS) {
    const cfg = PWA_APP_CONFIGS[key];
    assert.ok(cfg.shortName.length <= 12, `${key} shortName exceeds 12 chars`);
    assert.ok(!ids.has(cfg.id), `duplicate id ${cfg.id}`);
    assert.ok(!startUrls.has(cfg.startUrl), `duplicate startUrl ${cfg.startUrl}`);
    assert.ok(!manifestUrls.has(cfg.manifestUrl), `duplicate manifestUrl ${cfg.manifestUrl}`);
    assert.ok(!swUrls.has(cfg.swUrl), `duplicate swUrl ${cfg.swUrl}`);
    ids.add(cfg.id);
    startUrls.add(cfg.startUrl);
    manifestUrls.add(cfg.manifestUrl);
    swUrls.add(cfg.swUrl);

    assert.ok(
      cfg.startUrl.startsWith(cfg.scope),
      `${key} start_url must sit inside scope`,
    );

    const faviconPath = path.join(PUBLIC_DIR, cfg.favicon.slice(1));
    assert.ok(fs.existsSync(faviconPath), `missing favicon ${faviconPath}`);
  }

  assert.equal(PWA_APP_CONFIGS.public.favicon, '/gambar/logo/official.ico');
  assert.equal(PWA_APP_CONFIGS.admin.favicon, '/gambar/logo/official.ico');
  assert.equal(PWA_APP_CONFIGS.developer.favicon, '/gambar/logo/official.ico');
  assert.equal(PWA_APP_CONFIGS.sales.favicon, '/gambar/logo/sales.ico');

  assert.equal(PWA_APP_CONFIGS.public.backgroundColor, '#ffffff');
  assert.equal(PWA_APP_CONFIGS.admin.backgroundColor, '#ffffff');
  assert.equal(PWA_APP_CONFIGS.developer.backgroundColor, '#ffffff');
  assert.equal(PWA_APP_CONFIGS.sales.backgroundColor, '#dc0003');
});

test('static webmanifest files match config and all referenced icons and SWs exist on disk', () => {
  for (const key of ALL_PWA_APP_KEYS) {
    const cfg = PWA_APP_CONFIGS[key];
    const manifestPath = path.join(PUBLIC_DIR, cfg.manifestUrl.slice(1));
    assert.ok(fs.existsSync(manifestPath), `missing manifest ${manifestPath}`);

    const actual = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    const expected = buildPwaManifestObject(key);
    assert.deepEqual(actual, expected);

    const anySizes = actual.icons
      .filter((i: { purpose: string }) => i.purpose === 'any')
      .map((i: { sizes: string }) => i.sizes);
    assert.ok(anySizes.includes('192x192'), `${key} needs 192x192 any icon`);
    assert.ok(anySizes.includes('512x512'), `${key} needs 512x512 any icon`);

    const maskableSizes = actual.icons
      .filter((i: { purpose: string }) => i.purpose === 'maskable')
      .map((i: { sizes: string }) => i.sizes);
    assert.ok(maskableSizes.includes('512x512'), `${key} needs 512x512 maskable icon`);

    for (const icon of actual.icons) {
      assert.notEqual(icon.purpose, 'any maskable', 'must separate any and maskable purposes');
      const iconPath = path.join(PUBLIC_DIR, icon.src.slice(1));
      assert.ok(fs.existsSync(iconPath), `missing icon ${iconPath}`);
    }

    const appleIconPath = path.join(PUBLIC_DIR, cfg.appleTouchIcon.slice(1));
    assert.ok(fs.existsSync(appleIconPath), `missing apple touch icon ${appleIconPath}`);

    const swPath = path.join(PUBLIC_DIR, cfg.swUrl.slice(1));
    assert.ok(fs.existsSync(swPath), `missing service worker ${swPath}`);
  }
});

test('shouldBypassPublicSw protects admin, developer, sales, api, dev, and legacy management routes', () => {
  assert.equal(shouldBypassPublicSw('/'), false);
  assert.equal(shouldBypassPublicSw('/layanan'), false);
  assert.equal(shouldBypassPublicSw('/admin'), true);
  assert.equal(shouldBypassPublicSw('/admin/keuangan'), true);
  assert.equal(shouldBypassPublicSw('/developer'), true);
  assert.equal(shouldBypassPublicSw('/developer/log'), true);
  assert.equal(shouldBypassPublicSw('/sales'), true);
  assert.equal(shouldBypassPublicSw('/sales/rute'), true);
  assert.equal(shouldBypassPublicSw('/api/admin/session'), true);
  assert.equal(shouldBypassPublicSw('/_dev/design-system'), true);
  assert.equal(shouldBypassPublicSw('/management'), true);
});

test('resolvePwaAppForPath returns full config and admin host allows PWA static assets', () => {
  assert.equal(resolvePwaAppForPath('/admin').manifestUrl, '/admin/manifest.webmanifest');
  assert.equal(resolvePwaAppForPath('/developer').manifestUrl, '/developer/manifest.webmanifest');
  assert.equal(resolvePwaAppForPath('/sales').manifestUrl, '/sales/manifest.webmanifest');
  assert.equal(resolvePwaAppForPath('/').manifestUrl, '/manifest.webmanifest');
  assert.equal(isPwaStaticAssetPath('/admin/manifest.webmanifest'), true);
  assert.equal(isPwaStaticAssetPath('/developer/manifest.webmanifest'), true);
  assert.equal(isPwaStaticAssetPath('/developer/sw.js'), true);
  assert.equal(isPwaStaticAssetPath('/sales/sw.js'), true);
  assert.equal(isPwaStaticAssetPath('/icons/sales-192x192.png'), true);
  assert.equal(isPwaStaticAssetPath('/admin'), false);

  const hostEval = evaluateAdminHostRequest({
    hostname: 'admin.pt-gmg.com',
    pathname: '/manifest.webmanifest',
    adminHostname: 'admin.pt-gmg.com',
    strictHostEnforced: true,
  });
  assert.equal(hostEval.rewrittenUrl, undefined);

  const singleDomainAdmin = evaluateAdminHostRequest({
    hostname: 'pt-gmg.com',
    pathname: '/admin',
    adminHostname: 'admin.pt-gmg.com',
    strictHostEnforced: true,
  });
  assert.equal(singleDomainAdmin.blockReasonStatus, undefined);
});

test('pages/admin directory exists and legacy pages/management directory was removed', () => {
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'src/pages/admin')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'src/pages/management')), false);
});
