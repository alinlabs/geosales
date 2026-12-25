import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAppInstalled,
  detectStandaloneDisplayMode,
  getStandaloneDisplayMediaQueries,
  loadInstalledAppsMap,
  markAppInstalled,
  matchInstalledRelatedApps,
  parseInstalledAppsMap,
  PWA_INSTALLED_STORAGE_KEY,
  PWA_RELATED_MANIFEST_URLS,
  resolveAppInstalledStatus,
  resolveLoginInstallAppKey,
  saveInstalledAppsMap,
  shouldShowInstallButtonForApp,
} from '../../src/lib/pwa/install-state';

test('detectStandaloneDisplayMode detects all standalone display modes, iOS standalone, and Android TWA referrer', () => {
  const queries = getStandaloneDisplayMediaQueries();
  assert.ok(queries.length >= 4);

  for (const activeQuery of queries) {
    assert.equal(
      detectStandaloneDisplayMode({
        matchMedia: (q) => ({ matches: q === activeQuery }),
        navigatorStandalone: false,
        referrer: '',
      }),
      true,
      `Expected true for ${activeQuery}`,
    );
  }

  assert.equal(
    detectStandaloneDisplayMode({
      matchMedia: () => ({ matches: false }),
      navigatorStandalone: true,
      referrer: '',
    }),
    true,
  );

  assert.equal(
    detectStandaloneDisplayMode({
      matchMedia: () => ({ matches: false }),
      navigatorStandalone: false,
      referrer: 'android-app://com.geomitra.sales',
    }),
    true,
  );

  assert.equal(
    detectStandaloneDisplayMode({
      matchMedia: () => ({ matches: false }),
      navigatorStandalone: false,
      referrer: 'https://geosales.my.id/',
    }),
    false,
  );
});

test('installed apps map persists, parses, marks, and clears per app key independently', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  let map = markAppInstalled({}, 'admin', 'appinstalled', '2026-12-25T00:00:00.000Z');
  map = markAppInstalled(map, 'sales', 'prompt_accepted', '2026-12-25T01:00:00.000Z');
  saveInstalledAppsMap(map, mockStorage);

  assert.ok(store.has(PWA_INSTALLED_STORAGE_KEY));
  const loaded = loadInstalledAppsMap(mockStorage);
  assert.equal(loaded.admin?.source, 'appinstalled');
  assert.equal(loaded.sales?.source, 'prompt_accepted');
  assert.equal(loaded.developer, undefined);
  assert.equal(loaded.public, undefined);

  const cleared = clearAppInstalled(loaded, 'sales');
  assert.equal(cleared.sales, undefined);
  assert.equal(cleared.admin?.source, 'appinstalled');

  const malformed = parseInstalledAppsMap(
    JSON.stringify({
      admin: { installedAtIso: '2026-12-25T00:00:00.000Z', source: 'related_apps' },
      unknownApp: { installedAtIso: '2026-12-25T00:00:00.000Z', source: 'appinstalled' },
      sales: { installedAtIso: '', source: 'appinstalled' },
      developer: { installedAtIso: '2026-12-25T02:00:00.000Z', source: 'bogus' },
    }),
  );
  assert.equal(malformed.admin?.source, 'related_apps');
  assert.equal(malformed.sales, undefined);
  assert.equal(malformed.developer?.source, 'appinstalled');
  assert.deepEqual(parseInstalledAppsMap('not-json'), {});
});

test('matchInstalledRelatedApps identifies each PWA variant by manifest URL or id', () => {
  const matched = matchInstalledRelatedApps([
    { platform: 'webapp', url: PWA_RELATED_MANIFEST_URLS.admin },
    { platform: 'webapp', url: 'https://geosales.my.id/sales/manifest.webmanifest' },
    { platform: 'webapp', id: '/developer' },
    { platform: 'webapp', url: 'https://official.geosales.my.id/manifest.webmanifest' },
    { platform: 'play', url: PWA_RELATED_MANIFEST_URLS.sales },
  ]);
  assert.deepEqual(matched.sort(), ['admin', 'developer', 'public', 'sales']);

  assert.deepEqual(
    matchInstalledRelatedApps([
      { platform: 'webapp', url: 'https://admin.geosales.my.id/admin/manifest.webmanifest' },
    ]),
    ['admin'],
  );
});

test('resolveAppInstalledStatus and shouldShowInstallButtonForApp enforce per-app and standalone hiding', () => {
  const installedMap = markAppInstalled(
    {},
    'admin',
    'appinstalled',
    '2026-12-25T00:00:00.000Z',
  );

  // Admin is installed, viewed in browser tab -> hide admin install button, show sales install button
  assert.equal(
    resolveAppInstalledStatus({
      appKey: 'admin',
      activeAppKey: 'admin',
      isStandalone: false,
      installedApps: installedMap,
      hasDeferredPromptForApp: false,
    }).installed,
    true,
  );
  assert.equal(
    shouldShowInstallButtonForApp({
      appKey: 'admin',
      activeAppKey: 'admin',
      isStandalone: false,
      installedApps: installedMap,
      hasDeferredPromptForApp: false,
    }),
    false,
  );
  assert.equal(
    shouldShowInstallButtonForApp({
      appKey: 'sales',
      activeAppKey: 'admin',
      isStandalone: false,
      installedApps: installedMap,
      hasDeferredPromptForApp: false,
    }),
    true,
  );

  // If browser fires beforeinstallprompt for admin again, stale installed flag clears
  assert.equal(
    resolveAppInstalledStatus({
      appKey: 'admin',
      activeAppKey: 'admin',
      isStandalone: false,
      installedApps: installedMap,
      hasDeferredPromptForApp: true,
    }).installed,
    false,
  );
  assert.equal(
    shouldShowInstallButtonForApp({
      appKey: 'admin',
      activeAppKey: 'admin',
      isStandalone: false,
      installedApps: installedMap,
      hasDeferredPromptForApp: true,
    }),
    true,
  );

  // When running inside ANY installed standalone window, no install button may appear
  assert.equal(
    shouldShowInstallButtonForApp({
      appKey: 'sales',
      activeAppKey: 'admin',
      isStandalone: true,
      installedApps: installedMap,
      hasDeferredPromptForApp: true,
    }),
    false,
  );
  assert.equal(
    resolveAppInstalledStatus({
      appKey: 'admin',
      activeAppKey: 'admin',
      isStandalone: true,
      installedApps: {},
      hasDeferredPromptForApp: false,
    }).source,
    'standalone',
  );
});

test('resolveLoginInstallAppKey maps authMode and hostRole to the matching app variant', () => {
  assert.equal(resolveLoginInstallAppKey('sales', 'other'), 'sales');
  assert.equal(resolveLoginInstallAppKey('admin', 'sales'), 'admin');
  assert.equal(resolveLoginInstallAppKey('developer', 'sales'), 'developer');
  assert.equal(resolveLoginInstallAppKey('all', 'sales'), 'sales');
  assert.equal(resolveLoginInstallAppKey('all', 'admin'), 'admin');
  assert.equal(resolveLoginInstallAppKey('all', 'developer'), 'developer');
  assert.equal(resolveLoginInstallAppKey(undefined, 'other'), 'public');
});
