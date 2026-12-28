import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  DEFAULT_GPS_ROUTE_PREFS,
  DEFAULT_NOTIFICATION_PREFS,
  SETTINGS_TABS,
  categorizeLocalStorageKey,
  formatBytes,
  isWithinDndWindow,
  measureStorageEntries,
  normalizeDisplayPrefs,
  normalizeGpsRoutePrefs,
  normalizeNotificationPrefs,
  parseDocumentCookies,
  resolveSettingsTab,
  shouldShowOsNotification,
} from '../../src/lib/utilitas/portal-preferences';
import {
  DEFAULT_UPLOAD_OPTIMIZATION_PREFS,
  clampUploadOptimizationPrefs,
  estimateUploadSizeAfterOptimization,
  shouldCompressForScope,
} from '../../src/lib/utilitas/image-compression';
import {
  MIN_ADMIN_PASSWORD_LENGTH,
  bootstrapFirstSuperAdmin,
  changeOwnAdminPassword,
  resetAdminAuthStoreForTest,
  updateOwnAdminProfile,
  verifyPasswordHash,
} from '../../src/services/admin-auth';

test('resolveSettingsTab memetakan 6 tab teks pengaturan secara akurat dengan fallback akun', () => {
  assert.deepEqual(
    SETTINGS_TABS.map((t) => t.id),
    ['akun', 'tampilan', 'pemberitahuan', 'gps', 'unggahan', 'penyimpanan'],
  );
  assert.equal(resolveSettingsTab('tampilan'), 'tampilan');
  assert.equal(resolveSettingsTab('PEMBERITAHUAN'), 'pemberitahuan');
  assert.equal(resolveSettingsTab('GPS'), 'gps');
  assert.equal(resolveSettingsTab('unggahan'), 'unggahan');
  assert.equal(resolveSettingsTab('penyimpanan'), 'penyimpanan');
  assert.equal(resolveSettingsTab('tidak-ada'), 'akun');
  assert.equal(resolveSettingsTab(null), 'akun');
});

test('normalizeGpsRoutePrefs memvalidasi interval berkala, radius checkpoint klien/customer baru, aturan mangkir 30 mnt/50m, dan estimasi waktu', () => {
  assert.deepEqual(normalizeGpsRoutePrefs(null), DEFAULT_GPS_ROUTE_PREFS);
  assert.equal(DEFAULT_GPS_ROUTE_PREFS.existingClientRadiusMeters, 150);
  assert.equal(DEFAULT_GPS_ROUTE_PREFS.newCustomerRadiusMeters, 100);
  assert.equal(DEFAULT_GPS_ROUTE_PREFS.mangkirRadiusMeters, 50);
  assert.equal(DEFAULT_GPS_ROUTE_PREFS.stationaryRadiusMeters, 50);
  assert.equal(DEFAULT_GPS_ROUTE_PREFS.mangkirMinutes, 30);
  assert.equal(DEFAULT_GPS_ROUTE_PREFS.normalAvgSpeedKmh, 30);
  assert.equal(DEFAULT_GPS_ROUTE_PREFS.delayToleranceMinutes, 15);
  assert.deepEqual(
    normalizeGpsRoutePrefs({
      enabled: false,
      intervalMinutes: 1,
      existingClientRadiusMeters: 20,
      newCustomerRadiusMeters: 15,
      mangkirRadiusMeters: 10,
      mangkirMinutes: 5,
      minDwellMinutes: 25,
      trafficMaxSpeedKmh: 99,
      normalAvgSpeedKmh: 120,
      delayToleranceMinutes: 2,
      offlineQueueEnabled: true,
    }),
    {
      enabled: false,
      intervalMinutes: 1,
      existingClientRadiusMeters: 50,
      newCustomerRadiusMeters: 35,
      mangkirRadiusMeters: 25,
      stationaryRadiusMeters: 25,
      mangkirMinutes: 10,
      minDwellMinutes: 10,
      trafficMaxSpeedKmh: 30,
      normalAvgSpeedKmh: 80,
      delayToleranceMinutes: 5,
      visitMatchRadiusMeters: 50,
      offlineQueueEnabled: true,
    },
  );
  // Alias lama tetap dipetakan dengan aman
  const legacyMapped = normalizeGpsRoutePrefs({
    stationaryRadiusMeters: 65,
    visitMatchRadiusMeters: 180,
  });
  assert.equal(legacyMapped.mangkirRadiusMeters, 65);
  assert.equal(legacyMapped.stationaryRadiusMeters, 65);
  assert.equal(legacyMapped.existingClientRadiusMeters, 180);
  assert.equal(legacyMapped.visitMatchRadiusMeters, 180);
});

