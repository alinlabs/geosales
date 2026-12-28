import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { BLUEPRINT_GEOMARKETING_SEED } from '../fixtures/geomarketing-seed';
import { BLUEPRINT_PRINCIPAL_SEED } from '../fixtures/principal-seed';
import { mergeGeoMarketingPins } from '../../src/services/geomarketing-logic';
import {
  buildKlienMapPins,
  buildMitraMapPins,
  resolveDatabaseTab,
} from '../../src/pages/admin/database/lib/database-tabs';
import { isKlienPinKategori } from '../../src/pages/admin/database/lib/klien-kategori';
import {
  appendPrincipalHistory,
  updatePrincipalHistoryEntry,
} from '../../src/services/principal-logic';

test('resolveDatabaseTab memetakan tab klien, mitra, dan alias lama', () => {
  assert.equal(resolveDatabaseTab({ requestedTab: 'klien', canReadCrm: true }), 'klien');
  assert.equal(resolveDatabaseTab({ requestedTab: 'prospek', canReadCrm: true }), 'klien');
  assert.equal(resolveDatabaseTab({ requestedTab: 'peta', canReadCrm: true }), 'klien');
  assert.equal(resolveDatabaseTab({ requestedTab: 'mitra', canReadCrm: true }), 'mitra');
  assert.equal(resolveDatabaseTab({ requestedTab: 'principal', canReadCrm: true }), 'mitra');
  assert.equal(resolveDatabaseTab({ requestedTab: 'klien', canReadCrm: false }), 'mitra');
});

test('buildKlienMapPins mengembalikan seluruh titik klien (Lead, Prospek, Qualified, Klien, Dormant)', () => {
  const allPins = mergeGeoMarketingPins({
    savedPins: BLUEPRINT_GEOMARKETING_SEED,
    crmRecords: [],
  });
  const klienPins = buildKlienMapPins(allPins);
  assert.ok(klienPins.length > 0);
  for (const pin of klienPins) {
    assert.ok(isKlienPinKategori(pin.kategori));
  }
  const categories = new Set(klienPins.map((pin) => pin.kategori));
  assert.ok(categories.has('lead'));
  assert.ok(categories.has('prospek'));
  assert.ok(categories.has('qualified'));
  assert.ok(categories.has('klien'));
});

test('buildMitraMapPins menggabungkan principal & titik mitra tanpa duplikat', () => {
  const allPins = mergeGeoMarketingPins({
    savedPins: BLUEPRINT_GEOMARKETING_SEED,
    crmRecords: [],
  });
  const mitraPins = buildMitraMapPins({
    principals: BLUEPRINT_PRINCIPAL_SEED,
    allPins,
  });
  assert.ok(mitraPins.length >= BLUEPRINT_PRINCIPAL_SEED.length);
  for (const pin of mitraPins) {
    assert.equal(pin.kategori, 'mitra_strategis');
    assert.ok(Number.isFinite(pin.latitude));
    assert.ok(Number.isFinite(pin.longitude));
  }
  const uniqueNames = new Set(
    mitraPins.map((p) => p.namaLokasi.trim().toLowerCase()),
  );
  assert.equal(uniqueNames.size, mitraPins.length);
});

test('halaman daftar Klien & Mitra menampilkan peta secara default dan menyediakan tombol Tutup Peta / Tampilkan Peta sejajar judul', () => {
  const databaseRouteSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/database/route.tsx'),
    'utf8',
  );
  assert.ok(databaseRouteSrc.includes('useState(true)'));
  assert.ok(databaseRouteSrc.includes('btn-toggle-database-map'));
  assert.ok(databaseRouteSrc.includes("'Tutup Peta'"));
  assert.ok(databaseRouteSrc.includes("'Tampilkan Peta'"));
  // Nominal di atas Margin %, margin pakai font-light teks putih lembut (bukan profitSummary.textClass hijau)
  const untungIdx = databaseRouteSrc.indexOf('profitSummary.rataRataUntungRp');
  const marginIdx = databaseRouteSrc.indexOf("Margin{' '}");
  assert.ok(untungIdx > 0 && marginIdx > untungIdx);
  assert.equal(databaseRouteSrc.includes('profitSummary.textClass'), false);
});

