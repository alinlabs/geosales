import assert from 'node:assert/strict';
import test from 'node:test';
import {
  budgetPlanToSqlRow,
  filingDocToSqlRow,
  financeEntryToSqlRow,
  geoMarketingPinToSqlRow,
  legalChecklistToSqlRow,
  milestoneToSqlRow,
  noteToSqlRow,
  pelangganToSqlRow,
  principalToSqlRow,
  sqlRowToBudgetPlan,
  sqlRowToFilingDoc,
  sqlRowToFinanceEntry,
  sqlRowToGeoMarketingPin,
  sqlRowToLegalChecklist,
  sqlRowToMilestone,
  sqlRowToNote,
  sqlRowToPelanggan,
  sqlRowToPrincipal,
} from '../../src/lib/cloudflare/d1-sql-mapper';
import type {
  BlueprintLegalChecklistItem,
  BudgetPlanRow,
  CatatanUmumRecord,
  DokumenFilingRecord,
  GeoMarketingPin,
  LeanFinanceEntry,
  MilestoneChecklistItem,
  PelangganRecord,
  PrincipalRecord,
} from '../../src/types/blueprint';

test('round-trip mapper pencapaian mempertahankan riwayat dan metadata', () => {
  const src: MilestoneChecklistItem = {
    id: 'ms_001',
    fase: 'Target Internal',
    judul: 'Migrasi SQL D1 Penuh',
    deskripsi: 'Seluruh modul memakai D1 SQL',
    pic: 'Tim Teknis',
    targetWaktu: '2027-01-15',
    status: 'proses',
    progresPersen: 75,
    buktiPencapaian: 'Batch CRUD aktif',
    riwayat: [
      {
        id: 'msr_1',
        createdAtIso: '2026-12-19T10:00:00.000Z',
        progresPersen: 75,
        status: 'proses',
        catatanPencapaian: 'Skema selesai diperbarui',
        olehNama: 'Direktur',
      },
    ],
    hasBeenUpdated: true,
    createdAtIso: '2026-12-19T08:00:00.000Z',
    updatedAtIso: '2026-12-19T10:00:00.000Z',
    updatedByNama: 'Direktur',
    custom: true,
  };
  const back = sqlRowToMilestone(milestoneToSqlRow(src));
  assert.equal(back.id, src.id);
  assert.equal(back.judul, src.judul);
  assert.equal(back.progresPersen, 75);
  assert.equal(back.riwayat?.length, 1);
  assert.equal(back.riwayat?.[0]?.catatanPencapaian, 'Skema selesai diperbarui');
});

test('round-trip mapper keuangan mempertahankan kategoriPos dinamis kustom', () => {
  const src: LeanFinanceEntry = {
    id: 'fin_custom_1',
    tanggal: '2026-12-19',
    jenis: 'pengeluaran',
    kategoriPos: 'Langganan Cloudflare Kustom',
    divisi: 'gmg_technology',
    deskripsi: 'Pembayaran lisensi edge worker',
    nominalRp: 450000,
    referensiDokumen: 'INV-CF-01',
    buktiUrl: 'https://ik.imagekit.io/gmg/bukti/cf.jpg',
    buktiFileName: 'cf.jpg',
    buktiFileId: 'ik_123',
    recordedByNama: 'Admin Keuangan',
    createdAtIso: '2026-12-19T09:00:00.000Z',
  };
  const row = financeEntryToSqlRow(src);
  assert.equal(row.kategori_pos, 'Langganan Cloudflare Kustom');
  const back = sqlRowToFinanceEntry(row);
  assert.equal(back.kategoriPos, 'Langganan Cloudflare Kustom');
  assert.equal(back.nominalRp, 450000);
  assert.equal(back.buktiFileId, 'ik_123');
});

