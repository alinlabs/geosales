import {
  GMG_EXCEL_THEME,
  addPanduanWorksheet,
  addStyledWorksheet,
  loadExcelJs,
} from '@/lib/utilitas/spreadsheet-io';
import {
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS,
  computePrincipalProfitSummary,
  getMitraSpesialisasiLabel,
  getPrincipalStatusLabel,
  getPrincipalTierLabel,
  normalizePrincipalRecord,
  normalizePrincipalStatus,
  resolvePrincipalKontakInfo,
  resolvePrincipalSpesialisasi,
  resolveProductSpesialisasi,
} from '@/services/principal-logic';
import {
  PELANGGAN_HISTORY_KEGIATAN_OPTIONS as PELANGGAN_KEGIATAN_OPTIONS,
  normalizePelangganRecord,
} from '@/services/pelanggan-logic';
import type { UnifiedMapPin } from '@/services/geomarketing-logic';
import type {
  CrmRecord,
  PelangganProjectKey,
  PelangganRecord,
  PrincipalRecord,
} from '@/types/blueprint';
import {
  padRtRw,
  sanitizeDigits,
} from './address-helpers';
import {
  getKlienKategoriLabel,
  normalizeKlienKategori,
} from './klien-kategori';
import {
  KLIEN_COLUMNS,
  KLIEN_DOKUMEN_SHEET,
  KLIEN_RIWAYAT_COLUMNS,
  KLIEN_RIWAYAT_SHEET,
  KLIEN_SHEET_NAME,
  MITRA_COLUMNS,
  MITRA_DOKUMEN_SHEET,
  MITRA_PRODUK_COLUMNS,
  MITRA_PRODUK_SHEET,
  MITRA_RIWAYAT_COLUMNS,
  MITRA_RIWAYAT_SHEET,
  MITRA_SHEET_NAME,
  PANDUAN_SHEET_NAME,
  PELANGGAN_LAYANAN_COLUMNS,
  PELANGGAN_PROJECT_KEYS,
  PELANGGAN_PROJECT_LABELS,
  PELANGGAN_RIWAYAT_COLUMNS,
  PELANGGAN_RIWAYAT_SHEET,
  PELANGGAN_SHEET_NAME,
  SENT_DOC_COLUMNS,
  divisiToLabel,
  getPelangganStatusLabel,
  pipelineToLabel,
} from './database-excel-schema';