test('komponen peta memakai MapControlsOverlay terstandar (full view di atas plus, Fit, Perluas, layer minimal/jalan/satelit), rotasi khusus rute, dan scrollWheelZoom nonaktif', () => {
  const overlaySrc = readFileSync(
    resolve(process.cwd(), 'src/components/shared/map-controls-overlay.tsx'),
    'utf8',
  );
  const geoMapSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/crm/components/geomarketing-map.tsx'),
    'utf8',
  );
  const routeMapSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/database/components/klien-route-map.tsx'),
    'utf8',
  );
  const mgmtRouteMapSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/presensi/components/management-route-map.tsx'),
    'utf8',
  );
  const salesRouteMapSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/sales/rute/components/sales-route-map.tsx'),
    'utf8',
  );

  // Full view button directly ABOVE zoom-in (+) inside shared MapControlsOverlay
  const fullIdx = overlaySrc.indexOf('data-testid={`${testIdPrefix}-fullscreen-toggle`}');
  const plusIdx = overlaySrc.indexOf('data-testid={`${testIdPrefix}-zoom-in`}');
  assert.ok(fullIdx > 0 && plusIdx > fullIdx);
  assert.ok(overlaySrc.includes('data-testid={resolvedFitTestId}'));
  assert.ok(overlaySrc.includes('data-testid={`${testIdPrefix}-expand-scope`}'));
  assert.ok(overlaySrc.includes("'minimal', 'jalan', 'satelit'"));
  assert.ok(overlaySrc.includes('<Scan'));
  assert.ok(overlaySrc.includes('<Maximize2'));
  assert.ok(overlaySrc.includes('<Maximize'));
  assert.equal(overlaySrc.includes('<span>Fit</span>'), false);
  assert.equal(overlaySrc.includes('Perluas Maksimal'), false);

  // All 4 maps mount MapControlsOverlay & default to minimal tiles
  assert.ok(geoMapSrc.includes('fitTestId="fit-all-pins"'));
  assert.ok(geoMapSrc.includes('testIdPrefix="map"'));
  assert.ok(routeMapSrc.includes('fitTestId="route-map-fit"'));
  assert.ok(routeMapSrc.includes('testIdPrefix="route-map"'));
  assert.ok(mgmtRouteMapSrc.includes('testIdPrefix="route-map"'));
  assert.ok(salesRouteMapSrc.includes('testIdPrefix="route-map"'));

  // Axis rotation ONLY on route detail map, NOT on database overview map
  assert.ok(routeMapSrc.includes('data-testid="route-map-rotate-controls"'));
  assert.ok(routeMapSrc.includes('data-testid="route-map-rotate-left"'));
  assert.ok(routeMapSrc.includes('data-testid="route-map-rotate-reset"'));
  assert.ok(routeMapSrc.includes('data-testid="route-map-rotate-right"'));
  assert.equal(geoMapSrc.includes('route-map-rotate'), false);
  assert.equal(geoMapSrc.includes('bearingDeg'), false);

  for (const src of [geoMapSrc, routeMapSrc, mgmtRouteMapSrc, salesRouteMapSrc]) {
    assert.ok(src.includes('<MapControlsOverlay'));
    assert.ok(src.includes('DEFAULT_MAP_TILE_MODE'));
    assert.ok(src.includes('aspect-[4/3]'));
    assert.equal(src.includes('scrollWheelZoom: true'), false);
    assert.ok(src.includes('scrollWheelZoom: false'));
    assert.ok(src.includes('touchZoom: true'));
    assert.ok(src.includes('doubleClickZoom: true'));
  }
});

test('detail Klien dan Mitra hanya menampilkan icon hapus di header serta memisahkan icon pensil edit untuk info detail & deskripsi', () => {
  const klienDetailSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/database/klien/detail/route.tsx'),
    'utf8',
  );
  const mitraDetailSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/database/mitra/detail/route.tsx'),
    'utf8',
  );

  // Header actions tidak lagi memiliki tombol Edit Info atau teks Hapus
  for (const src of [klienDetailSrc, mitraDetailSrc]) {
    assert.equal(src.includes('Edit Info'), false);
    assert.equal(src.includes('Batal Edit'), false);
    assert.equal(src.includes('<span>Hapus</span>'), false);
  }

  assert.ok(klienDetailSrc.includes('btn-hapus-klien'));
  assert.ok(klienDetailSrc.includes('btn-edit-klien-info'));
  assert.ok(klienDetailSrc.includes('btn-edit-klien-deskripsi'));
  assert.ok(klienDetailSrc.includes('btn-simpan-klien-deskripsi'));

  assert.ok(mitraDetailSrc.includes('btn-hapus-mitra'));
  assert.ok(mitraDetailSrc.includes('btn-edit-mitra-info'));
  assert.ok(mitraDetailSrc.includes('btn-edit-mitra-deskripsi'));
  assert.ok(mitraDetailSrc.includes('btn-simpan-mitra-deskripsi'));
});