test('round-trip mapper rencana_anggaran, legalitas, catatan & dokumen_gdrive (rak kustom)', () => {
  const budget: BudgetPlanRow = {
    id: 'bud_1',
    pos: 'Operasional Server',
    tipe: 'biaya',
    keterangan: 'Cloudflare + Domain',
    anggaranRp: 5000000,
    bulan1Rp: 2000000,
    bulan2Rp: 1500000,
    bulan3Rp: 1500000,
    custom: true,
  };
  assert.equal(sqlRowToBudgetPlan(budgetPlanToSqlRow(budget)).anggaranRp, 5000000);

  const legal: BlueprintLegalChecklistItem = {
    id: 'leg_1',
    komponen: 'PKP & e-Faktur',
    kondisiAwal: 'Menunggu verifikasi',
    targetTindakan: 'Aktivasi Sertel',
    pic: 'Legal',
    tenggatWaktu: 'Minggu 1',
    kondisiSaatIni: 'Aktif',
    status: 'selesai',
    catatan: 'Terbit Coretax',
    updatedAtIso: '2026-12-19T10:00:00.000Z',
    updatedByEmail: 'admin@pt-gmg.id',
  };
  const legalBack = sqlRowToLegalChecklist(legalChecklistToSqlRow(legal));
  assert.equal(legalBack.status, 'selesai');
  assert.equal(legalBack.komponen, 'PKP & e-Faktur');

  const note: CatatanUmumRecord = {
    id: 'cat_1',
    judul: 'Rapat Arsitektur SQL',
    kategori: 'Kategori Kustom Tim',
    isi: 'Beralih penuh ke D1 SQL dengan cache RAM sementara.',
    disematkan: true,
    status: 'terbuka',
    gambar: [
      {
        id: 'img_1',
        fileName: 'papan.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 20480,
        url: 'https://ik.imagekit.io/gmg/catatan/papan.jpg',
        fileId: 'ik_cat_1',
        uploadedAtIso: '2026-12-19T10:00:00.000Z',
      },
    ],
    ditulisOlehUserId: 'u_1',
    ditulisOlehNama: 'Direktur',
    createdAtIso: '2026-12-19T09:00:00.000Z',
    updatedAtIso: '2026-12-19T10:00:00.000Z',
  };
  const noteBack = sqlRowToNote(noteToSqlRow(note));
  assert.equal(noteBack.kategori, 'Kategori Kustom Tim');
  assert.equal(noteBack.disematkan, true);
  assert.equal(noteBack.gambar?.length, 1);

  const doc: DokumenFilingRecord = {
    id: 'doc_1',
    judul: 'NDA Vendor 2027',
    tipe: 'file',
    kategoriRak: 'Folder Kustom Legal',
    nomorDokumen: 'NDA/2027/01',
    tanggalDokumen: '2026-12-19',
    divisi: 'korporat',
    ringkasan: 'Perjanjian kerahasiaan',
    namaFile: 'nda-2027.pdf',
    ukuranByte: 12345,
    mimeType: 'application/pdf',
    mediaId: null,
    urlBerkas: 'https://drive.google.com/file/d/abc/view',
    googleFileId: 'abc',
    statusFiling: 'aktif',
    sumber: 'google_apps_script',
    diarsipOlehNama: 'Admin',
    createdAtIso: '2026-12-19T09:00:00.000Z',
    updatedAtIso: '2026-12-19T09:00:00.000Z',
  };
  const docBack = sqlRowToFilingDoc(filingDocToSqlRow(doc));
  assert.equal(docBack.kategoriRak, 'Folder Kustom Legal');
  assert.equal(docBack.googleFileId, 'abc');
});