function appendKlienSheetsToWorkbook(
  workbook: import('exceljs').Workbook,
  pins: readonly UnifiedMapPin[],
  pelangganRecords: readonly PelangganRecord[],
  options?: { isTemplate?: boolean },
): void {
  const isTemplate = options?.isTemplate ?? false;
  const klienRows = pins.map((pin, idx) => {
    const al = pin.alamatLengkap;
    const kp = pin.kontakPerusahaan;
    const pic = pin.pic;
    return {
      no: idx + 1,
      id: pin.id,
      namaLokasi: pin.namaLokasi,
      kategori: getKlienKategoriLabel(pin.kategori),
      industri: pin.industri,
      divisiMinat: divisiToLabel(pin.divisiMinat),
      statusPipeline: pipelineToLabel(pin.statusPipeline),
      estimasiNilaiJutaRp: pin.estimasiNilaiJutaRp || 0,
      provinsi: al?.provinsi ?? '',
      provinsiId: al?.provinsiId ?? '',
      kotaKab: al?.kotaKab ?? '',
      kotaKabId: al?.kotaKabId ?? '',
      kecamatan: al?.kecamatan ?? '',
      kecamatanId: al?.kecamatanId ?? '',
      desaKelurahan: al?.desaKelurahan ?? '',
      desaKelurahanId: al?.desaKelurahanId ?? '',
      detailJalan: al?.detailJalan ?? '',
      rt: al?.rt ? padRtRw(al.rt) : '',
      rw: al?.rw ? padRtRw(al.rw) : '',
      kodePos: al?.kodePos ? sanitizeDigits(al.kodePos, 5) : '',
      kotaProvinsi: pin.kotaProvinsi,
      alamatSingkat: pin.alamatSingkat,
      website: kp?.website ?? '',
      teleponPerusahaan: kp?.telepon ?? '',
      whatsappPerusahaan: kp?.whatsapp ?? '',
      emailPerusahaan: kp?.email ?? '',
      namaPic: pic?.nama ?? '',
      jabatanPic: pic?.jabatan ?? '',
      whatsappPic: pic?.whatsapp ?? '',
      emailPic: pic?.email ?? '',
      kontakPic: pin.kontakPic,
      latitude: Number.isFinite(pin.latitude) ? pin.latitude : '',
      longitude: Number.isFinite(pin.longitude) ? pin.longitude : '',
      catatanLapangan: pin.catatanLapangan,
      jmlRiwayat: (pin.riwayat ?? []).length,
      jmlDokumen: (pin.berkasTerkirim ?? []).length,
      createdByNama: pin.createdByNama ?? '',
      createdAtIso: pin.createdAtIso ?? '',
      updatedAtIso: pin.updatedAtIso ?? '',
    };
  });

  const sampleKlien = isTemplate
    ? {
        no: 1,
        id: '(otomatis)',
        namaLokasi: 'CONTOH - PT Nusantara Mandiri',
        kategori: 'Prospek',
        industri: 'Manufaktur',
        divisiMinat: 'GMG Technology',
        statusPipeline: 'Presentasi Penawaran',
        estimasiNilaiJutaRp: 150,
        provinsi: 'Jawa Barat',
        provinsiId: '32',
        kotaKab: 'Kab. Bekasi',
        kotaKabId: '3216',
        kecamatan: 'Cikarang Barat',
        kecamatanId: '3216080',
        desaKelurahan: 'Telaga Asih',
        desaKelurahanId: '3216080005',
        detailJalan: 'Jl. Industri Utama Blok C No. 12',
        rt: '003',
        rw: '005',
        kodePos: '17530',
        kotaProvinsi: 'Kab. Bekasi, Jawa Barat',
        alamatSingkat: 'Jl. Industri Utama Blok C No. 12, Cikarang Barat',
        website: 'https://nusantaramandiri.co.id',
        teleponPerusahaan: '02189001122',
        whatsappPerusahaan: '081200001111',
        emailPerusahaan: 'info@nusantaramandiri.co.id',
        namaPic: 'Budi Santoso',
        jabatanPic: 'IT Manager',
        whatsappPic: '081399998888',
        emailPic: 'budi@nusantaramandiri.co.id',
        kontakPic: 'Budi Santoso (IT Manager)',
        latitude: -6.265,
        longitude: 107.115,
        catatanLapangan: 'Tertarik pengadaan IFP & HRIS Q1.',
        jmlRiwayat: 0,
        jmlDokumen: 0,
        createdByNama: 'Tim Sales GMG',
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      }
    : undefined;

  addStyledWorksheet(workbook, {
    name: KLIEN_SHEET_NAME,
    tabColor: 'FF2E6F95',
    columns: KLIEN_COLUMNS,
    rows: klienRows,
    sampleRow: sampleKlien,
    extraEditableRows: isTemplate ? 50 : 25,
  });

  // Sheet 2: Riwayat Klien
  const riwayatRows: Array<Record<string, string | number>> = [];
  for (const pin of pins) {
    for (const r of pin.riwayat ?? []) {
      riwayatRows.push({
        no: riwayatRows.length + 1,
        id: r.id,
        entityId: pin.id,
        entityNama: pin.namaLokasi,
        tanggal: r.tanggal || r.createdAtIso.slice(0, 10),
        kategori: r.kategori,
        judul: r.judul,
        detail: r.detail,
        respon: r.respon ?? '',
        olehNama: r.olehNama,
        createdAtIso: r.createdAtIso,
      });
    }
  }
  addStyledWorksheet(workbook, {
    name: KLIEN_RIWAYAT_SHEET,
    tabColor: 'FF3B82A6',
    columns: KLIEN_RIWAYAT_COLUMNS,
    rows: riwayatRows,
    extraEditableRows: isTemplate ? 30 : 15,
    showGroupBanner: false,
  });

  // Sheet 3: Dokumen Terkirim Klien
  const docRows: Array<Record<string, string | number>> = [];
  for (const pin of pins) {
    for (const d of pin.berkasTerkirim ?? []) {
      docRows.push({
        no: docRows.length + 1,
        id: d.id,
        entityId: pin.id,
        entityNama: pin.namaLokasi,
        tanggalKirim: d.tanggalKirim,
        kategoriDokumen: d.kategoriDokumen,
        namaBerkas: d.namaBerkas,
        catatan: d.catatan,
        tautanEksternal: d.tautanEksternal ?? '',
        fileName: d.fileName ?? '',
        mimeType: d.mimeType ?? '',
        sizeBytes: d.sizeBytes ?? '',
        dikirimOlehNama: d.dikirimOlehNama,
        createdAtIso: d.createdAtIso,
      });
    }
  }
  addStyledWorksheet(workbook, {
    name: KLIEN_DOKUMEN_SHEET,
    tabColor: 'FF4B6584',
    columns: SENT_DOC_COLUMNS,
    rows: docRows,
    extraEditableRows: isTemplate ? 20 : 10,
    showGroupBanner: false,
  });

  // Sheet 4 & 5: Layanan Pelanggan (6 lini solusi) & Riwayat Solusi Pelanggan
  const layananRows: Array<Record<string, string | number>> = [];
  const layananHistoryRows: Array<Record<string, string | number>> = [];
  for (const rawPel of pelangganRecords) {
    const pel = normalizePelangganRecord(rawPel);
    const activeKeys = PELANGGAN_PROJECT_KEYS.filter((key) => {
      const item = pel.projects[key];
      return (
        item.status !== 'belum' ||
        Boolean(item.detailProgress) ||
        Boolean(item.estimasiNilaiRp) ||
        Boolean(item.informasiPengguna) ||
        item.riwayat.length > 0
      );
    });
    const keysToExport: readonly PelangganProjectKey[] =
      activeKeys.length > 0 ? activeKeys : PELANGGAN_PROJECT_KEYS.slice(0, 1);

    for (const key of keysToExport) {
      const item = pel.projects[key];
      layananRows.push({
        no: layananRows.length + 1,
        pelangganId: pel.id,
        namaPelanggan: pel.namaPelanggan,
        industriPerusahaan: pel.industriPerusahaan,
        kontak: pel.kontak,
        namaPic: pel.namaPic,
        jabatanPic: pel.jabatanPic,
        kunciLayanan: key,
        namaLayanan: PELANGGAN_PROJECT_LABELS[key],
        status: getPelangganStatusLabel(item.status),
        estimasiNilaiRp: item.estimasiNilaiRp ?? '',
        detailProgress: item.detailProgress,
        kompetitorProduk: item.informasiPengguna?.namaProduk ?? '',
        kompetitorPenyedia: item.informasiPengguna?.provider ?? '',
        kompetitorLamaKontrak: item.informasiPengguna?.lamaKontrak ?? '',
        kompetitorHargaRp: item.informasiPengguna?.estHargaRp ?? '',
        catatanUmum: pel.catatanUmum,
        updatedByNama: item.updatedByNama ?? '',
        updatedAtIso: item.updatedAtIso,
        createdByNama: pel.createdByNama,
        createdAtIso: pel.createdAtIso,
      });

      for (const h of item.riwayat ?? []) {
        const kegLabel =
          PELANGGAN_KEGIATAN_OPTIONS.find((k) => k.value === h.kegiatan)?.label ??
          (h.kegiatan ?? '');
        layananHistoryRows.push({
          no: layananHistoryRows.length + 1,
          id: h.id,
          pelangganId: pel.id,
          namaPelanggan: pel.namaPelanggan,
          kunciLayanan: key,
          namaLayanan: PELANGGAN_PROJECT_LABELS[key],
          tanggalPenawaran: h.tanggalPenawaran || h.createdAtIso.slice(0, 10),
          kegiatan: kegLabel,
          status: getPelangganStatusLabel(h.status),
          previousStatus: h.previousStatus ? getPelangganStatusLabel(h.previousStatus) : '',
          detail: h.detail,
          respon: h.respon ?? '',
          estimasiNilaiRp: h.estimasiNilaiRp ?? '',
          previousEstimasiNilaiRp: h.previousEstimasiNilaiRp ?? '',
          olehNama: h.olehNama,
          createdAtIso: h.createdAtIso,
        });
      }
    }
  }

  addStyledWorksheet(workbook, {
    name: PELANGGAN_SHEET_NAME,
    tabColor: 'FF1E6B52',
    columns: PELANGGAN_LAYANAN_COLUMNS,
    rows: layananRows,
    extraEditableRows: isTemplate ? 20 : 10,
  });

  addStyledWorksheet(workbook, {
    name: PELANGGAN_RIWAYAT_SHEET,
    tabColor: 'FF2E8B6E',
    columns: PELANGGAN_RIWAYAT_COLUMNS,
    rows: layananHistoryRows,
    extraEditableRows: isTemplate ? 20 : 10,
    showGroupBanner: false,
  });
}

