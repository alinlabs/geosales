import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  MAX_STORED_NOTIFICATIONS,
  appendNotificationRecord,
  countUnreadNotifications,
  filterNotifications,
  formatRelativeTimeId,
  getNotificationSourceLabel,
  markAllNotificationsRead,
  markNotificationRead,
  normalizeStoredNotifications,
  removeNotificationRecord,
  sanitizeNotificationPath,
} from '../../src/lib/utilitas/notification-center';

test('sanitizeNotificationPath hanya mengizinkan path internal yang aman', () => {
  assert.equal(sanitizeNotificationPath('/admin/keuangan'), '/admin/keuangan');
  assert.equal(sanitizeNotificationPath('/admin/pengaturan?tab=akun'), '/admin/pengaturan?tab=akun');
  assert.equal(sanitizeNotificationPath('//evil.com'), undefined);
  assert.equal(sanitizeNotificationPath('javascript:alert(1)'), undefined);
  assert.equal(sanitizeNotificationPath('https://example.com'), undefined);
  assert.equal(sanitizeNotificationPath(''), undefined);
});

test('append, mark read, remove, dan filter notifikasi lokal bekerja akurat', () => {
  let list = normalizeStoredNotifications([]);
  list = appendNotificationRecord(
    list,
    {
      id: 'n1',
      title: 'Bukti Tersimpan',
      description: 'Nota belanja kantor berhasil diunggah.',
      status: 'sukses',
      mediaKind: 'image',
      sourcePath: '/admin/keuangan',
    },
    '2026-12-20T06:00:00.000Z',
  );
  list = appendNotificationRecord(
    list,
    {
      id: 'n2',
      title: 'Gagal Sinkronisasi',
      description: 'Koneksi Worker sedang terputus.',
      status: 'error',
      mediaKind: 'sync',
      sourcePath: '/admin/pengaturan',
    },
    '2026-12-20T06:05:00.000Z',
  );

  assert.equal(list.length, 2);
  assert.equal(list[0]?.id, 'n2');
  assert.equal(countUnreadNotifications(list), 2);

  assert.equal(
    filterNotifications(list, { tab: 'sukses' }).map((i) => i.id).join(','),
    'n1',
  );
  assert.equal(
    filterNotifications(list, { tab: 'error' }).map((i) => i.id).join(','),
    'n2',
  );
  assert.equal(
    filterNotifications(list, { tab: 'semua', query: 'nota' }).map((i) => i.id).join(','),
    'n1',
  );

  list = markNotificationRead(list, 'n2');
  assert.equal(countUnreadNotifications(list), 1);
  assert.equal(
    filterNotifications(list, { tab: 'belum_dibaca' }).map((i) => i.id).join(','),
    'n1',
  );

  list = markAllNotificationsRead(list);
  assert.equal(countUnreadNotifications(list), 0);

  list = removeNotificationRecord(list, 'n1');
  assert.equal(list.length, 1);
  assert.equal(list[0]?.id, 'n2');
});

test('appendNotificationRecord membatasi riwayat maksimal MAX_STORED_NOTIFICATIONS', () => {
  let list = normalizeStoredNotifications([]);
  for (let i = 0; i < MAX_STORED_NOTIFICATIONS + 20; i += 1) {
    list = appendNotificationRecord(list, {
      id: `item-${i}`,
      title: `Notif ${i}`,
      status: 'info',
    });
  }
  assert.equal(list.length, MAX_STORED_NOTIFICATIONS);
  assert.equal(list[0]?.id, `item-${MAX_STORED_NOTIFICATIONS + 19}`);
});

test('formatRelativeTimeId dan getNotificationSourceLabel memberi format ramah Bahasa Indonesia', () => {
  const now = Date.parse('2026-12-20T06:10:00.000Z');
  assert.equal(formatRelativeTimeId('2026-12-20T06:09:55.000Z', now), 'Baru saja');
  assert.equal(formatRelativeTimeId('2026-12-20T06:09:20.000Z', now), '40 dtk lalu');
  assert.equal(formatRelativeTimeId('2026-12-20T06:05:00.000Z', now), '5 mnt lalu');
  assert.equal(formatRelativeTimeId('2026-12-20T04:10:00.000Z', now), '2 jam lalu');
  assert.equal(formatRelativeTimeId('2026-12-19T06:10:00.000Z', now), 'Kemarin');

  assert.equal(getNotificationSourceLabel('/admin/dokumen'), 'G-Drive');
  assert.equal(getNotificationSourceLabel('/admin/keuangan'), 'Keuangan');
  assert.equal(getNotificationSourceLabel('/admin/pengaturan'), 'Pengaturan');
  assert.equal(getNotificationSourceLabel(undefined), null);
});

