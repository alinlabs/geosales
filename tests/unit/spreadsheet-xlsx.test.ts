import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAuditLogWorkbookBuffer,
  type AuditLogViewEntry,
} from '@/lib/keamanan/audit-and-role-helpers';
import {
  buildGenericSheetWorkbookBuffer,
  detectCsvDelimiter,
  isLegacyBinaryXls,
  loadExcelJs,
  parseDelimitedTable,
  parseGenericSheetXlsxBuffer,
  rowsToDelimitedCsv,
  sanitizeSpreadsheetFormulaText,
} from '@/lib/utilitas/spreadsheet-io';
import {
  buildDatabaseCombinedWorkbookBuffer,
  buildKlienTemplateWorkbookBuffer,
  buildKlienWorkbookBuffer,
  buildMitraTemplateWorkbookBuffer,
  buildMitraWorkbookBuffer,
  parseDatabaseXlsxBuffer,
} from '@/pages/admin/database/lib/database-excel';
import {
  buildKlienCsv,
  buildKlienJson,
  buildMitraCsv,
  parseKlienImportFile,
  parseMitraImportFile,
} from '@/pages/admin/database/lib/database-import-export';
import { createEmptyProjectsMap } from '@/services/pelanggan-logic';
import type { UnifiedMapPin } from '@/services/geomarketing-logic';
import type { PelangganRecord, PrincipalRecord } from '@/types/blueprint';

function makeSampleKlienPin(): UnifiedMapPin {
  return {
    id: 'kln-test-001',
    source: 'geomarketing',
    namaLokasi: 'PT Garuda Karya Nusantara',
    kategori: 'qualified',
    industri: 'Manufaktur Otomotif',
    kotaProvinsi: 'Kab. Bekasi, Jawa Barat',
    alamatSingkat: 'Jl. Jababeka Raya No. 88, Cikarang Utara',
    alamatLengkap: {
      provinsiId: '32',
      provinsi: 'Jawa Barat',
      kotaKabId: '3216',
      kotaKab: 'Kab. Bekasi',
      kecamatanId: '3216090',
      kecamatan: 'Cikarang Utara',
      desaKelurahanId: '3216090004',
      desaKelurahan: 'Harja Mekar',
      detailJalan: 'Jl. Jababeka Raya Blok F No. 88',
      rt: '004',
      rw: '007',
      kodePos: '17530',
    },
    kontakPerusahaan: {
      website: 'https://garudakarya.co.id',
      telepon: '02189112233',
      whatsapp: '081234567890',
      email: 'halo@garudakarya.co.id',
    },
    pic: {
      nama: 'Andi Wijaya',
      jabatan: 'Kepala IT',
      whatsapp: '081398765432',
      email: 'andi@garudakarya.co.id',
    },
    kontakPic: 'Andi Wijaya (Kepala IT)',
    divisiMinat: 'ruangkarya',
    statusPipeline: 'negosiasi',
    estimasiNilaiJutaRp: 275,
    latitude: -6.283123,
    longitude: 107.16789,
    catatanLapangan: 'Butuh IFP 86 inci dan renovasi ruang rapat.',
    riwayat: [
      {
        id: 'rkl-test-001',
        tanggal: '2026-12-10',
        kategori: 'Meeting',
        judul: 'Presentasi Solusi',
        detail: 'Demo unit IFP dan estimasi RAB interior.',
        respon: 'Tertarik lanjut ke penawaran resmi',
        olehNama: 'Rina Sales',
        createdAtIso: '2026-12-10T04:15:00.000Z',
      },
    ],
    berkasTerkirim: [
      {
        id: 'doc-kln-001',
        namaBerkas: 'Penawaran IFP & Interior v2',
        kategoriDokumen: 'Penawaran',
        tanggalKirim: '2026-12-12',
        catatan: 'Sudah termasuk garansi 3 tahun.',
        tautanEksternal: 'https://drive.google.com/file/d/abc123',
        fileName: 'penawaran-garuda-v2.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 425120,
        dikirimOlehNama: 'Rina Sales',
        createdAtIso: '2026-12-12T08:30:00.000Z',
      },
    ],
    createdByNama: 'Rina Sales',
    createdAtIso: '2026-12-01T02:00:00.000Z',
    updatedAtIso: '2026-12-12T08:30:00.000Z',
  };
}