test('form Informasi Pengguna klien menyediakan tombol Batal di sebelah kiri tombol Simpan', () => {
  const klienServicesSrc = readFileSync(
    resolve(
      process.cwd(),
      'src/pages/admin/database/components/klien-services-section.tsx',
    ),
    'utf8',
  );
  const batalIdx = klienServicesSrc.indexOf('btn-batal-informasi-pengguna');
  const simpanIdx = klienServicesSrc.indexOf('btn-simpan-informasi-pengguna');
  assert.ok(batalIdx > 0 && simpanIdx > batalIdx);
});

test('halaman detail Mitra memisahkan kolom Margin, menambah Minimum Order, menghapus sub lini di atas judul, dan menampilkan Spesialisasi di kiri Sub Lini Produk pada dropdown', () => {
  const mitraDetailDir = resolve(process.cwd(), 'src/pages/admin/database/mitra/detail');
  const mitraDetailSrc = [
    'route.tsx',
    'mitra-product-row.tsx',
    'mitra-product-form.tsx',
    'mitra-history-section.tsx',
    'use-mitra-product-history.ts',
  ]
    .map((f) => readFileSync(resolve(mitraDetailDir, f), 'utf8'))
    .join('\n');
  // Tidak ada kolom Untung / Margin atau sub-baris transisi khusus pada Keterangan
  assert.equal(mitraDetailSrc.includes('Untung / Margin'), false);
  assert.equal(mitraDetailSrc.includes('formatHistoryTransition'), false);
  // Tanpa teks label status di samping nominal Est. Keuntungan KPI
  assert.equal(mitraDetailSrc.includes('{formatRupiah(profitSummary.rataRataUntungRp)} · {profitSummary.label}'), false);
  // Urutan kolom tabel produk: Produk < Min < Harga Mitra < Harga Jual < Margin
  const tableStart = mitraDetailSrc.indexOf('data-testid="mitra-products-table"');
  const theadEnd = mitraDetailSrc.indexOf('</thead>', tableStart);
  assert.ok(tableStart > 0 && theadEnd > tableStart);
  const tableSrc = mitraDetailSrc.slice(tableStart, theadEnd);
  const idxProduk = tableSrc.indexOf('Produk\n');
  const idxMinOrder = tableSrc.indexOf('Min\n');
  const idxHargaMitra = tableSrc.indexOf('Harga Mitra\n');
  const idxHargaJual = tableSrc.indexOf('Harga Jual\n');
  const idxMargin = tableSrc.indexOf('Margin\n');
  assert.equal(tableSrc.includes('Minimum Order'), false);
  assert.ok(
    idxProduk > 0 &&
      idxMinOrder > idxProduk &&
      idxHargaMitra > idxMinOrder &&
      idxHargaJual > idxHargaMitra &&
      idxMargin > idxHargaJual,
  );
  // Tidak ada sub lini produk di atas nama produk (collapsed row)
  const rowStart = mitraDetailSrc.indexOf('mitra-product-row-');
  const detailStart = mitraDetailSrc.indexOf('mitra-product-detail-');
  const collapsedRowSrc = mitraDetailSrc.slice(rowStart, detailStart);
  assert.equal(collapsedRowSrc.includes('prod.kategoriProduk'), false);
  assert.ok(collapsedRowSrc.includes('specLabel'));
  assert.ok(collapsedRowSrc.includes('mitra-product-min-order-'));
  const minCellStart = collapsedRowSrc.indexOf('mitra-product-min-order-');
  const minCellEnd = collapsedRowSrc.indexOf('</td>', minCellStart);
  const minCellSrc = collapsedRowSrc.slice(minCellStart, minCellEnd);
  const minQtyPos = minCellSrc.indexOf("prod.minimumOrder.toLocaleString('id-ID')");
  const minUnitPos = minCellSrc.indexOf('{prod.satuan}');
  assert.ok(minQtyPos > 0 && minUnitPos > minQtyPos);
  assert.ok(minCellSrc.includes('font-semibold tabular-nums'));
  assert.ok(minCellSrc.includes('text-[11px] font-light text-[var(--warna-teks-sekunder)]'));
  // Dropdown menampilkan Spesialisasi tepat di sebelah kiri Sub Lini Produk
  const detailEnd = mitraDetailSrc.indexOf('</tr>', detailStart);
  const detailSrc = mitraDetailSrc.slice(detailStart, detailEnd);
  const ddSpecIdx = detailSrc.indexOf('Spesialisasi\n');
  const ddSubLiniIdx = detailSrc.indexOf('Sub Lini Produk\n');
  assert.ok(ddSpecIdx > 0 && ddSubLiniIdx > ddSpecIdx);
  // Form input Minimum Order, Margin % tersinkronisasi, & spesifikasi multi-baris
  assert.ok(mitraDetailSrc.includes('name="prdMinOrder"'));
  assert.ok(mitraDetailSrc.includes('name="prdMarginPersen"'));
  assert.ok(mitraDetailSrc.includes('computeHargaJualFromMarginPersen'));
  assert.ok(mitraDetailSrc.includes('prd-spek-list'));
  assert.ok(mitraDetailSrc.includes('btn-add-spek-row'));
  // Kolom Margin: nominal tebal di atas, persentase kecil tipis di bawah
  const marginCellStart = mitraDetailSrc.indexOf('mitra-product-margin-');
  const marginCellSrc = mitraDetailSrc.slice(marginCellStart, marginCellStart + 650);
  const nominalPos = marginCellSrc.indexOf('formatRupiah(prof.profitRp)');
  const pctPos = marginCellSrc.indexOf('prof.marginPersen).replace');
  assert.ok(nominalPos > 0 && pctPos > nominalPos);
  // Bullet spesifikasi jelas terbaca (bukan warna muted), teks & icon spesialisasi putih tipis, dan baris SKU-Satuan merata penuh
  assert.ok(collapsedRowSrc.includes('text-[11px] font-light text-[var(--warna-teks-sekunder)]'));
  assert.equal(collapsedRowSrc.includes('text-[var(--warna-aksen-emas)]'), false);
  assert.ok(detailSrc.includes('px-10'));
  assert.ok(detailSrc.includes('sm:justify-between'));
  assert.equal(detailSrc.includes('sm:text-right'), false);
  assert.ok(mitraDetailSrc.includes('mitra-product-specs-'));
  assert.ok(mitraDetailSrc.includes('list-disc space-y-1.5 pl-5 text-xs font-normal leading-relaxed text-[var(--warna-teks-utama)] marker:text-[var(--warna-teks-utama)]'));
  // Produk Terkait memakai Combobox tracking hisProdukId
  assert.ok(mitraDetailSrc.includes('<Combobox'));
  assert.ok(mitraDetailSrc.includes('name="hisProdukId"'));

  // Principal logic menyimpan & memperbarui produkId pada history
  const basePrincipal = BLUEPRINT_PRINCIPAL_SEED[0]!;
  const targetProd = basePrincipal.produk[0]!;
  const appended = appendPrincipalHistory(basePrincipal, {
    kategori: 'negosiasi',
    produkId: targetProd.id,
    detail: 'Follow-up pengiriman sampel dan penyesuaian SLA kuartal.',
    olehNama: 'Tim Internal',
  });
  assert.equal(appended.ok, true);
  if (appended.ok) {
    assert.equal(appended.record.riwayat[0]?.produkId, targetProd.id);
    assert.equal(appended.record.riwayat[0]?.produkNama, targetProd.namaProduk);

    const secondProd = basePrincipal.produk[1]!;
    const updated = updatePrincipalHistoryEntry(
      appended.record,
      appended.record.riwayat[0]!.id,
      {
        kategori: 'pembelian_po',
        produkId: secondProd.id,
        detail: 'Diperbarui ke PO perdana perangkat PC All-in-One.',
      },
    );
    assert.equal(updated.ok, true);
    if (updated.ok) {
      assert.equal(updated.record.riwayat[0]?.produkId, secondProd.id);
      assert.equal(updated.record.riwayat[0]?.produkNama, secondProd.namaProduk);
    }
  }
});