test('header sidebar menampilkan Geo Sales dengan nama perusahaan mitra dan ikon notifikasi terhubung ke halaman /admin/notifikasi', () => {
  const layoutSrc = fs.readFileSync('src/components/layout/admin-layout.tsx', 'utf8');
  assert.match(layoutSrc, />\s*Geo Sales\s*</);
  assert.doesNotMatch(layoutSrc, /GEO MITRA SALES/);
  assert.match(layoutSrc, /\{partnerCompanyName\}/);
  assert.doesNotMatch(layoutSrc, />\s*Galaksi Mitra Gemilang\s*</);
  assert.match(layoutSrc, /<SidebarNotificationBell/);
  assert.match(layoutSrc, /normalizedAdminPath !== '\/admin\/notifikasi'/);

  const bellSrc = fs.readFileSync('src/components/layout/sidebar-notification-bell.tsx', 'utf8');
  assert.match(bellSrc, /to="\/admin\/notifikasi"/);
  assert.match(bellSrc, /Lihat Semua Notifikasi/);
  assert.match(bellSrc, /createPortal/);
  assert.doesNotMatch(bellSrc, /style=\{\{/);

  const pageSrc = fs.readFileSync('src/pages/admin/notifikasi/route.tsx', 'utf8');
  assert.match(pageSrc, /flushContent/);
  assert.match(pageSrc, /variant="danger"/);
  assert.doesNotMatch(pageSrc, />\s*Batal\s*</);
  assert.doesNotMatch(pageSrc, /style=\{\{/);
});

test('floating card notifikasi berada di atas kontrol peta, di bawah modal, dan menutup otomatis saat scroll atau popup lain dibuka', () => {
  const bellSrc = fs.readFileSync('src/components/layout/sidebar-notification-bell.tsx', 'utf8');
  const modalSrc = fs.readFileSync('src/components/ui/modal.tsx', 'utf8');
  const selectSrc = fs.readFileSync('src/components/ui/select.tsx', 'utf8');
  const actionMenuSrc = fs.readFileSync('src/components/ui/action-menu.tsx', 'utf8');

  const bellZMatch = bellSrc.match(/z-\[(\d+)\]/);
  const modalZMatch = modalSrc.match(/z-\[(\d+)\]/);
  const selectZMatch = selectSrc.match(/zIndex:\s*(\d+)/);
  const actionMenuZMatch = actionMenuSrc.match(/zIndex:\s*(\d+)/);

  assert.ok(bellZMatch, 'Popover notifikasi harus memiliki z-index eksplisit');
  assert.ok(modalZMatch, 'Modal harus memiliki z-index eksplisit');
  assert.ok(selectZMatch, 'Select portal harus memiliki zIndex eksplisit');
  assert.ok(actionMenuZMatch, 'ActionMenu portal harus memiliki zIndex eksplisit');

  const bellZ = Number(bellZMatch[1]);
  const modalZ = Number(modalZMatch[1]);
  const selectZ = Number(selectZMatch[1]);
  const actionMenuZ = Number(actionMenuZMatch[1]);

  assert.ok(bellZ > 1000, `Popover notifikasi (${bellZ}) harus di atas kontrol peta (400) dan menu inline (1000)`);
  assert.ok(modalZ > bellZ, `Modal (${modalZ}) harus di atas popover notifikasi (${bellZ})`);
  assert.ok(selectZ > modalZ, `Select dropdown (${selectZ}) harus di atas modal (${modalZ})`);
  assert.ok(actionMenuZ > modalZ, `ActionMenu (${actionMenuZ}) harus di atas modal (${modalZ})`);

  assert.match(bellSrc, /addEventListener\('scroll',\s*handleScroll,\s*true\)/);
  assert.match(bellSrc, /addEventListener\('wheel',\s*handleWheel/);
  assert.match(bellSrc, /addEventListener\('pointerdown',\s*handlePointerDown,\s*true\)/);
  assert.match(bellSrc, /addEventListener\('focusin',\s*handleFocusIn,\s*true\)/);
  assert.match(bellSrc, /MutationObserver/);
  assert.match(bellSrc, /useLocation/);
});

test('semua menu floating header, database, dan dokumen memakai portal zIndex 1100 agar tidak tertimpa kontrol peta', () => {
  const fileGroups: Array<{ label: string; files: string[] }> = [
    { label: 'src/components/shared/data-io-menu.tsx', files: ['src/components/shared/data-io-menu.tsx'] },
    { label: 'src/pages/admin/database/components/legend-info-popover.tsx', files: ['src/pages/admin/database/components/legend-info-popover.tsx'] },
    { label: 'src/pages/admin/dokumen/components/dokumen-tambah-menu.tsx', files: ['src/pages/admin/dokumen/components/dokumen-tambah-menu.tsx'] },
    { label: 'src/pages/admin/dokumen/components/dokumen-view-menu.tsx', files: ['src/pages/admin/dokumen/components/dokumen-view-menu.tsx'] },
    {
      label: 'src/components/layout/admin-layout.tsx',
      files: [
        'src/components/layout/admin-layout.tsx',
        'src/components/layout/admin-layout-search-bar.tsx',
        'src/components/layout/admin-layout-hooks.ts',
      ],
    },
  ];

  for (const { label: file, files: groupFiles } of fileGroups) {
    const src = groupFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(src, /createPortal\(/, `${file} wajib merender popup lewat createPortal`);
    assert.match(src, /zIndex:\s*1100/, `${file} wajib memakai zIndex: 1100 di atas kontrol peta (400)`);
    assert.match(src, /data-floating-popup="true"/, `${file} wajib menandai data-floating-popup="true"`);
  }

  for (const { label: file, files: groupFiles } of [
    fileGroups[0]!,
    fileGroups[1]!,
    fileGroups[4]!,
  ]) {
    const src = groupFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(src, /FLOATING_POPUP_OPEN_EVENT/, `${file} wajib menyinkronkan event penutupan popup lain`);
  }
});


