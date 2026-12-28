import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  buildRakFolderOptions,
  DEFAULT_DOKUMEN_RAK_FOLDERS,
  ensureRakOptionIncluded,
  extractUniqueCategoriesFromItems,
  resolveDefaultRakFolder,
  sanitizeRakFolderName,
} from '@/lib/utilitas/dokumen-rak';
import {
  BRAND_LAZY_SIZES,
  isAdminLoginUrl,
  isAdminRoutePath,
  resolveLazyLoaderModeClass,
  resolveRouteTransitionScope,
  shouldShowTransitionLoader,
} from '@/lib/utilitas/lazy-loader';

test('sanitizeRakFolderName membersihkan karakter terlarang Google Drive dan merapikan spasi', () => {
  assert.equal(sanitizeRakFolderName('  Kontrak / 2027:*?"<>|  Q1  '), 'Kontrak 2027 Q1');
  assert.equal(sanitizeRakFolderName('   '), '');
  assert.equal(sanitizeRakFolderName('A'.repeat(120)).length, 80);
});

test('buildRakFolderOptions saat tersinkron ke Google Drive hanya memakai folder aktual + folder custom tanpa menyuntikkan preset palsu', () => {
  const syncedOptions = buildRakFolderOptions({
    remoteSynced: true,
    remoteFolders: ['Proyek Alpha', 'Arsip 2026'],
    hasRemoteRootFiles: false,
    customFolders: [],
    docCategories: [],
  });
  assert.deepEqual(
    syncedOptions.map((o) => o.value),
    ['Arsip 2026', 'Proyek Alpha'],
  );
  assert.equal(resolveDefaultRakFolder(syncedOptions), 'Arsip 2026');

  // Setelah user membuat folder custom baru, otomatis masuk menjadi opsi juga
  const withCustom = buildRakFolderOptions({
    remoteSynced: true,
    remoteFolders: ['Proyek Alpha', 'Arsip 2026'],
    hasRemoteRootFiles: false,
    customFolders: ['Klien Baru 2027', 'proyek alpha'],
  });
  assert.deepEqual(
    withCustom.map((o) => o.value),
    ['Arsip 2026', 'Klien Baru 2027', 'Proyek Alpha'],
  );

  // Jika folder Drive benar-benar kosong, fallback aman ke Umum
  const emptyDrive = buildRakFolderOptions({
    remoteSynced: true,
    remoteFolders: [],
    hasRemoteRootFiles: false,
  });
  assert.deepEqual(
    emptyDrive.map((o) => o.value),
    ['Umum'],
  );

  // Jika ada berkas di root folder Drive, sertakan Umum
  const withRootFiles = buildRakFolderOptions({
    remoteSynced: true,
    remoteFolders: ['Keuangan'],
    hasRemoteRootFiles: true,
  });
  assert.deepEqual(
    withRootFiles.map((o) => o.value),
    ['Keuangan', 'Umum'],
  );
});

test('buildRakFolderOptions saat mode lokal/offline menggabungkan default dengan folder custom dan kategori dokumen', () => {
  const offline = buildRakFolderOptions({
    remoteSynced: false,
    customFolders: ['Divisi HR'],
    docCategories: ['Vendor 2027', 'umum'],
  });
  const values = offline.map((o) => o.value);
  for (const def of DEFAULT_DOKUMEN_RAK_FOLDERS) {
    assert.ok(values.includes(def), `Default "${def}" harus ada di mode lokal`);
  }
  assert.ok(values.includes('Divisi HR'));
  assert.ok(values.includes('Vendor 2027'));
  assert.equal(
    values.filter((v) => v.toLowerCase() === 'umum').length,
    1,
    'Tidak boleh duplikat case-insensitive',
  );
});