test('normalizeDisplayPrefs memvalidasi bahasa, kepadatan, dan skala teks dengan aman', () => {
  assert.deepEqual(normalizeDisplayPrefs(null), {
    language: 'id',
    density: 'nyaman',
    fontScale: 'normal',
    reducedMotion: false,
    sidebarDefaultCollapsed: false,
  });
  assert.deepEqual(
    normalizeDisplayPrefs({
      language: 'en',
      density: 'ringkas',
      fontScale: 'besar',
      reducedMotion: true,
      sidebarDefaultCollapsed: true,
    }),
    {
      language: 'en',
      density: 'ringkas',
      fontScale: 'besar',
      reducedMotion: true,
      sidebarDefaultCollapsed: true,
    },
  );
});

test('isWithinDndWindow dan shouldShowOsNotification menangani jadwal normal dan lintas tengah malam', () => {
  assert.equal(isWithinDndWindow('23:30', true, '22:00', '06:00'), true);
  assert.equal(isWithinDndWindow('02:15', true, '22:00', '06:00'), true);
  assert.equal(isWithinDndWindow('06:00', true, '22:00', '06:00'), false);
  assert.equal(isWithinDndWindow('14:00', true, '22:00', '06:00'), false);
  assert.equal(isWithinDndWindow('23:30', false, '22:00', '06:00'), false);
  assert.equal(isWithinDndWindow('10:00', true, '09:00', '12:00'), true);
  assert.equal(isWithinDndWindow('13:00', true, '09:00', '12:00'), false);

  const prefs = normalizeNotificationPrefs({
    ...DEFAULT_NOTIFICATION_PREFS,
    osEnabled: true,
    dndEnabled: true,
    dndStart: '22:00',
    dndEnd: '06:00',
    channels: {
      keuangan: { inAppToast: true, osBanner: true },
      catatan_lampiran: { inAppToast: true, osBanner: false },
    },
  });

  assert.equal(shouldShowOsNotification(prefs, 'keuangan', '10:00'), true);
  assert.equal(shouldShowOsNotification(prefs, 'keuangan', '23:00'), false);
  assert.equal(shouldShowOsNotification(prefs, 'catatan_lampiran', '10:00'), false);
});