function makeSamplePelanggan(): PelangganRecord {
  const projects = createEmptyProjectsMap('2026-12-01T02:00:00.000Z');
  projects.it_produk = {
    key: 'it_produk',
    status: 'proses',
    detailProgress: 'Menunggu persetujuan direksi untuk 5 unit IFP.',
    estimasiNilaiRp: 185000000,
    informasiPengguna: {
      namaProduk: 'BoardX 75"',
      provider: 'PT Kompetitor Jaya',
      lamaKontrak: '2 tahun',
      estHargaRp: 195000000,
    },
    updatedAtIso: '2026-12-14T03:00:00.000Z',
    updatedByNama: 'Rina Sales',
    riwayat: [
      {
        id: 'plog-test-001',
        kegiatan: 'penawaran',
        status: 'proses',
        previousStatus: 'ditawarkan',
        detail: 'Revisi harga untuk pembelian 5 unit sekaligus.',
        tanggalPenawaran: '2026-12-13',
        respon: 'Masih dibandingkan dengan vendor lama',
        estimasiNilaiRp: 185000000,
        previousEstimasiNilaiRp: 205000000,
        olehNama: 'Rina Sales',
        createdAtIso: '2026-12-13T05:00:00.000Z',
      },
    ],
  };

  return {
    id: 'plg-test-001',
    namaPelanggan: 'PT Garuda Karya Nusantara',
    industriPerusahaan: 'Manufaktur Otomotif',
    kontak: '081234567890',
    namaPic: 'Andi Wijaya',
    jabatanPic: 'Kepala IT',
    catatanUmum: 'Prioritas Q1 2027',
    projects,
    createdByNama: 'Rina Sales',
    createdAtIso: '2026-12-01T02:00:00.000Z',
    updatedAtIso: '2026-12-14T03:00:00.000Z',
  };
}

function makeSampleMitra(): PrincipalRecord {
  return {
    id: 'prc-test-001',
    namaPrincipal: 'PT IndoCore Display Nusantara',
    kategoriUtama: 'Display & OEM',
    tierKemitraan: 'oem_factory',
    statusKerjasama: 'prioritas',
    kotaNegara: 'Kota Tangerang, Banten',
    alamatLengkap: {
      provinsiId: '36',
      provinsi: 'Banten',
      kotaKabId: '3671',
      kotaKab: 'Kota Tangerang',
      kecamatanId: '3671010',
      kecamatan: 'Ciledug',
      desaKelurahanId: '3671010002',
      desaKelurahan: 'Paninggilan',
      detailJalan: 'Kawasan Niaga Blok B No. 9',
      rt: '002',
      rw: '005',
      kodePos: '15153',
    },
    latitude: -6.23456,
    longitude: 106.71234,
    website: 'https://indocore.example.com',
    kontakPerusahaan: {
      website: 'https://indocore.example.com',
      telepon: '02173001122',
      whatsapp: '081122334455',
      email: 'partner@indocore.example.com',
    },
    pic: {
      nama: 'Siti Rahma',
      jabatan: 'Channel Director',
      whatsapp: '081200009999',
      email: 'siti@indocore.example.com',
    },
    namaPic: 'Siti Rahma',
    jabatanPic: 'Channel Director',
    kontak: '081200009999 / siti@indocore.example.com',
    catatanUmum: 'TOP 30 hari, lead time 7 hari kerja.',
    produk: [
      {
        id: 'prd-test-001',
        namaProduk: 'IFP 86 Inch TKDN',
        sku: 'IC-IFP-86',
        spesialisasi: 'it_produk',
        kategoriProduk: 'Interactive Flat Panel',
        satuan: 'Unit',
        minimumOrder: 2,
        hargaPrincipalRp: 24500000,
        hargaJualRp: 31500000,
        garansiSla: 'Garansi 3 tahun on-site',
        spesifikasi: '4K UHD, Android 13, 20-point touch',
        aktif: true,
        updatedByNama: 'Dedi Procurement',
        updatedAtIso: '2026-12-11T04:00:00.000Z',
      },
    ],
    riwayat: [
      {
        id: 'prchis-test-001',
        kategori: 'pembaruan_harga',
        tanggal: '2026-12-11',
        judul: 'Penurunan Harga Modal IFP 86',
        detail: 'Diskon khusus proyek Q1 2027.',
        respon: 'Berlaku sampai 31 Maret 2027',
        produkId: 'prd-test-001',
        produkNama: 'IFP 86 Inch TKDN',
        hargaLamaRp: 26000000,
        hargaBaruRp: 24500000,
        statusLama: 'aktif',
        statusBaru: 'prioritas',
        olehNama: 'Dedi Procurement',
        createdAtIso: '2026-12-11T04:05:00.000Z',
      },
    ],
    berkasTerkirim: [
      {
        id: 'doc-prc-001',
        namaBerkas: 'MOU Kemitraan Strategis 2027',
        kategoriDokumen: 'MOU / Kontrak',
        tanggalKirim: '2026-12-05',
        catatan: 'Sudah ditandatangani kedua pihak.',
        tautanEksternal: 'https://drive.google.com/file/d/mou2027',
        fileName: 'mou-indocore-2027.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 980450,
        dikirimOlehNama: 'Dedi Procurement',
        createdAtIso: '2026-12-05T10:00:00.000Z',
      },
    ],
    createdByNama: 'Dedi Procurement',
    createdAtIso: '2026-11-20T01:00:00.000Z',
    updatedAtIso: '2026-12-11T04:05:00.000Z',
  };
}