test('kedua peta mendukung pinch-zoom touchpad/cursor/touchscreen dan sidebar memprioritaskan Ruang Internal', () => {
  const geoMapSrc = readFileSync(
    resolve(process.cwd(), 'src/pages/admin/crm/components/geomarketing-map.tsx'),
    'utf8',
  );
  const routeMapSrc = [
    'src/pages/admin/database/components/klien-route-map.tsx',
    'src/pages/admin/database/components/klien-route-map-header.tsx',
    'src/pages/admin/database/components/klien-route-map-helpers.ts',
  ]
    .map((f) => readFileSync(resolve(process.cwd(), f), 'utf8'))
    .join('\n');
  const adminLayoutSrc = [
    'src/components/layout/admin-layout.tsx',
    'src/components/layout/admin-layout-main-body.tsx',
    'src/components/layout/admin-layout-header-main.tsx',
  ]
    .map((f) => readFileSync(resolve(process.cwd(), f), 'utf8'))
    .join('\n');

  for (const src of [geoMapSrc, routeMapSrc]) {
    assert.ok(src.includes('attachPinchZoomListeners'));
    assert.ok(src.includes('scrollWheelZoom: false'));
    assert.ok(src.includes('touchZoom: true'));
    assert.ok(src.includes('doubleClickZoom: true'));
    assert.ok(src.includes('touch-none'));
  }

  // Dashboard berada berdiri sendiri tanpa nama grup di atas Ruang Internal
  const dashIdx = adminLayoutSrc.indexOf("label: 'Dashboard'");
  const milestoneIdx = adminLayoutSrc.indexOf("label: 'Milestone'");
  assert.ok(dashIdx > 0 && milestoneIdx > dashIdx);
  const dashBlock = adminLayoutSrc.slice(dashIdx, milestoneIdx);
  assert.equal(dashBlock.includes('group:'), false);

  // Database berada tepat di bawah G-Drive di dalam grup Ruang Internal
  const gdriveIdx = adminLayoutSrc.indexOf("label: 'G-Drive'");
  const dbIdx = adminLayoutSrc.indexOf("label: 'Database'");
  assert.ok(gdriveIdx > 0 && dbIdx > gdriveIdx);
  const dbBlock = adminLayoutSrc.slice(dbIdx, dbIdx + 180);
  assert.ok(dbBlock.includes("group: 'Ruang Internal'"));

  // Halaman di luar Ruang Internal menampilkan placeholder terpusat
  assert.ok(adminLayoutSrc.includes('isRuangInternalAdminPath'));
  assert.ok(adminLayoutSrc.includes('admin-under-development'));
  assert.ok(adminLayoutSrc.includes('Masih dalam tahap pengembangan'));

  // Card rute tanpa icon Navigation di kiri judul, tanpa teks koordinat, dan estimasi disingkat "Est. XX Menit"
  assert.equal(routeMapSrc.includes('<Navigation'), false);
  assert.equal(routeMapSrc.includes('Koordinat Anda'), false);
  assert.equal(routeMapSrc.includes('Koordinat tujuan:'), false);
  assert.equal(routeMapSrc.includes('berkendara'), false);
  assert.ok(routeMapSrc.includes('Est. {formatDurationLabel(routeSummary.durationMinutes)}'));
  assert.ok(routeMapSrc.includes('Menit'));

  // Header sidebar menampilkan "Geo Sales" (propercase, tanpa kata Mitra) diikuti nama perusahaan mitra
  assert.ok(adminLayoutSrc.includes('Geo Sales'));
  assert.equal(adminLayoutSrc.includes('GEO MITRA SALES'), false);
  assert.ok(adminLayoutSrc.includes('partnerCompanyName'));
  assert.equal(adminLayoutSrc.includes('Ruang Kerja Internal'), false);

  // Grup Akses Lebih Cepat dengan 1 tombol Instal Aplikasi + kartu akun & tombol logout di bawah sidebar
  assert.ok(adminLayoutSrc.includes("title: 'Akses Lebih Cepat'"));
  assert.ok(adminLayoutSrc.includes('label: sidebarAppConfig.installLabel'));
  assert.ok(adminLayoutSrc.includes('sidebar-install-app-btn'));
  assert.ok(adminLayoutSrc.includes('sidebar-account-card'));
  assert.ok(adminLayoutSrc.includes('settingsAccountHref'));
  assert.ok(adminLayoutSrc.includes('sidebar-logout-btn'));

  // Standarisasi lebar & margin horizontal seluruh halaman admin agar selaras dengan header
  assert.equal(adminLayoutSrc.includes('max-w-6xl'), false);
  assert.equal(adminLayoutSrc.includes('lg:px-8'), false);
  assert.ok(adminLayoutSrc.includes('px-3.5 py-2 sm:gap-3 sm:px-6 sm:py-2.5'));
  assert.ok(adminLayoutSrc.includes('px-3.5 py-4 sm:px-6 sm:py-6'));
});