test('clampUploadOptimizationPrefs, shouldCompressForScope, dan estimasi hemat penyimpanan bekerja akurat', () => {
  const def = clampUploadOptimizationPrefs(null);
  assert.equal(def.enabled, true);
  assert.equal(def.maxDimensionPx, 1080);
  assert.equal(def.scopes.catatan, true);
  assert.equal(def.scopes.keuangan, true);
  assert.equal(def.scopes.gdriveImage, false);
  assert.equal(def.pdfCompression.mode, 'seimbang');

  const custom = clampUploadOptimizationPrefs({
    enabled: true,
    maxDimensionPx: 720,
    qualityPercent: 75,
    scopes: { catatan: false, gdriveImage: true },
    pdfCompression: { enabled: true, mode: 'maksimal', triggerMinMb: 5 },
  });
  assert.equal(shouldCompressForScope(custom, 'catatan'), false);
  assert.equal(shouldCompressForScope(custom, 'keuangan'), true);
  assert.equal(shouldCompressForScope(custom, 'gdriveImage'), true);
  assert.equal(shouldCompressForScope({ ...custom, enabled: false }, 'keuangan'), false);

  const est = estimateUploadSizeAfterOptimization({
    sampleImageMb: 4,
    samplePdfMb: 10,
    prefs: custom,
  });
  assert.ok(est.estimatedImageMb < 4 && est.imageSavedPercent > 40);
  assert.ok(est.estimatedPdfMb < 10 && est.pdfSavedPercent > 40);

  const noCompress = estimateUploadSizeAfterOptimization({
    sampleImageMb: 4,
    samplePdfMb: 10,
    prefs: {
      ...DEFAULT_UPLOAD_OPTIMIZATION_PREFS,
      enabled: false,
      pdfCompression: { enabled: false, mode: 'ringan', triggerMinMb: 2 },
    },
  });
  assert.equal(noCompress.imageSavedPercent, 0);
  assert.equal(noCompress.pdfSavedPercent, 0);
});

test('utilitas inspeksi penyimpanan browser memformat byte, mengelompokkan kunci, dan membaca cookies', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');

  assert.equal(categorizeLocalStorageKey('gmg_portal_display_prefs_v1'), 'preferensi');
  assert.equal(categorizeLocalStorageKey('gmg_admin_token'), 'sesi');
  assert.equal(categorizeLocalStorageKey('gmg_d1_cache_keuangan'), 'cache_data');
  assert.equal(categorizeLocalStorageKey('other_key'), 'lainnya');

  const measured = measureStorageEntries([
    { key: 'a', value: '1234' },
    { key: 'long_key_name', value: 'abcdefghij' },
  ]);
  assert.equal(measured.items[0]?.key, 'long_key_name');
  assert.equal(measured.totalBytes, (1 + 4 + 13 + 10) * 2);

  assert.deepEqual(parseDocumentCookies('gmg_theme=dark; foo=bar'), [
    { name: 'gmg_theme', bytes: 14 },
    { name: 'foo', bytes: 7 },
  ]);
  assert.deepEqual(parseDocumentCookies(''), []);
});

