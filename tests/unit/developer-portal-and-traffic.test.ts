import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateTrafficSummary,
  buildTrafficSeries,
  DEFAULT_TRAFFIC_CONTROLS,
  filterTrafficEvents,
  sanitizeTrackedPath,
  shouldBlockForMaintenance,
  shouldTrackTrafficPath,
  type TrafficEvent,
} from '@/lib/developer/traffic-metrics';
import {
  evaluateAdminHostRequest,
  resolveSharedCookieDomain,
} from '@/lib/keamanan/admin-host';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import {
  buildAdminLoginRedirectUrl,
  parseAuthPortalMode,
  resolveDefaultPortalHome,
  resolvePostLoginRedirectForRequest,
  resolveSafePostLoginRedirect,
} from '@/lib/keamanan/admin-route-guard';
import {
  clearTrafficEvents,
  getTrafficSnapshot,
  recordTrafficEvent,
  updateTrafficControls,
} from '@/services/traffic-monitor';

test('dev.geosales.my.id mengarahkan root ke /developer, /login|/auth ke login.geosales.my.id/auth?role=dev, dan terisolasi dari host lain', () => {
  const root = evaluateAdminHostRequest({
    hostname: 'dev.geosales.my.id',
    pathname: '/',
    strictHostEnforced: true,
  });
  assert.equal(root.hostRole, 'developer');
  assert.equal(root.isDeveloperHost, true);
  assert.equal(root.rewrittenUrl, '/developer');

  const logRoute = evaluateAdminHostRequest({
    hostname: 'dev.geosales.my.id',
    pathname: '/log',
    strictHostEnforced: true,
  });
  assert.equal(logRoute.rewrittenUrl, '/developer/log');

  const login = evaluateAdminHostRequest({
    hostname: 'dev.geosales.my.id',
    pathname: '/login',
    strictHostEnforced: true,
  });
  assert.equal(login.redirectUrl, 'https://login.geosales.my.id/auth?role=dev');

  // Strict mode blocks /developer on official, sales, and admin domains
  for (const host of ['official.geosales.my.id', 'geosales.my.id', 'admin.geosales.my.id']) {
    const blocked = evaluateAdminHostRequest({
      hostname: host,
      pathname: '/developer',
      strictHostEnforced: true,
    });
    assert.equal(blocked.blockReasonStatus, 404, `Harusnya 404 pada ${host}`);
  }

  assert.equal(resolveSharedCookieDomain('dev.geosales.my.id'), '.geosales.my.id');
});

test('permission dan redirect peran developer terpisah rapi dari sales dan admin mitra', () => {
  const devUser = { role: 'developer' as const, aktif: true };
  assert.equal(canPerformAdminAction(devUser, 'developer:access'), true);
  assert.equal(canPerformAdminAction(devUser, 'traffic:read'), true);
  assert.equal(canPerformAdminAction(devUser, 'traffic:manage'), true);
  assert.equal(canPerformAdminAction(devUser, 'audit:read'), true);

  for (const role of ['sales', 'viewer', 'editor', 'admin', 'super_admin'] as const) {
    assert.equal(canPerformAdminAction({ role, aktif: true }, 'developer:access'), false);
    assert.equal(canPerformAdminAction({ role, aktif: true }, 'traffic:manage'), false);
  }

  assert.equal(parseAuthPortalMode('developer'), 'developer');
  assert.equal(parseAuthPortalMode('dev'), 'developer');
  assert.equal(resolveDefaultPortalHome('developer'), '/developer');

  assert.equal(
    buildAdminLoginRedirectUrl('https://dev.geosales.my.id/log'),
    'https://login.geosales.my.id/auth?role=dev',
  );
  assert.equal(
    buildAdminLoginRedirectUrl('http://localhost:3000/developer/kontrol'),
    '/auth?role=dev',
  );

  assert.equal(
    resolveSafePostLoginRedirect('admin', '/developer/kontrol'),
    '/admin',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'developer',
      rawTarget: '/developer/log',
      requestUrl: 'https://login.geosales.my.id/api/admin/login',
    }),
    'https://dev.geosales.my.id/log',
  );
  assert.equal(
    resolvePostLoginRedirectForRequest({
      role: 'developer',
      rawTarget: '/developer',
      requestUrl: 'http://localhost:3000/api/admin/login',
    }),
    '/developer',
  );
});

