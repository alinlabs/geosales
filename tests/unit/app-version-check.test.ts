import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHardNavigationUrl,
  isDynamicImportChunkError,
  isNewBuildDetected,
  shouldAutoReloadForChunkError,
  shouldCheckAppVersion,
} from '../../src/lib/utilitas/app-version-check';

test('isNewBuildDetected hanya true jika kedua buildId terisi dan berbeda', () => {
  assert.equal(isNewBuildDetected('abc123', 'def456'), true);
  assert.equal(isNewBuildDetected('abc123', 'abc123'), false);
  assert.equal(isNewBuildDetected(null, 'def456'), false);
  assert.equal(isNewBuildDetected('abc123', ''), false);
});

test('shouldCheckAppVersion menghormati status online, visibilitas, force, dan interval', () => {
  assert.equal(
    shouldCheckAppVersion({ lastCheckedAtMs: 0, nowMs: 1000, isOnline: false, force: true }),
    false,
  );
  assert.equal(
    shouldCheckAppVersion({ lastCheckedAtMs: 1000, nowMs: 2000, isDocumentVisible: false }),
    false,
  );
  assert.equal(
    shouldCheckAppVersion({ lastCheckedAtMs: 1000, nowMs: 2000, force: true }),
    true,
  );
  assert.equal(
    shouldCheckAppVersion({ lastCheckedAtMs: 10_000, nowMs: 20_000, minIntervalMs: 25_000 }),
    false,
  );
  assert.equal(
    shouldCheckAppVersion({ lastCheckedAtMs: 10_000, nowMs: 40_000, minIntervalMs: 25_000 }),
    true,
  );
});

test('shouldAutoReloadForChunkError mencegah loop reload berulang dalam cooldown', () => {
  assert.equal(shouldAutoReloadForChunkError({ lastReloadAtMs: null, nowMs: 50_000 }), true);
  assert.equal(
    shouldAutoReloadForChunkError({ lastReloadAtMs: 45_000, nowMs: 50_000, cooldownMs: 15_000 }),
    false,
  );
  assert.equal(
    shouldAutoReloadForChunkError({ lastReloadAtMs: 30_000, nowMs: 50_000, cooldownMs: 15_000 }),
    true,
  );
});

test('isDynamicImportChunkError mengenali error chunk load Vite/ESM', () => {
  assert.equal(
    isDynamicImportChunkError(new Error('Failed to fetch dynamically imported module: /assets/a.js')),
    true,
  );
  assert.equal(isDynamicImportChunkError('Loading chunk 42 failed.'), true);
  assert.equal(isDynamicImportChunkError(new Error('Network timeout biasa')), false);
});

test('buildHardNavigationUrl hanya mengizinkan navigasi same-origin', () => {
  assert.equal(
    buildHardNavigationUrl('/admin/catatan?tab=semua#atas', 'https://app.gmg.id'),
    '/admin/catatan?tab=semua#atas',
  );
  assert.equal(
    buildHardNavigationUrl('https://evil.example/phish', 'https://app.gmg.id'),
    null,
  );
  assert.equal(
    buildHardNavigationUrl('javascript:alert(1)', 'https://app.gmg.id'),
    null,
  );
});