test('sanitizeSpreadsheetFormulaText melindungi rumus tanpa merusak koordinat negatif', () => {
  assert.equal(sanitizeSpreadsheetFormulaText('-6.2088'), '-6.2088');
  assert.equal(sanitizeSpreadsheetFormulaText('-150000'), '-150000');
  assert.equal(sanitizeSpreadsheetFormulaText('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeSpreadsheetFormulaText('+cmd|test'), "'+cmd|test");
  assert.equal(sanitizeSpreadsheetFormulaText('@RISK'), "'@RISK");
  assert.equal(sanitizeSpreadsheetFormulaText('-1+2'), "'-1+2");
});

test('detectCsvDelimiter dan parseDelimitedTable menangani koma, titik koma Excel ID, tab, BOM, sep=, dan multiline quotes', () => {
  const semiCsv = '\uFEFFsep=;\r\nNama;Kota;Catatan\r\n"PT Satu; Dua";"Jakarta, Selatan";"Baris 1\nBaris 2 ""ok"""';
  assert.equal(detectCsvDelimiter(semiCsv), ';');
  const parsedSemi = parseDelimitedTable(semiCsv);
  assert.equal(parsedSemi.length, 2);
  assert.deepEqual(parsedSemi[0], ['Nama', 'Kota', 'Catatan']);
  assert.deepEqual(parsedSemi[1], ['PT Satu; Dua', 'Jakarta, Selatan', 'Baris 1\nBaris 2 "ok"']);

  const tsv = 'Kolom A\tKolom B\r\nNilai 1\tNilai 2';
  assert.equal(detectCsvDelimiter(tsv), '\t');
  assert.deepEqual(parseDelimitedTable(tsv), [
    ['Kolom A', 'Kolom B'],
    ['Nilai 1', 'Nilai 2'],
  ]);

  const encoded = rowsToDelimitedCsv([['Nama', 'Lat'], ['PT A', '-6.2088']], {
    delimiter: ';',
    includeBom: true,
  });
  assert.ok(encoded.startsWith('\uFEFF'));
  assert.ok(encoded.includes('PT A;-6.2088'));
});

test('CSV titik koma (;) untuk Klien & Mitra mendukung round-trip penuh tanpa kehilangan angka nol atau koordinat negatif', () => {
  const pin = makeSampleKlienPin();
  const klienCsv = buildKlienCsv([pin], { delimiter: ';', includeBom: true });
  assert.ok(klienCsv.startsWith('\uFEFF'));
  const klienBack = parseKlienImportFile('klien-id.csv', klienCsv, 'Tester');
  assert.equal(klienBack.ok, true);
  if (klienBack.ok) {
    assert.equal(klienBack.pins[0]?.id, pin.id);
    assert.equal(klienBack.pins[0]?.divisiMinat, 'ruangkarya');
    assert.equal(klienBack.pins[0]?.statusPipeline, 'negosiasi');
    assert.equal(klienBack.pins[0]?.alamatLengkap?.rt, '004');
    assert.equal(klienBack.pins[0]?.alamatLengkap?.rw, '007');
    assert.equal(klienBack.pins[0]?.alamatLengkap?.kodePos, '17530');
    assert.equal(klienBack.pins[0]?.alamatLengkap?.kecamatanId, '3216090');
    assert.equal(klienBack.pins[0]?.latitude, -6.283123);
  }

  const mitra = makeSampleMitra();
  const mitraCsv = buildMitraCsv([mitra], { delimiter: ';', includeBom: true });
  const mitraBack = parseMitraImportFile('mitra-id.csv', mitraCsv, 'Tester');
  assert.equal(mitraBack.ok, true);
  if (mitraBack.ok) {
    assert.equal(mitraBack.principals[0]?.id, mitra.id);
    assert.equal(mitraBack.principals[0]?.alamatLengkap?.kodePos, '15153');
    assert.equal(mitraBack.principals[0]?.alamatLengkap?.desaKelurahanId, '3671010002');
    assert.equal(mitraBack.principals[0]?.latitude, -6.23456);
    assert.equal(mitraBack.principals[0]?.createdAtIso, mitra.createdAtIso);
  }

  // JSON Klien membawa layananPelanggan juga
  const jsonPayload = buildKlienJson([pin], [makeSamplePelanggan()]);
  const jsonBack = parseKlienImportFile('klien-full.json', jsonPayload, 'Tester');
  assert.equal(jsonBack.ok, true);
  if (jsonBack.ok) {
    assert.equal(jsonBack.pins[0]?.riwayat?.length, 1);
    assert.equal(jsonBack.pins[0]?.berkasTerkirim?.length, 1);
    assert.equal(jsonBack.pelanggan?.length, 1);
    assert.equal(jsonBack.pelanggan?.[0]?.projects.it_produk.riwayat.length, 1);
  }
});

test('Excel multi-sheet Klien round-trip menyimpan alamat Kemendagri, riwayat, dokumen terkirim, layanan pelanggan & histori solusi', async () => {
  const pin = makeSampleKlienPin();
  const pelanggan = makeSamplePelanggan();
  const buffer = await buildKlienWorkbookBuffer([pin], [pelanggan]);

  const parsed = await parseDatabaseXlsxBuffer('klien.xlsx', buffer, 'Tester');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.pins.length, 1);
  const p = parsed.pins[0]!;
  assert.equal(p.id, 'kln-test-001');
  assert.equal(p.divisiMinat, 'ruangkarya');
  assert.equal(p.statusPipeline, 'negosiasi');
  assert.equal(p.estimasiNilaiJutaRp, 275);
  assert.equal(p.alamatLengkap?.provinsiId, '32');
  assert.equal(p.alamatLengkap?.kotaKabId, '3216');
  assert.equal(p.alamatLengkap?.kecamatanId, '3216090');
  assert.equal(p.alamatLengkap?.desaKelurahanId, '3216090004');
  assert.equal(p.alamatLengkap?.rt, '004');
  assert.equal(p.alamatLengkap?.rw, '007');
  assert.equal(p.alamatLengkap?.kodePos, '17530');
  assert.equal(p.latitude, -6.283123);
  assert.equal(p.createdAtIso, '2026-12-01T02:00:00.000Z');
  assert.equal(p.updatedAtIso, '2026-12-12T08:30:00.000Z');

  assert.equal(p.riwayat?.length, 1);
  assert.equal(p.riwayat?.[0]?.tanggal, '2026-12-10');
  assert.equal(p.riwayat?.[0]?.respon, 'Tertarik lanjut ke penawaran resmi');

  assert.equal(p.berkasTerkirim?.length, 1);
  assert.equal(p.berkasTerkirim?.[0]?.tanggalKirim, '2026-12-12');
  assert.equal(p.berkasTerkirim?.[0]?.sizeBytes, 425120);
  assert.equal(p.berkasTerkirim?.[0]?.fileName, 'penawaran-garuda-v2.pdf');

  assert.equal(parsed.pelanggan.length, 1);
  const pl = parsed.pelanggan[0]!;
  assert.equal(pl.id, 'plg-test-001');
  assert.equal(pl.projects.it_produk.status, 'proses');
  assert.equal(pl.projects.it_produk.estimasiNilaiRp, 185000000);
  assert.equal(pl.projects.it_produk.informasiPengguna?.namaProduk, 'BoardX 75"');
  assert.equal(pl.projects.it_produk.informasiPengguna?.estHargaRp, 195000000);
  assert.equal(pl.projects.it_produk.riwayat.length, 1);
  assert.equal(pl.projects.it_produk.riwayat[0]?.tanggalPenawaran, '2026-12-13');
  assert.equal(pl.projects.it_produk.riwayat[0]?.previousStatus, 'ditawarkan');
  assert.equal(pl.projects.it_produk.riwayat[0]?.previousEstimasiNilaiRp, 205000000);
});

test('Excel multi-sheet Mitra memiliki rumus aktif Untung/Margin dan round-trip seluruh produk, riwayat harga/status & dokumen', async () => {
  const mitra = makeSampleMitra();
  const buffer = await buildMitraWorkbookBuffer([mitra]);

  const ExcelJS = await loadExcelJs();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const produkWs = wb.getWorksheet('Produk & Harga Mitra');
  assert.ok(produkWs);
  const untungCell = produkWs.getCell('M3').value as { formula?: string; result?: number };
  const marginCell = produkWs.getCell('N3').value as { formula?: string; result?: number };
  assert.match(untungCell.formula ?? '', /IF\(AND\(K3>0,L3>0\),L3-K3,""\)/);
  assert.equal(untungCell.result, 7000000);
  assert.match(marginCell.formula ?? '', /IF\(AND\(K3>0,L3>0\),\(L3-K3\)\/L3,""\)/);

  const parsed = await parseDatabaseXlsxBuffer('mitra.xlsx', buffer, 'Tester');
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.principals.length, 1);
  const m = parsed.principals[0]!;
  assert.equal(m.id, 'prc-test-001');
  assert.equal(m.statusKerjasama, 'prioritas');
  assert.equal(m.tierKemitraan, 'oem_factory');
  assert.equal(m.alamatLengkap?.kodePos, '15153');
  assert.equal(m.produk.length, 1);
  assert.equal(m.produk[0]?.hargaPrincipalRp, 24500000);
  assert.equal(m.produk[0]?.hargaJualRp, 31500000);
  assert.equal(m.produk[0]?.minimumOrder, 2);
  assert.equal(m.riwayat.length, 1);
  assert.equal(m.riwayat[0]?.produkId, 'prd-test-001');
  assert.equal(m.riwayat[0]?.hargaLamaRp, 26000000);
  assert.equal(m.riwayat[0]?.hargaBaruRp, 24500000);
  assert.equal(m.riwayat[0]?.statusLama, 'aktif');
  assert.equal(m.riwayat[0]?.statusBaru, 'prioritas');
  assert.equal(m.riwayat[0]?.tanggal, '2026-12-11');
  assert.equal(m.riwayat[0]?.respon, 'Berlaku sampai 31 Maret 2027');
  assert.equal(m.berkasTerkirim?.length, 1);
  assert.equal(m.berkasTerkirim?.[0]?.tanggalKirim, '2026-12-05');
});