function appendMitraSheetsToWorkbook(
  workbook: import('exceljs').Workbook,
  principals: readonly PrincipalRecord[],
  options?: { isTemplate?: boolean },
): void {
  const isTemplate = options?.isTemplate ?? false;
  const mitraRows = principals.map((raw, idx) => {
    const rec = normalizePrincipalRecord(raw);
    const al = rec.alamatLengkap;
    const kontakInfo = resolvePrincipalKontakInfo(rec);
    const dominantSpec = resolvePrincipalSpesialisasi(rec.produk);
    const profitSummary = computePrincipalProfitSummary(rec.produk);
    return {
      no: idx + 1,
      id: rec.id,
      namaPrincipal: rec.namaPrincipal,
      kategoriUtama: rec.kategoriUtama,
      spesialisasiDominan: dominantSpec?.label ?? '',
      tierKemitraan: getPrincipalTierLabel(rec.tierKemitraan),
      statusKerjasama: getPrincipalStatusLabel(rec.statusKerjasama),
      provinsi: al?.provinsi ?? '',
      provinsiId: al?.provinsiId ?? '',
      kotaKab: al?.kotaKab ?? '',
      kotaKabId: al?.kotaKabId ?? '',
      kecamatan: al?.kecamatan ?? '',
      kecamatanId: al?.kecamatanId ?? '',
      desaKelurahan: al?.desaKelurahan ?? '',
      desaKelurahanId: al?.desaKelurahanId ?? '',
      detailJalan: al?.detailJalan ?? '',
      rt: al?.rt ? padRtRw(al.rt) : '',
      rw: al?.rw ? padRtRw(al.rw) : '',
      kodePos: al?.kodePos ? sanitizeDigits(al.kodePos, 5) : '',
      kotaNegara: rec.kotaNegara,
      website: kontakInfo.kontakPerusahaan.website,
      teleponPerusahaan: kontakInfo.kontakPerusahaan.telepon,
      whatsappPerusahaan: kontakInfo.kontakPerusahaan.whatsapp,
      emailPerusahaan: kontakInfo.kontakPerusahaan.email,
      namaPic: kontakInfo.pic.nama,
      jabatanPic: kontakInfo.pic.jabatan,
      whatsappPic: kontakInfo.pic.whatsapp,
      emailPic: kontakInfo.pic.email,
      kontak: rec.kontak,
      latitude: Number.isFinite(rec.latitude) ? rec.latitude! : '',
      longitude: Number.isFinite(rec.longitude) ? rec.longitude! : '',
      jmlProduk: rec.produk.length,
      avgMargin:
        profitSummary.rataRataMarginPersen !== null
          ? profitSummary.rataRataMarginPersen / 100
          : '',
      avgUntungRp: profitSummary.rataRataUntungRp ?? '',
      jmlRiwayat: rec.riwayat.length,
      jmlDokumen: (rec.berkasTerkirim ?? []).length,
      catatanUmum: rec.catatanUmum,
      createdByNama: rec.createdByNama,
      createdAtIso: rec.createdAtIso,
      updatedAtIso: rec.updatedAtIso,
    };
  });

  const sampleMitra = isTemplate
    ? {
        no: 1,
        id: '(otomatis)',
        namaPrincipal: 'CONTOH - PT Teknologi Mitra Utama',
        kategoriUtama: 'Server & Networking',
        spesialisasiDominan: 'IT Produk',
        tierKemitraan: 'Distributor Resmi',
        statusKerjasama: 'Aktif',
        provinsi: 'DKI Jakarta',
        provinsiId: '31',
        kotaKab: 'Kota Jakarta Pusat',
        kotaKabId: '3173',
        kecamatan: 'Gambir',
        kecamatanId: '3173010',
        desaKelurahan: 'Gambir',
        desaKelurahanId: '3173010001',
        detailJalan: 'Jl. Medan Merdeka Selatan No. 8',
        rt: '002',
        rw: '001',
        kodePos: '10110',
        kotaNegara: 'Jakarta Pusat, Indonesia',
        website: 'https://mitrautama.co.id',
        teleponPerusahaan: '02134567890',
        whatsappPerusahaan: '081211112222',
        emailPerusahaan: 'sales@mitrautama.co.id',
        namaPic: 'Siti Rahma',
        jabatanPic: 'Channel Manager',
        whatsappPic: '081344445555',
        emailPic: 'siti@mitrautama.co.id',
        kontak: '081344445555 / siti@mitrautama.co.id',
        latitude: -6.1754,
        longitude: 106.8272,
        jmlProduk: 0,
        avgMargin: '',
        avgUntungRp: '',
        jmlRiwayat: 0,
        jmlDokumen: 0,
        catatanUmum: 'Term TOP 14 hari.',
        createdByNama: 'Tim Procurement GMG',
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      }
    : undefined;

  addStyledWorksheet(workbook, {
    name: MITRA_SHEET_NAME,
    tabColor: 'FF7A5B14',
    columns: MITRA_COLUMNS,
    rows: mitraRows,
    sampleRow: sampleMitra,
    extraEditableRows: isTemplate ? 50 : 25,
  });

  // Sheet 2: Produk & Harga Mitra (dengan rumus Excel aktif Untung Rp & Margin %)
  const produkRows: Array<
    Record<string, string | number | { formula: string; result?: number }>
  > = [];
  let prodIdx = 0;
  for (const raw of principals) {
    const rec = normalizePrincipalRecord(raw);
    for (const p of rec.produk) {
      const excelRow = 3 + prodIdx; // baris 1=grup, baris 2=header, baris 3+=data
      const profit =
        p.hargaPrincipalRp > 0 && p.hargaJualRp > 0
          ? p.hargaJualRp - p.hargaPrincipalRp
          : undefined;
      const margin =
        p.hargaPrincipalRp > 0 && p.hargaJualRp > 0
          ? (p.hargaJualRp - p.hargaPrincipalRp) / p.hargaJualRp
          : undefined;
      produkRows.push({
        no: prodIdx + 1,
        id: p.id,
        mitraId: rec.id,
        namaMitra: rec.namaPrincipal,
        namaProduk: p.namaProduk,
        sku: p.sku,
        spesialisasi: getMitraSpesialisasiLabel(resolveProductSpesialisasi(p)),
        kategoriProduk: p.kategoriProduk,
        satuan: p.satuan,
        minimumOrder: p.minimumOrder ?? 1,
        hargaPrincipalRp: p.hargaPrincipalRp,
        hargaJualRp: p.hargaJualRp,
        untungRp: {
          formula: `IF(AND(K${excelRow}>0,L${excelRow}>0),L${excelRow}-K${excelRow},"")`,
          ...(profit !== undefined ? { result: profit } : {}),
        },
        marginPersen: {
          formula: `IF(AND(K${excelRow}>0,L${excelRow}>0),(L${excelRow}-K${excelRow})/L${excelRow},"")`,
          ...(margin !== undefined ? { result: Math.round(margin * 10000) / 10000 } : {}),
        },
        garansiSla: p.garansiSla,
        spesifikasi: p.spesifikasi,
        aktif: p.aktif !== false ? 'Aktif' : 'Nonaktif',
        updatedByNama: p.updatedByNama,
        updatedAtIso: p.updatedAtIso,
      });
      prodIdx += 1;
    }
  }

  addStyledWorksheet(workbook, {
    name: MITRA_PRODUK_SHEET,
    tabColor: 'FFB07D22',
    columns: MITRA_PRODUK_COLUMNS,
    rows: produkRows,
    extraEditableRows: isTemplate ? 40 : 20,
  });

  // Sheet 3: Riwayat Mitra
  const riwayatRows: Array<Record<string, string | number>> = [];
  for (const raw of principals) {
    const rec = normalizePrincipalRecord(raw);
    for (const r of rec.riwayat) {
      const katLabel =
        PRINCIPAL_HISTORY_KATEGORI_OPTIONS.find((o) => o.value === r.kategori)?.label ??
        r.kategori;
      riwayatRows.push({
        no: riwayatRows.length + 1,
        id: r.id,
        mitraId: rec.id,
        namaMitra: rec.namaPrincipal,
        tanggal: r.tanggal || r.createdAtIso.slice(0, 10),
        kategori: katLabel,
        judul: r.judul,
        detail: r.detail,
        respon: r.respon ?? '',
        produkId: r.produkId ?? '',
        produkNama: r.produkNama ?? '',
        hargaLamaRp: r.hargaLamaRp ?? '',
        hargaBaruRp: r.hargaBaruRp ?? '',
        statusLama: r.statusLama ? getPrincipalStatusLabel(r.statusLama) : '',
        statusBaru: r.statusBaru ? getPrincipalStatusLabel(r.statusBaru) : '',
        olehNama: r.olehNama,
        createdAtIso: r.createdAtIso,
      });
    }
  }
  addStyledWorksheet(workbook, {
    name: MITRA_RIWAYAT_SHEET,
    tabColor: 'FF8C6239',
    columns: MITRA_RIWAYAT_COLUMNS,
    rows: riwayatRows,
    extraEditableRows: isTemplate ? 25 : 15,
    showGroupBanner: false,
  });

  // Sheet 4: Dokumen Terkirim Mitra
  const docRows: Array<Record<string, string | number>> = [];
  for (const raw of principals) {
    const rec = normalizePrincipalRecord(raw);
    for (const d of rec.berkasTerkirim ?? []) {
      docRows.push({
        no: docRows.length + 1,
        id: d.id,
        entityId: rec.id,
        entityNama: rec.namaPrincipal,
        tanggalKirim: d.tanggalKirim,
        kategoriDokumen: d.kategoriDokumen,
        namaBerkas: d.namaBerkas,
        catatan: d.catatan,
        tautanEksternal: d.tautanEksternal ?? '',
        fileName: d.fileName ?? '',
        mimeType: d.mimeType ?? '',
        sizeBytes: d.sizeBytes ?? '',
        dikirimOlehNama: d.dikirimOlehNama,
        createdAtIso: d.createdAtIso,
      });
    }
  }
  addStyledWorksheet(workbook, {
    name: MITRA_DOKUMEN_SHEET,
    tabColor: 'FF6D5A3E',
    columns: SENT_DOC_COLUMNS,
    rows: docRows,
    extraEditableRows: isTemplate ? 20 : 10,
    showGroupBanner: false,
  });
}