test('ensureRakOptionIncluded dan extractUniqueCategoriesFromItems bekerja konsisten', () => {
  const base = [{ value: 'Arsip', label: 'Arsip' }];
  assert.deepEqual(ensureRakOptionIncluded(base, 'arsip'), base);
  assert.deepEqual(ensureRakOptionIncluded(base, 'Custom Baru'), [
    { value: 'Custom Baru', label: 'Custom Baru' },
    { value: 'Arsip', label: 'Arsip' },
  ]);

  const extracted = extractUniqueCategoriesFromItems([
    { category: 'Pajak' },
    { kategoriRak: 'pajak' },
    { kategoriRak: 'Akta / SK' },
    { category: '' },
  ]);
  assert.deepEqual(extracted, ['Akta SK', 'Pajak']);
});

test('google.gs, worker.js, API, dan halaman dokumen mendukung list_folders serta input custom rak', () => {
  const gs = fs.readFileSync('public/code/google.gs', 'utf8');
  assert.match(gs, /function handleListFolders_\(/);
  assert.match(gs, /action === 'list_folders'/);
  assert.match(gs, /folders:\s*folders/);

  const worker = fs.readFileSync('public/code/cloudflare/worker.js', 'utf8');
  assert.match(worker, /'list_folders'/);

  const api = fs.readFileSync('src/pages/api/admin/gdrive-apps-script/route.ts', 'utf8');
  assert.match(api, /'list_folders'/);
  assert.match(api, /list_fallback/);

  const tambah = fs.readFileSync('src/pages/admin/dokumen/tambah/route.tsx', 'utf8');
  assert.match(tambah, /allowCustomValue/);
  assert.match(tambah, /useGdriveRakOptions/);

  const ubah = fs.readFileSync('src/pages/admin/dokumen/ubah/route.tsx', 'utf8');
  assert.match(ubah, /allowCustomValue/);
  assert.match(ubah, /useGdriveRakOptions/);

  const select = fs.readFileSync('src/components/ui/select.tsx', 'utf8');
  assert.match(select, /allowCustomValue/);
});

test('helper BrandLazyLoader menghitung dimensi cincin emas, mode tampilan, dan delay transisi halaman secara akurat', () => {
  for (const spec of Object.values(BRAND_LAZY_SIZES)) {
    assert.ok(spec.ringPx > spec.logoPx, 'Cincin emas harus lebih besar dari logo');
    assert.ok(spec.radius > 0);
    assert.ok(spec.circumference > 0);
  }

  assert.match(resolveLazyLoaderModeClass('inline'), /inline-flex/);
  assert.match(resolveLazyLoaderModeClass('block'), /flex w-full/);
  assert.match(resolveLazyLoaderModeClass('overlay'), /absolute inset-0/);
  assert.match(resolveLazyLoaderModeClass('overlay'), /bg-\[var\(--warna-permukaan\)\]/);
  assert.doesNotMatch(resolveLazyLoaderModeClass('overlay'), /backdrop-blur/);
  assert.match(resolveLazyLoaderModeClass('panel'), /absolute inset-0/);
  assert.match(resolveLazyLoaderModeClass('panel'), /bg-\[var\(--warna-permukaan\)\]/);
  assert.doesNotMatch(resolveLazyLoaderModeClass('panel'), /backdrop-blur/);
  assert.match(resolveLazyLoaderModeClass('fullscreen'), /fixed inset-0/);
  assert.match(resolveLazyLoaderModeClass('fullscreen'), /bg-\[var\(--warna-permukaan\)\]/);
  assert.doesNotMatch(resolveLazyLoaderModeClass('fullscreen'), /backdrop-blur/);
  assert.doesNotMatch(resolveLazyLoaderModeClass('overlay', true), /backdrop-blur/);
  assert.doesNotMatch(resolveLazyLoaderModeClass('panel', true), /backdrop-blur/);

  assert.equal(isAdminRoutePath('/admin'), true);
  assert.equal(isAdminRoutePath('/admin/keuangan'), true);
  assert.equal(isAdminRoutePath('/administrator'), false);
  assert.equal(isAdminLoginUrl('/admin', '?auth=login'), true);
  assert.equal(isAdminLoginUrl('/admin', ''), false);

  assert.equal(resolveRouteTransitionScope('/admin', '/admin/keuangan'), 'panel');
  assert.equal(
    resolveRouteTransitionScope('/admin/database', '/admin/database/klien/1'),
    'panel',
  );
  assert.equal(resolveRouteTransitionScope('/sales', '/sales/rute'), 'panel');
  assert.equal(resolveRouteTransitionScope('/sales/presensi', '/sales/klien'), 'panel');
  assert.equal(resolveRouteTransitionScope('/', '/layanan'), 'panel');
  assert.equal(resolveRouteTransitionScope('/layanan', '/berita/contoh'), 'panel');
  assert.equal(resolveRouteTransitionScope('/katalog-solusi', '/tentang'), 'panel');
  assert.equal(resolveRouteTransitionScope('/', '/admin'), 'fullscreen');
  assert.equal(resolveRouteTransitionScope('/', '/login'), 'fullscreen');
  assert.equal(resolveRouteTransitionScope('/sales', '/login'), 'fullscreen');
  assert.equal(resolveRouteTransitionScope('/admin/keuangan', '/'), 'fullscreen');
  assert.equal(
    resolveRouteTransitionScope('/admin', '/admin', '?auth=login', ''),
    'fullscreen',
  );
  assert.equal(
    resolveRouteTransitionScope('/admin/keuangan', '/admin', '', '?auth=login'),
    'fullscreen',
  );

  assert.equal(shouldShowTransitionLoader('idle', 500, 150), false);
  assert.equal(shouldShowTransitionLoader('loading', 100, 150), false);
  assert.equal(shouldShowTransitionLoader('loading', 150, 150), true);
  assert.equal(shouldShowTransitionLoader('loading', 300, 150), true);

  const loaderSrc = fs.readFileSync('src/components/feedback/brand-lazy-loader.tsx', 'utf8');
  assert.doesNotMatch(loaderSrc, /showCardBadge/);
  assert.doesNotMatch(loaderSrc, /rounded-xl border/);
  assert.doesNotMatch(loaderSrc, /blur-\[2px\]/);

  const root = fs.readFileSync('src/root.tsx', 'utf8');
  assert.match(root, /<RouteTransitionLoader scope="fullscreen" \/>/);

  const publicLayout = fs.readFileSync('src/components/layout/public-layout.tsx', 'utf8');
  assert.match(
    publicLayout,
    /<Header[\s\S]*?<div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">[\s\S]*?<RouteTransitionLoader scope="panel" \/>/,
  );

  const adminLayout = fs.readFileSync('src/components/layout/admin-layout.tsx', 'utf8');
  assert.match(adminLayout, /<RouteTransitionLoader scope="panel" \/>/);
  assert.match(
    adminLayout,
    /<\/header>[\s\S]*?<div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">[\s\S]*?<RouteTransitionLoader scope="panel" \/>/,
  );

  const wrappedCardPages = [
    'src/pages/admin/dokumen/ubah/route.tsx',
    'src/pages/admin/dokumen/tambah/route.tsx',
    'src/pages/admin/catatan/detail/route.tsx',
    'src/pages/admin/catatan/ubah/route.tsx',
    'src/pages/admin/milestone/detail/route.tsx',
    'src/pages/admin/milestone/ubah/route.tsx',
    'src/pages/admin/keuangan/detail/route.tsx',
    'src/pages/admin/keuangan/ubah/route.tsx',
    'src/pages/admin/database/klien/detail/route.tsx',
    'src/pages/admin/database/mitra/detail/route.tsx',
  ];
  for (const page of wrappedCardPages) {
    const content = fs.readFileSync(page, 'utf8');
    assert.doesNotMatch(
      content,
      /<Card[^>]*>\s*<BrandLazyLoader/,
      `${page} masih membungkus BrandLazyLoader di dalam Card`,
    );
  }
});
