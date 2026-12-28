import test from 'node:test';
import assert from 'node:assert/strict';
import { BLUEPRINT_PRINCIPAL_SEED } from '../fixtures/principal-seed';
import {
  MITRA_SPESIALISASI_OPTIONS,
  appendPrincipalHistory,
  buildPrincipalCsv,
  computeHargaJualFromMarginPersen,
  computePrincipalPriceRange,
  computePrincipalProfitSummary,
  computePrincipalSummary,
  computeProductMarginPersen,
  computeProductProfitRp,
  createPrincipalRecord,
  deletePrincipalHistoryEntry,
  evaluateProductProfitability,
  filterPrincipalRecords,
  formatCompactRupiahRange,
  getMitraSpesialisasiLabel,
  normalizePrincipalRecord,
  normalizePrincipalStatus,
  removePrincipalProduct,
  resolvePrincipalKontakInfo,
  resolvePrincipalSpesialisasi,
  resolveProductSpesialisasi,
  updatePrincipalHistoryEntry,
  updatePrincipalProfile,
  upsertPrincipalProduct,
} from '@/services/principal-logic';

test('createPrincipalRecord memvalidasi input wajib dan membuat catatan history pendaftaran awal', () => {
  const invalid = createPrincipalRecord({
    namaPrincipal: 'A',
    kategoriUtama: 'IT',
    tierKemitraan: 'distributor_resmi',
    statusKerjasama: 'aktif',
    kotaNegara: 'Jakarta',
    namaPic: 'Budi',
    jabatanPic: 'Manager',
    kontak: '081234',
    createdByNama: 'Harry',
  });
  assert.equal(invalid.ok, false);

  const created = createPrincipalRecord({
    namaPrincipal: 'PT Mitra Server Jaya',
    kategoriUtama: 'Server & Storage',
    tierKemitraan: 'distributor_resmi',
    statusKerjasama: 'aktif',
    kotaNegara: 'Jakarta Pusat, Indonesia',
    namaPic: 'Dewi Lestari',
    jabatanPic: 'Channel Manager',
    kontak: '0812-8800-9911',
    catatanUmum: 'Term TOP 14 hari untuk proyek enterprise.',
    createdByNama: 'Harry Manaek Gultom',
    createdAtIso: '2026-12-01T08:00:00.000Z',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.record.produk.length, 0);
  assert.equal(created.record.riwayat.length, 1);
  assert.equal(created.record.riwayat[0]?.kategori, 'pendaftaran');
  assert.equal(created.record.riwayat[0]?.statusBaru, 'aktif');
});

test('upsertPrincipalProduct menambah produk dengan harga dan mencatat pembaruan harga ke history secara append-only', () => {
  const baseRes = createPrincipalRecord({
    namaPrincipal: 'PT IndoCore OEM',
    kategoriUtama: 'IFP & PC AIO',
    tierKemitraan: 'oem_factory',
    statusKerjasama: 'lead',
    kotaNegara: 'Bekasi',
    namaPic: 'Hendra',
    jabatanPic: 'Director',
    kontak: '0811-1234-5678',
    createdByNama: 'Harry',
    createdAtIso: '2026-12-01T08:00:00.000Z',
  });
  assert.equal(baseRes.ok, true);
  if (!baseRes.ok) return;

  const addedRes = upsertPrincipalProduct(baseRes.record, {
    id: 'prd-1',
    namaProduk: 'IFP 75 Inch 4K',
    sku: 'IC-75',
    kategoriProduk: 'Hardware Pendidikan',
    satuan: 'Unit',
    hargaPrincipalRp: 25_000_000,
    hargaJualRp: 32_000_000,
    garansiSla: '3 Tahun',
    updatedByNama: 'Harry',
    nowIso: '2026-12-02T09:00:00.000Z',
  });
  assert.equal(addedRes.ok, true);
  if (!addedRes.ok) return;

  assert.equal(addedRes.record.produk.length, 1);
  assert.equal(addedRes.record.riwayat.length, 2);
  assert.equal(addedRes.record.riwayat[0]?.kategori, 'produk_baru');
  assert.equal(addedRes.record.riwayat[0]?.hargaBaruRp, 25_000_000);

  // Update harga produk -> wajib mencatat hargaLamaRp & hargaBaruRp ke riwayat baru
  const repricedRes = upsertPrincipalProduct(addedRes.record, {
    id: 'prd-1',
    namaProduk: 'IFP 75 Inch 4K',
    sku: 'IC-75',
    kategoriProduk: 'Hardware Pendidikan',
    satuan: 'Unit',
    hargaPrincipalRp: 23_500_000,
    hargaJualRp: 31_000_000,
    catatanPerubahan: 'Diskon volume kuartal 1',
    updatedByNama: 'Harry',
    nowIso: '2026-12-05T10:00:00.000Z',
  });
  assert.equal(repricedRes.ok, true);
  if (!repricedRes.ok) return;

  assert.equal(repricedRes.record.produk[0]?.hargaPrincipalRp, 23_500_000);
  assert.equal(repricedRes.record.riwayat.length, 3);
  assert.equal(repricedRes.record.riwayat[0]?.kategori, 'pembaruan_harga');
  assert.equal(repricedRes.record.riwayat[0]?.hargaLamaRp, 25_000_000);
  assert.equal(repricedRes.record.riwayat[0]?.hargaBaruRp, 23_500_000);
  assert.ok(repricedRes.record.riwayat[0]?.detail.includes('Diskon volume kuartal 1'));

  // Hapus produk tetap menambah catatan di history
  const afterRemove = removePrincipalProduct(
    repricedRes.record,
    'prd-1',
    'Harry',
    '2026-12-06T11:00:00.000Z',
  );
  assert.equal(afterRemove.produk.length, 0);
  assert.equal(afterRemove.riwayat.length, 4);
});

test('updatePrincipalProfile dan appendPrincipalHistory menjaga urutan kronologis riwayat tanpa menimpa catatan lama', () => {
  const baseRes = createPrincipalRecord({
    namaPrincipal: 'PT PrintPro',
    kategoriUtama: 'Printing Mesin',
    tierKemitraan: 'authorized_partner',
    statusKerjasama: 'lead',
    kotaNegara: 'Tangerang',
    namaPic: 'Darmawan',
    jabatanPic: 'Manager',
    kontak: '0815-6640-1182',
    createdByNama: 'Harry',
    createdAtIso: '2026-12-01T08:00:00.000Z',
  });
  assert.equal(baseRes.ok, true);
  if (!baseRes.ok) return;

  const updatedProfile = updatePrincipalProfile(baseRes.record, {
    namaPrincipal: 'PT PrintPro',
    kategoriUtama: 'Printing Mesin',
    tierKemitraan: 'authorized_partner',
    statusKerjasama: 'prioritas',
    kotaNegara: 'Tangerang',
    namaPic: 'Darmawan',
    jabatanPic: 'Manager',
    kontak: '0815-6640-1182',
    catatanUmum: 'MOU sewa fleet disepakati.',
    updatedByNama: 'Harry',
    nowIso: '2026-12-03T14:00:00.000Z',
  });
  assert.equal(updatedProfile.ok, true);
  if (!updatedProfile.ok) return;

  assert.equal(updatedProfile.record.riwayat.length, 2);
  assert.equal(updatedProfile.record.riwayat[0]?.statusLama, 'lead');
  assert.equal(updatedProfile.record.riwayat[0]?.statusBaru, 'prioritas');

  const appended = appendPrincipalHistory(updatedProfile.record, {
    kategori: 'pembelian_po',
    judul: 'PO Pertama Mesin A3',
    produkNama: 'Mesin A3 Color 35 ppm',
    detail: 'Penerbitan PO 2 unit sewa fleet kantor pusat.',
    olehNama: 'Harry',
    nowIso: '2026-12-04T15:00:00.000Z',
  });
  assert.equal(appended.ok, true);
  if (!appended.ok) return;

  assert.equal(appended.record.riwayat.length, 3);
  assert.equal(appended.record.riwayat[0]?.judul, 'PO Pertama Mesin A3');
  assert.equal(appended.record.riwayat[2]?.kategori, 'pendaftaran');
});

test('filterPrincipalRecords, computePrincipalSummary, margin, priceRange, dan buildPrincipalCsv bekerja konsisten pada seed', () => {
  const normalized = BLUEPRINT_PRINCIPAL_SEED.map(normalizePrincipalRecord);
  const summary = computePrincipalSummary(normalized);
  assert.equal(summary.totalPrincipal, 4);
  assert.equal(summary.aktifDanMou, 3);
  assert.equal(summary.totalProduk, 7);
  assert.ok(summary.totalRiwayat >= 9);
  assert.ok(summary.rataRataMarginPersen > 15);

  assert.equal(computeProductMarginPersen(20_000_000, 25_000_000), 20);
  const range = computePrincipalPriceRange(normalized[0]!.produk);
  assert.deepEqual(range, { minRp: 7_450_000, maxRp: 24_500_000 });

  // Filter berdasarkan nama produk di dalam principal
  const byProduct = filterPrincipalRecords(normalized, { q: 'Rack Server 2U' });
  assert.equal(byProduct.length, 1);
  assert.equal(byProduct[0]?.id, 'prc-seed-netsphere-dist');

  // Filter berdasarkan catatan history
  const byHistory = filterPrincipalRecords(normalized, {
    q: 'Uji Sampel Warna',
  });
  assert.equal(byHistory.length, 1);
  assert.equal(byHistory[0]?.id, 'prc-seed-karya-cetak');

  const csv = buildPrincipalCsv(normalized);
  assert.ok(csv.includes('Nama Principal'));
  assert.ok(csv.includes('PT IndoCore Display & OEM Factory'));
  assert.ok(csv.includes('24.500.000'));
});

test('profitabilitas produk, format rentang harga, resolusi kontak terstruktur, migrasi kategori lama, dan edit/hapus history Mitra bekerja benar', () => {
  assert.equal(normalizePrincipalStatus('evaluasi'), 'lead');
  assert.equal(normalizePrincipalStatus('nonaktif'), 'lead');
  assert.equal(normalizePrincipalStatus('aktif'), 'aktif');
  assert.equal(normalizePrincipalStatus('mou_kontrak'), 'prioritas');
  assert.equal(normalizePrincipalStatus('Prioritas'), 'prioritas');
  assert.equal(computeProductProfitRp(10_000_000, 14_000_000), 4_000_000);
  assert.equal(evaluateProductProfitability(10_000_000, 14_000_000).status, 'menguntungkan');
  assert.equal(evaluateProductProfitability(10_000_000, 11_000_000).status, 'tipis');
  assert.equal(evaluateProductProfitability(10_000_000, 9_500_000).status, 'rugi');
  assert.equal(evaluateProductProfitability(10_000_000, 0).status, 'belum_diatur');

  assert.equal(
    formatCompactRupiahRange({ minRp: 7_450_000, maxRp: 24_500_000 }),
    'Rp 7,5 – 24,5 Jt',
  );
  assert.equal(formatCompactRupiahRange({ minRp: 3_600_000, maxRp: 3_600_000 }), 'Rp 3,6 Jt');
  assert.equal(formatCompactRupiahRange(null), '—');

  const profitSummary = computePrincipalProfitSummary(BLUEPRINT_PRINCIPAL_SEED[0]!.produk);
  assert.equal(profitSummary.totalProduk, 2);
  assert.equal(profitSummary.status, 'menguntungkan');
  assert.ok((profitSummary.rataRataMarginPersen ?? 0) >= 20);

  const legacyInfo = resolvePrincipalKontakInfo({
    website: 'https://vendor.co.id',
    namaPic: 'Budi',
    jabatanPic: 'Sales',
    kontak: '0812-3456-7890 / budi@vendor.co.id',
  });
  assert.equal(legacyInfo.kontakPerusahaan.website, 'https://vendor.co.id');
  assert.equal(legacyInfo.pic.whatsapp, '6281234567890');
  assert.equal(legacyInfo.pic.email, 'budi@vendor.co.id');

  const created = createPrincipalRecord({
    namaPrincipal: 'PT Test Mitra Profit',
    kategoriUtama: 'Server & Storage',
    tierKemitraan: 'distributor_resmi',
    statusKerjasama: 'aktif',
    kotaNegara: 'Jakarta Selatan',
    namaPic: 'Sari',
    jabatanPic: 'AM',
    kontakPerusahaan: {
      website: 'https://test-mitra.co.id',
      telepon: '(021) 555-1234',
      whatsapp: '0812-0000-1111',
      email: 'sales@test-mitra.co.id',
    },
    pic: {
      nama: 'Sari',
      jabatan: 'AM',
      whatsapp: '0813-0000-2222',
      email: 'sari@test-mitra.co.id',
    },
    createdByNama: 'Harry',
    createdAtIso: '2026-12-01T08:00:00.000Z',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const added = appendPrincipalHistory(created.record, {
    kategori: 'negosiasi',
    tanggal: '2026-12-02',
    produkNama: 'Server 2U',
    detail: 'Diskusi diskon volume 5 unit.',
    respon: 'Akan dikonfirmasi besok.',
    olehNama: 'Harry',
    nowIso: '2026-12-02T09:00:00.000Z',
  });
  assert.equal(added.ok, true);
  if (!added.ok) return;
  const entryId = added.record.riwayat[0]!.id;

  const edited = updatePrincipalHistoryEntry(added.record, entryId, {
    kategori: 'pembaruan_harga',
    tanggal: '2026-12-03',
    produkNama: 'Server 2U',
    detail: 'Diskon final 12% disetujui untuk 5 unit.',
    respon: 'Siap terbit PO.',
  });
  assert.equal(edited.ok, true);
  if (!edited.ok) return;
  assert.equal(edited.record.riwayat[0]?.kategori, 'pembaruan_harga');
  assert.equal(edited.record.riwayat[0]?.tanggal, '2026-12-03');
  assert.equal(edited.record.riwayat[0]?.respon, 'Siap terbit PO.');

  const afterDelete = deletePrincipalHistoryEntry(edited.record, entryId);
  assert.equal(afterDelete.riwayat.length, 1);
});

test('spesialisasi produk Mitra (DMS hingga Printing & Toner), penentuan dominan mayoritas, rata-rata Est. Keuntungan Rp, dan filter spesialisasi', () => {
  assert.deepEqual(
    MITRA_SPESIALISASI_OPTIONS.map((o) => o.label),
    ['DMS', 'SMS', 'HRIS', 'IT Produk', 'Cetakan', 'Printing & Toner'],
  );

  // Seed validation
  const normalized = BLUEPRINT_PRINCIPAL_SEED.map(normalizePrincipalRecord);
  const indocore = normalized.find((p) => p.id === 'prc-seed-indocore-display')!;
  const printpro = normalized.find((p) => p.id === 'prc-seed-printpro-mps')!;
  const karyacetak = normalized.find((p) => p.id === 'prc-seed-karya-cetak')!;

  assert.equal(resolvePrincipalSpesialisasi(indocore.produk)?.key, 'it_produk');
  assert.equal(
    resolvePrincipalSpesialisasi(printpro.produk)?.key,
    'printing_toner',
  );
  assert.equal(resolvePrincipalSpesialisasi(karyacetak.produk)?.key, 'cetakan');
  assert.equal(resolvePrincipalSpesialisasi([]), null);

  // Dominant majority when Mitra has multiple specializations
  const baseRes = createPrincipalRecord({
    namaPrincipal: 'PT Multi Produk Nusantara',
    kategoriUtama: 'Teknologi Informasi & Layanan Korporat',
    tierKemitraan: 'distributor_resmi',
    statusKerjasama: 'aktif',
    kotaNegara: 'Jakarta',
    namaPic: 'Rina',
    jabatanPic: 'AM',
    kontak: '0812-9000-1122',
    createdByNama: 'Harry',
    createdAtIso: '2026-12-01T08:00:00.000Z',
  });
  assert.equal(baseRes.ok, true);
  if (!baseRes.ok) return;

  // 1 IT Produk + 2 DMS -> dominant should be DMS
  const r1 = upsertPrincipalProduct(baseRes.record, {
    id: 'p1',
    namaProduk: 'Laptop Bisnis',
    spesialisasi: 'it_produk',
    satuan: 'Unit',
    minimumOrder: 5,
    hargaPrincipalRp: 10_000_000,
    hargaJualRp: 12_500_000,
    updatedByNama: 'Harry',
    nowIso: '2026-12-01T09:00:00.000Z',
  });
  assert.equal(r1.ok, true);
  if (!r1.ok) return;
  assert.equal(r1.record.produk[0]?.minimumOrder, 5);
  assert.equal(
    normalizePrincipalRecord(r1.record).produk[0]?.minimumOrder,
    5,
  );

  const r2 = upsertPrincipalProduct(r1.record, {
    id: 'p2',
    namaProduk: 'Lisensi DMS Enterprise',
    spesialisasi: 'dms',
    satuan: 'Paket',
    hargaPrincipalRp: 20_000_000,
    hargaJualRp: 26_000_000,
    updatedByNama: 'Harry',
    nowIso: '2026-12-02T09:00:00.000Z',
  });
  assert.equal(r2.ok, true);
  if (!r2.ok) return;

  const r3 = upsertPrincipalProduct(r2.record, {
    id: 'p3',
    namaProduk: 'Modul DMS Arsip',
    spesialisasi: 'dms',
    satuan: 'Paket',
    hargaPrincipalRp: 15_000_000,
    hargaJualRp: 20_000_000,
    updatedByNama: 'Harry',
    nowIso: '2026-12-03T09:00:00.000Z',
  });
  assert.equal(r3.ok, true);
  if (!r3.ok) return;

  const dominant = resolvePrincipalSpesialisasi(r3.record.produk);
  assert.equal(dominant?.key, 'dms');
  assert.equal(dominant?.label, 'DMS');
  assert.equal(dominant?.count, 2);
  assert.equal(dominant?.totalProduk, 3);
  assert.equal(dominant?.distinctCount, 2);

  // Average Est. Keuntungan Rupiah & margin:
  // p1: profit 2.5jt (margin 20%), p2: profit 6jt (margin 23.1%), p3: profit 5jt (margin 25%)
  // avg profit = (2.5 + 6 + 5) / 3 = 4.500.000
  const profitSummary = computePrincipalProfitSummary(r3.record.produk);
  assert.equal(profitSummary.rataRataUntungRp, 4_500_000);
  assert.equal(profitSummary.rataRataMarginPersen, 22.7);

  // Legacy product category inference without explicit spesialisasi field
  assert.equal(
    resolveProductSpesialisasi({
      namaProduk: 'Toner Cartridge TK-5240',
      kategoriProduk: 'Toner & Consumable',
    }),
    'printing_toner',
  );
  assert.equal(getMitraSpesialisasiLabel('hris'), 'HRIS');

  // Filter by spesialisasi
  const printingFiltered = filterPrincipalRecords(normalized, {
    spesialisasi: 'printing_toner',
  });
  assert.equal(printingFiltered.length, 1);
  assert.equal(printingFiltered[0]?.id, 'prc-seed-printpro-mps');

  const dmsFiltered = filterPrincipalRecords([...normalized, r3.record], {
    spesialisasi: 'dms',
  });
  assert.equal(dmsFiltered.length, 1);
  assert.equal(dmsFiltered[0]?.id, r3.record.id);
});

test('computeHargaJualFromMarginPersen menghitung harga jual sinkron dari modal dan margin %', () => {
  assert.equal(computeHargaJualFromMarginPersen(10_000_000, 20), 12_500_000);
  assert.equal(computeHargaJualFromMarginPersen(7_500_000, 25), 10_000_000);
  assert.equal(computeHargaJualFromMarginPersen(0, 25), null);
  assert.equal(computeHargaJualFromMarginPersen(10_000_000, 100), null);
  assert.equal(computeHargaJualFromMarginPersen(10_000_000, 120), null);
});