test('updateOwnAdminProfile dan changeOwnAdminPassword memverifikasi sandi lama dan menerapkan hash baru', async () => {
  resetAdminAuthStoreForTest();
  const oldPw = 'KataSandiAwal#2026';
  const newPw = 'KataSandiBaru!2027';
  assert.ok(oldPw.length >= MIN_ADMIN_PASSWORD_LENGTH);

  const boot = await bootstrapFirstSuperAdmin({
    email: 'admin@gmg.co.id',
    nama: 'Direktur Awal',
    password: oldPw,
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const updBad = updateOwnAdminProfile({
    actorUserId: boot.user.id,
    actorEmail: boot.user.email,
    nama: 'A',
  });
  assert.equal(updBad.ok, false);

  const updOk = updateOwnAdminProfile({
    actorUserId: boot.user.id,
    actorEmail: boot.user.email,
    nama: 'Direktur Baru GMG',
  });
  assert.equal(updOk.ok, true);
  if (updOk.ok) assert.equal(updOk.user.nama, 'Direktur Baru GMG');

  const wrongCur = changeOwnAdminPassword({
    actorUserId: boot.user.id,
    actorEmail: boot.user.email,
    currentPassword: 'SalahPassword#123',
    newPassword: newPw,
  });
  assert.equal(wrongCur.ok, false);
  if (!wrongCur.ok) assert.equal(wrongCur.status, 401);

  const samePw = changeOwnAdminPassword({
    actorUserId: boot.user.id,
    actorEmail: boot.user.email,
    currentPassword: oldPw,
    newPassword: oldPw,
  });
  assert.equal(samePw.ok, false);

  const shortPw = changeOwnAdminPassword({
    actorUserId: boot.user.id,
    actorEmail: boot.user.email,
    currentPassword: oldPw,
    newPassword: 'short',
  });
  assert.equal(shortPw.ok, false);

  const changed = changeOwnAdminPassword({
    actorUserId: boot.user.id,
    actorEmail: boot.user.email,
    currentPassword: oldPw,
    newPassword: newPw,
  });
  assert.equal(changed.ok, true);
  assert.equal(verifyPasswordHash(newPw, boot.user.passwordHash), true);
  assert.equal(verifyPasswordHash(oldPw, boot.user.passwordHash), false);
});

test('struktur halaman pengaturan memakai tab teks garis bawah tanpa inline style', () => {
  const files = [
    'src/pages/admin/pengaturan/route.tsx',
    'src/pages/admin/pengaturan/components/settings-switch.tsx',
    'src/pages/admin/pengaturan/components/tab-akun.tsx',
    'src/pages/admin/pengaturan/components/tab-tampilan.tsx',
    'src/pages/admin/pengaturan/components/tab-pemberitahuan.tsx',
    'src/pages/admin/pengaturan/components/tab-unggahan.tsx',
    'src/pages/admin/pengaturan/components/tab-penyimpanan.tsx',
  ];

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /style=\{\{/, `${file} tidak boleh memakai inline style`);
    assert.doesNotMatch(src, />\s*Batal\s*</, `${file} tidak boleh memakai tombol Batal di modal`);
  }

  const routeSrc = fs.readFileSync('src/pages/admin/pengaturan/route.tsx', 'utf8');
  assert.match(routeSrc, /flushContent/);
  assert.match(routeSrc, /role="tablist"/);
  assert.match(routeSrc, /border-b-2 border-\[var\(--warna-aksen-emas\)\]/);
  assert.match(routeSrc, /<TabAkun/);
  assert.match(routeSrc, /<TabTampilan/);
  assert.match(routeSrc, /<TabPemberitahuan/);
  assert.match(routeSrc, /<TabUnggahan/);
  assert.match(routeSrc, /<TabPenyimpanan/);
});

test('metadata.json tidak meminta izin otomatis di awal dan permintaan lokasi hanya dijalankan atas aksi pengguna', () => {
  const metadata = JSON.parse(fs.readFileSync('metadata.json', 'utf8')) as {
    requestFramePermissions?: string[];
  };
  assert.ok(
    Array.isArray(metadata.requestFramePermissions),
    'metadata.json harus memiliki array requestFramePermissions',
  );
  assert.deepEqual(
    metadata.requestFramePermissions,
    [],
    'metadata.json tidak boleh meminta izin kamera/lokasi/notifikasi di awal muat halaman',
  );

  const adminLayoutSrc = fs.readFileSync(
    'src/components/layout/admin-layout.tsx',
    'utf8',
  );
  assert.doesNotMatch(
    adminLayoutSrc,
    /navigator\.permissions\s*\.query/,
    'admin-layout tidak boleh menjalankan query izin geolokasi otomatis saat mount',
  );
  assert.match(adminLayoutSrc, /gmg:gps-tracking-activate/);

  const routeMapSrc = fs.readFileSync(
    'src/pages/admin/database/components/klien-route-map.tsx',
    'utf8',
  );
  assert.doesNotMatch(
    routeMapSrc,
    /navigator\.permissions\s*\.query/,
    'klien-route-map tidak boleh meminta lokasi otomatis saat mount',
  );

  const tabNotifSrc = fs.readFileSync(
    'src/pages/admin/pengaturan/components/tab-pemberitahuan.tsx',
    'utf8',
  );
  assert.match(tabNotifSrc, /navigator\.permissions/);
  assert.match(tabNotifSrc, /readBrowserNotificationPermission\(\)/);
  assert.match(tabNotifSrc, /requestBrowserNotificationPermission\(\)/);
});