// ============================================================================
// PUBLIC WORKBOOK BUILDERS (.xlsx)
// ============================================================================

export async function buildKlienWorkbookBuffer(
  pins: readonly UnifiedMapPin[],
  pelangganRecords: readonly PelangganRecord[] = [],
  options?: { isTemplate?: boolean },
): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  appendKlienSheetsToWorkbook(workbook, pins, pelangganRecords, options);

  const lastRow = Math.max(3, 3 + pins.length + 50);
  addPanduanWorksheet(
    workbook,
    PANDUAN_SHEET_NAME,
    'PT Galaksi Mitra Gemilang (GMG) — Database Klien',
    `Diekspor pada ${new Date().toLocaleString('id-ID')} · Seluruh sheet terhubung otomatis saat diimpor ulang ke portal.`,
    [
      {
        title: 'RINGKASAN DATA OTOMATIS (RUMUS LIVE)',
        headers: ['Indikator', 'Jumlah'],
        rows: [
          ['Total Klien', { formula: `COUNTA('${KLIEN_SHEET_NAME}'!C3:C${lastRow})`, result: pins.length }],
          ['Kategori: Lead', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Lead")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'lead').length }],
          ['Kategori: Prospek', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Prospek")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'prospek').length }],
          ['Kategori: Qualified', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Qualified")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'qualified').length }],
          ['Kategori: Klien', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Klien")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'klien').length }],
          ['Kategori: Dormant', { formula: `COUNTIF('${KLIEN_SHEET_NAME}'!D3:D${lastRow},"Dormant")`, result: pins.filter((p) => normalizeKlienKategori(p.kategori) === 'dormant').length }],
          ['Total Estimasi Nilai (Juta Rp)', { formula: `SUM('${KLIEN_SHEET_NAME}'!H3:H${lastRow})`, result: pins.reduce((s, p) => s + (p.estimasiNilaiJutaRp || 0), 0) }],
        ],
        colWidths: [34, 24, 52, 24],
      },
      {
        title: 'PANDUAN PENGISIAN MANUAL',
        headers: ['Bagian / Sheet', 'Kegunaan', 'Catatan Penting'],
        rows: [
          [KLIEN_SHEET_NAME, 'Data utama klien (identitas, alamat terpisah, kontak, PIC, koordinat, tanggal).', 'Nomor telepon, WA, RT, RW, dan Kode Pos berformat Teks (@) agar angka nol di depan tidak hilang.'],
          [KLIEN_RIWAYAT_SHEET, 'Seluruh riwayat aktivitas, meeting, follow-up, dan respon klien.', 'Hubungkan dengan ID Klien atau Nama Klien yang sama persis.'],
          [KLIEN_DOKUMEN_SHEET, 'Arsip dokumen terkirim (Penawaran, MOU, PO, Invoice, Katalog).', 'Tanggal kirim gunakan format YYYY-MM-DD (contoh: 2026-12-20).'],
          [PELANGGAN_SHEET_NAME, 'Matriks 6 lini solusi per perusahaan & info kompetitor.', 'Kunci Layanan: crm, hris, finance, it_produk, cetakan, printing_mesin.'],
          [PELANGGAN_RIWAYAT_SHEET, 'Log histori penawaran & transaksi per lini solusi pelanggan.', 'Setiap perubahan status & estimasi nilai tercatat lengkap dengan tanggal.'],
        ],
      },
    ],
  );

  const buf = await workbook.xlsx.writeBuffer();
  return buf instanceof ArrayBuffer ? buf : (buf as Uint8Array).slice().buffer;
}

export async function buildMitraWorkbookBuffer(
  principals: readonly PrincipalRecord[],
  options?: { isTemplate?: boolean },
): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  appendMitraSheetsToWorkbook(workbook, principals, options);

  const lastRow = Math.max(3, 3 + principals.length + 50);
  const totalProduk = principals.reduce((s, r) => s + (r.produk?.length ?? 0), 0);
  const totalRiwayat = principals.reduce((s, r) => s + (r.riwayat?.length ?? 0), 0);

  addPanduanWorksheet(
    workbook,
    PANDUAN_SHEET_NAME,
    'PT Galaksi Mitra Gemilang (GMG) — Database Mitra & Produk',
    `Diekspor pada ${new Date().toLocaleString('id-ID')} · Seluruh sheet terhubung otomatis saat diimpor ulang ke portal.`,
    [
      {
        title: 'RINGKASAN DATA OTOMATIS (RUMUS LIVE)',
        headers: ['Indikator', 'Jumlah'],
        rows: [
          ['Total Mitra', { formula: `COUNTA('${MITRA_SHEET_NAME}'!C3:C${lastRow})`, result: principals.length }],
          ['Status: Lead', { formula: `COUNTIF('${MITRA_SHEET_NAME}'!G3:G${lastRow},"Lead")`, result: principals.filter((m) => normalizePrincipalStatus(m.statusKerjasama) === 'lead').length }],
          ['Status: Aktif', { formula: `COUNTIF('${MITRA_SHEET_NAME}'!G3:G${lastRow},"Aktif")`, result: principals.filter((m) => normalizePrincipalStatus(m.statusKerjasama) === 'aktif').length }],
          ['Status: Prioritas', { formula: `COUNTIF('${MITRA_SHEET_NAME}'!G3:G${lastRow},"Prioritas")`, result: principals.filter((m) => normalizePrincipalStatus(m.statusKerjasama) === 'prioritas').length }],
          ['Total Produk Terdaftar', totalProduk],
          ['Total Riwayat Aktivitas', totalRiwayat],
        ],
        colWidths: [34, 24, 52, 24],
      },
      {
        title: 'PANDUAN PENGISIAN MANUAL',
        headers: ['Bagian / Sheet', 'Kegunaan', 'Catatan Penting'],
        rows: [
          [MITRA_SHEET_NAME, 'Data utama mitra/principal beserta alamat, kontak, PIC, koordinat, tanggal.', 'Gunakan dropdown Tier Kemitraan & Status Kerjasama agar data seragam.'],
          [MITRA_PRODUK_SHEET, 'Daftar produk per mitra (1 baris = 1 produk).', 'Kolom Untung (Rp) dan Margin (%) memakai rumus Excel otomatis — cukup isi Harga Modal & Harga Jual.'],
          [MITRA_RIWAYAT_SHEET, 'Riwayat negosiasi, pembaruan harga, perubahan status, dan PO.', 'Harga lama/baru, status lama/baru, tanggal & respon tersimpan penuh.'],
          [MITRA_DOKUMEN_SHEET, 'Daftar dokumen terkirim (Penawaran, MOU, PO, Invoice, Katalog).', 'Hubungkan dengan ID Mitra atau Nama Mitra yang sama.'],
        ],
      },
    ],
  );

  const buf = await workbook.xlsx.writeBuffer();
  return buf instanceof ArrayBuffer ? buf : (buf as Uint8Array).slice().buffer;
}

export async function buildDatabaseCombinedWorkbookBuffer(
  pins: readonly UnifiedMapPin[],
  principals: readonly PrincipalRecord[],
  pelangganRecords: readonly PelangganRecord[] = [],
): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  appendKlienSheetsToWorkbook(workbook, pins, pelangganRecords);
  appendMitraSheetsToWorkbook(workbook, principals);

  const lastKlienRow = Math.max(3, 3 + pins.length + 50);
  const lastMitraRow = Math.max(3, 3 + principals.length + 50);

  addPanduanWorksheet(
    workbook,
    PANDUAN_SHEET_NAME,
    'PT Galaksi Mitra Gemilang (GMG) — Cadangan Lengkap Excel',
    `Diekspor pada ${new Date().toLocaleString('id-ID')} · Mencakup Klien, Layanan Pelanggan, Mitra, Produk, Riwayat & Dokumen Terkirim.`,
    [
      {
        title: 'RINGKASAN EKSEKUTIF',
        headers: ['Entitas', 'Total'],
        rows: [
          ['Total Klien', { formula: `COUNTA('${KLIEN_SHEET_NAME}'!C3:C${lastKlienRow})`, result: pins.length }],
          ['Total Riwayat Klien', pins.reduce((s, p) => s + (p.riwayat?.length ?? 0), 0)],
          ['Total Dokumen Klien', pins.reduce((s, p) => s + (p.berkasTerkirim?.length ?? 0), 0)],
          ['Total Perusahaan Layanan Pelanggan', pelangganRecords.length],
          ['Total Mitra / Principal', { formula: `COUNTA('${MITRA_SHEET_NAME}'!C3:C${lastMitraRow})`, result: principals.length }],
          ['Total Produk Mitra', principals.reduce((s, m) => s + (m.produk?.length ?? 0), 0)],
          ['Total Riwayat Mitra', principals.reduce((s, m) => s + (m.riwayat?.length ?? 0), 0)],
          ['Total Dokumen Mitra', principals.reduce((s, m) => s + (m.berkasTerkirim?.length ?? 0), 0)],
        ],
        colWidths: [38, 22, 50, 22],
      },
      {
        title: 'STRUKTUR SHEET',
        headers: ['Nama Sheet', 'Isi Data', 'Tabel SQL Terkait'],
        rows: [
          [KLIEN_SHEET_NAME, 'Data utama klien, alamat, kontak, PIC, koordinat, tanggal', 'klien'],
          [KLIEN_RIWAYAT_SHEET, 'Riwayat interaksi & respon klien', 'riwayat_klien'],
          [KLIEN_DOKUMEN_SHEET, 'Dokumen terkirim ke klien', 'dokumen_terkirim_klien'],
          [PELANGGAN_SHEET_NAME, 'Matriks 6 lini solusi & info kompetitor', 'pelanggan_solusi, layanan_pelanggan'],
          [PELANGGAN_RIWAYAT_SHEET, 'Histori penawaran & transaksi per solusi', 'riwayat_layanan_pelanggan'],
          [MITRA_SHEET_NAME, 'Data utama mitra/principal', 'mitra'],
          [MITRA_PRODUK_SHEET, 'Katalog produk & harga modal/jual + rumus margin', 'produk_mitra'],
          [MITRA_RIWAYAT_SHEET, 'Riwayat harga, status, negosiasi & PO mitra', 'riwayat_mitra'],
          [MITRA_DOKUMEN_SHEET, 'Dokumen terkirim ke mitra', 'dokumen_terkirim_mitra'],
        ],
      },
    ],
  );

  const buf = await workbook.xlsx.writeBuffer();
  return buf instanceof ArrayBuffer ? buf : (buf as Uint8Array).slice().buffer;
}

export async function buildKlienTemplateWorkbookBuffer(): Promise<ArrayBuffer> {
  return buildKlienWorkbookBuffer([], [], { isTemplate: true });
}

export async function buildMitraTemplateWorkbookBuffer(): Promise<ArrayBuffer> {
  return buildMitraWorkbookBuffer([], { isTemplate: true });
}

// ============================================================================
// MULTI-SHEET PARSER (.xlsx) — PENUH FIDELITAS
// ============================================================================