test('round-trip mapper klien, layanan_pelanggan & mitra mempertahankan relasi anak dan alamat hirarki', () => {
  const pin: GeoMarketingPin = {
    id: 'kln_1',
    namaLokasi: 'PT Contoh Klien',
    kategori: 'calon_pelanggan',
    industri: 'Manufaktur',
    kotaProvinsi: 'Bekasi, Jawa Barat',
    alamatSingkat: 'Jl. Pahlawan No. 12',
    alamatLengkap: {
      provinsi: 'Jawa Barat',
      kotaKab: 'Kota Bekasi',
      kecamatan: 'Bekasi Timur',
      desaKelurahan: 'Duren Jaya',
      detailJalan: 'Jl. Pahlawan No. 12',
      rt: '01',
      rw: '02',
      kodePos: '17111',
    },
    kontakPic: '08123456789',
    divisiMinat: 'gmg_technology',
    statusPipeline: 'prospek_baru',
    latitude: -6.2383,
    longitude: 107.001,
    estimasiNilaiJutaRp: 250,
    catatanLapangan: 'Survei lokasi tahap awal',
    riwayat: [
      {
        id: 'rk_1',
        tanggal: '2026-12-19',
        judul: 'Meeting awal',
        detail: 'Bahas kebutuhan server',
        kategori: 'Kunjungan',
        olehNama: 'Sales',
        createdAtIso: '2026-12-19T10:00:00.000Z',
      },
    ],
    berkasTerkirim: [
      {
        id: 'dk_1',
        namaBerkas: 'Company Profile',
        kategoriDokumen: 'Penawaran',
        tanggalKirim: '2026-12-19',
        catatan: 'Dikirim via email',
        tautanEksternal: 'https://drive.google.com/file/d/doc_1/view',
        dikirimOlehNama: 'Sales',
        createdAtIso: '2026-12-19T10:00:00.000Z',
      },
    ],
    createdByNama: 'Admin',
    createdAtIso: '2026-12-19T09:00:00.000Z',
    updatedAtIso: '2026-12-19T10:00:00.000Z',
  };
  const pinBack = sqlRowToGeoMarketingPin(geoMarketingPinToSqlRow(pin));
  assert.equal(pinBack.alamatLengkap?.kecamatan, 'Bekasi Timur');
  assert.equal(pinBack.riwayat?.length, 1);
  assert.equal(pinBack.berkasTerkirim?.length, 1);

  const nowIso = '2026-12-19T10:00:00.000Z';
  const pel: PelangganRecord = {
    id: 'pel_1',
    namaPelanggan: 'PT Contoh Klien',
    industriPerusahaan: 'Manufaktur',
    kontak: '08123456789',
    namaPic: 'Budi Santoso',
    jabatanPic: 'IT Manager',
    catatanUmum: 'Prospek aktif multi-divisi',
    projects: {
      crm: { key: 'crm', status: 'belum', detailProgress: '', updatedAtIso: nowIso, updatedByNama: null, riwayat: [] },
      hris: { key: 'hris', status: 'belum', detailProgress: '', updatedAtIso: nowIso, updatedByNama: null, riwayat: [] },
      finance: { key: 'finance', status: 'belum', detailProgress: '', updatedAtIso: nowIso, updatedByNama: null, riwayat: [] },
      it_produk: {
        key: 'it_produk',
        status: 'ditawarkan',
        detailProgress: 'Menunggu approval spesifikasi',
        updatedAtIso: nowIso,
        updatedByNama: 'Sales',
        riwayat: [],
      },
      cetakan: {
        key: 'cetakan',
        status: 'disetujui',
        detailProgress: 'PO turun untuk paket cetak tahunan',
        estimasiNilaiRp: 50000000,
        updatedAtIso: nowIso,
        updatedByNama: 'Sales',
        riwayat: [
          {
            id: 'rl_1',
            kegiatan: 'negosiasi',
            status: 'disetujui',
            detail: 'PO turun',
            tanggalPenawaran: '2026-12-19',
            olehNama: 'Sales',
            createdAtIso: nowIso,
          },
        ],
      },
      printing_mesin: {
        key: 'printing_mesin',
        status: 'belum',
        detailProgress: '',
        updatedAtIso: nowIso,
        updatedByNama: null,
        riwayat: [],
      },
    },
    createdByNama: 'Sales',
    createdAtIso: '2026-12-19T09:00:00.000Z',
    updatedAtIso: nowIso,
  };
  const pelBack = sqlRowToPelanggan(pelangganToSqlRow(pel));
  assert.equal(pelBack.projects.cetakan.status, 'disetujui');
  assert.equal(pelBack.projects.cetakan.estimasiNilaiRp, 50000000);
  assert.equal(pelBack.projects.cetakan.riwayat.length, 1);

  const mitra: PrincipalRecord = {
    id: 'mtr_1',
    namaPrincipal: 'PT Distributor IT',
    kategoriUtama: 'IT & Infrastruktur',
    tierKemitraan: 'distributor_resmi',
    statusKerjasama: 'aktif',
    kotaNegara: 'Jakarta Pusat',
    website: 'https://mitra.example.com',
    namaPic: 'Andi Wijaya',
    jabatanPic: 'Channel Manager',
    kontak: '0811223344',
    catatanUmum: 'Distributor perangkat keras utama',
    produk: [
      {
        id: 'pm_1',
        namaProduk: 'Laptop Pro',
        sku: 'LP-01',
        spesialisasi: 'it_produk',
        kategoriProduk: 'Hardware',
        satuan: 'unit',
        minimumOrder: 1,
        hargaPrincipalRp: 10000000,
        hargaJualRp: 12000000,
        garansiSla: '3 Tahun',
        spesifikasi: 'Core i7 16GB RAM',
        aktif: true,
        updatedAtIso: nowIso,
        updatedByNama: 'Admin',
      },
    ],
    riwayat: [
      {
        id: 'rm_1',
        tanggal: '2026-12-19',
        kategori: 'negosiasi',
        judul: 'Diskon Q1',
        detail: 'Minta diskon 5%',
        olehNama: 'Direktur',
        createdAtIso: nowIso,
      },
    ],
    berkasTerkirim: [
      {
        id: 'dm_1',
        namaBerkas: 'PO 001',
        kategoriDokumen: 'Purchase Order',
        tanggalKirim: '2026-12-19',
        catatan: 'PO awal Q1',
        dikirimOlehNama: 'Admin',
        createdAtIso: nowIso,
      },
    ],
    createdByNama: 'Admin',
    createdAtIso: '2026-12-19T09:00:00.000Z',
    updatedAtIso: nowIso,
  };
  const mitraBack = sqlRowToPrincipal(principalToSqlRow(mitra));
  assert.equal(mitraBack.produk.length, 1);
  assert.equal(mitraBack.produk[0]?.hargaPrincipalRp, 10000000);
  assert.equal(mitraBack.riwayat.length, 1);
  assert.equal(mitraBack.berkasTerkirim?.length, 1);
});