test('traffic-metrics menyaring aset, menjaga akses developer saat maintenance, dan menghitung metrik akurat', () => {
  assert.equal(sanitizeTrackedPath('/api/admin/account?token=secret#hash'), '/api/admin/account');
  assert.equal(shouldTrackTrafficPath('/assets/app.js'), false);
  assert.equal(shouldTrackTrafficPath('/api/developer/traffic'), false);
  assert.equal(shouldTrackTrafficPath('/admin'), true);

  const maintControls = {
    ...DEFAULT_TRAFFIC_CONTROLS,
    maintenanceOfficial: true,
    maintenanceSales: true,
    maintenanceAdmin: true,
  };
  assert.equal(
    shouldBlockForMaintenance({ hostRole: 'official', pathname: '/', controls: maintControls }),
    true,
  );
  assert.equal(
    shouldBlockForMaintenance({ hostRole: 'sales', pathname: '/sales/rute', controls: maintControls }),
    true,
  );
  assert.equal(
    shouldBlockForMaintenance({ hostRole: 'admin', pathname: '/admin', controls: maintControls }),
    true,
  );
  // Never lock out developer, login, or APIs
  assert.equal(
    shouldBlockForMaintenance({ hostRole: 'developer', pathname: '/developer', controls: maintControls }),
    false,
  );
  assert.equal(
    shouldBlockForMaintenance({ hostRole: 'sales', pathname: '/login', controls: maintControls }),
    false,
  );
  assert.equal(
    shouldBlockForMaintenance({ hostRole: 'admin', pathname: '/api/admin/login', controls: maintControls }),
    false,
  );

  const nowMs = Date.now();
  const sample: TrafficEvent[] = [
    {
      id: '1',
      method: 'GET',
      path: '/',
      hostRole: 'official',
      hostname: 'official.geosales.my.id',
      statusCode: 200,
      statusGroup: '2xx',
      durationMs: 120,
      clientTag: 'c1',
      timestampMs: nowMs - 60_000,
      timestampIso: new Date(nowMs - 60_000).toISOString(),
    },
    {
      id: '2',
      method: 'POST',
      path: '/api/admin/login',
      hostRole: 'sales',
      hostname: 'geosales.my.id',
      statusCode: 500,
      statusGroup: '5xx',
      durationMs: 950,
      clientTag: 'c2',
      timestampMs: nowMs - 30_000,
      timestampIso: new Date(nowMs - 30_000).toISOString(),
    },
  ];
  const filtered = filterTrafficEvents(sample, { windowMinutes: 15, nowMs });
  assert.equal(filtered.length, 2);

  const summary = aggregateTrafficSummary(filtered, { windowMinutes: 15, slowThresholdMs: 800 });
  assert.equal(summary.totalRequests, 2);
  assert.equal(summary.slowRequests, 1);
  assert.equal(summary.uniqueClients, 2);
  assert.equal(summary.errorRatePercent, 50);
  assert.equal(summary.statusCounts['2xx'], 1);
  assert.equal(summary.statusCounts['5xx'], 1);

  const series = buildTrafficSeries(filtered, { windowMinutes: 15, bucketCount: 6, nowMs });
  assert.equal(series.length, 6);
  assert.equal(series.reduce((sum, b) => sum + b.total, 0), 2);
});

test('traffic-monitor merekam request nyata, memperbarui kontrol, dan membersihkan buffer', () => {
  clearTrafficEvents();
  const updated = updateTrafficControls({
    trackingEnabled: true,
    maintenanceOfficial: false,
    slowThresholdMs: 500,
  });
  assert.equal(updated.slowThresholdMs, 500);

  const ev = recordTrafficEvent({
    method: 'GET',
    pathname: '/sales/rute?debug=1',
    hostRole: 'sales',
    hostname: 'geosales.my.id',
    statusCode: 200,
    durationMs: 60,
    clientIp: '10.0.0.5',
  });
  assert.ok(ev);
  assert.equal(ev.path, '/sales/rute');

  const snap = getTrafficSnapshot({ windowMinutes: 15 });
  assert.equal(snap.summary.totalRequests, 1);
  assert.equal(snap.recentEvents[0]?.hostRole, 'sales');

  const cleared = clearTrafficEvents();
  assert.equal(cleared, 1);
  assert.equal(getTrafficSnapshot({ windowMinutes: 15 }).summary.totalRequests, 0);
});