test('Excel gabungan Klien & Mitra round-trip dan template Excel otomatis melewati baris CONTOH', async () => {
  const combinedBuf = await buildDatabaseCombinedWorkbookBuffer(
    [makeSampleKlienPin()],
    [makeSampleMitra()],
    [makeSamplePelanggan()],
  );
  const combined = await parseDatabaseXlsxBuffer('gabungan.xlsx', combinedBuf, 'Tester');
  assert.equal(combined.ok, true);
  if (combined.ok) {
    assert.equal(combined.pins.length, 1);
    assert.equal(combined.principals.length, 1);
    assert.equal(combined.pelanggan.length, 1);
  }

  const klienTpl = await buildKlienTemplateWorkbookBuffer();
  const parsedKlienTpl = await parseDatabaseXlsxBuffer('tpl-klien.xlsx', klienTpl, 'Tester');
  assert.equal(parsedKlienTpl.ok, false);

  const mitraTpl = await buildMitraTemplateWorkbookBuffer();
  const parsedMitraTpl = await parseDatabaseXlsxBuffer('tpl-mitra.xlsx', mitraTpl, 'Tester');
  assert.equal(parsedMitraTpl.ok, false);
});

test('Pelanggan tanpa solusi aktif tetap dipertahankan saat ekspor & impor Excel', async () => {
  const pel: PelangganRecord = {
    id: 'plg-empty-001',
    namaPelanggan: 'PT Kosong Rapi',
    industriPerusahaan: 'Retail',
    kontak: '081200001234',
    namaPic: 'Budi',
    jabatanPic: 'Owner',
    catatanUmum: 'Baru perkenalan awal',
    projects: createEmptyProjectsMap('2026-12-01T00:00:00.000Z'),
    createdByNama: 'Admin',
    createdAtIso: '2026-12-01T00:00:00.000Z',
    updatedAtIso: '2026-12-01T00:00:00.000Z',
  };
  const buf = await buildKlienWorkbookBuffer([], [pel]);
  const parsed = await parseDatabaseXlsxBuffer('pel.xlsx', buf, 'Admin');
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.pelanggan.length, 1);
    assert.equal(parsed.pelanggan[0]?.id, 'plg-empty-001');
    assert.equal(parsed.pelanggan[0]?.catatanUmum, 'Baru perkenalan awal');
  }
});

test('Audit Log Excel memiliki 2 sheet dengan rumus COUNTIF dan Generic Sheet round-trip serta penolakan .xls lama', async () => {
  const entries: AuditLogViewEntry[] = [
    {
      id: 'aud-1',
      actorUserId: 'u1',
      actorEmail: 'admin@gmg.co.id',
      actorRole: 'super_admin',
      action: 'auth.login',
      resourceType: 'session',
      resourceId: null,
      detail: { ip: '127.0.0.1' },
      createdAtIso: '2026-12-15T03:00:00.000Z',
      source: 'lokal',
    },
    {
      id: 'aud-2',
      actorUserId: 'u2',
      actorEmail: 'editor@gmg.co.id',
      actorRole: 'editor',
      action: 'klien.update',
      resourceType: 'klien',
      resourceId: 'kln-1',
      detail: { field: 'statusPipeline' },
      createdAtIso: '2026-12-15T04:00:00.000Z',
      source: 'worker_d1',
    },
  ];

  const auditBuf = await buildAuditLogWorkbookBuffer(entries);
  const ExcelJS = await loadExcelJs();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(auditBuf);
  assert.ok(wb.getWorksheet('Audit Log'));
  const summaryWs = wb.getWorksheet('Ringkasan Audit');
  assert.ok(summaryWs);
  const totalCell = summaryWs.getCell('B6').value as { formula?: string; result?: number };
  assert.match(totalCell.formula ?? '', /COUNTA\('Audit Log'!B2:B3\)/);
  assert.equal(totalCell.result, 2);

  // Generic sheet round-trip
  const sheetRows = [
    ['Item', 'Qty', 'Harga'],
    ['Monitor 27"', '4', '3500000'],
    ['Keyboard', '4', '450000'],
  ];
  const sheetBuf = await buildGenericSheetWorkbookBuffer('RAB Kantor', sheetRows);
  const sheetBack = await parseGenericSheetXlsxBuffer(sheetBuf);
  assert.equal(sheetBack.ok, true);
  if (sheetBack.ok) {
    assert.deepEqual(sheetBack.rows, sheetRows);
  }

  // Deteksi .xls biner lama (OLE2 magic header)
  const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).buffer;
  assert.equal(isLegacyBinaryXls('data.xlsx', ole2), true);
  assert.equal(isLegacyBinaryXls('lama.xls'), true);
  assert.equal(isLegacyBinaryXls('baru.xlsx'), false);
  const xlsReject = await parseDatabaseXlsxBuffer('lama.xls', ole2, 'Tester');
  assert.equal(xlsReject.ok, false);
});
