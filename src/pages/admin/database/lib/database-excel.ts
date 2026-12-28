/**
 * Builder & Parser Excel (.xlsx) multi-sheet penuh-fidelitas untuk Database GMG.
 */

import {
  LEGACY_XLS_ERROR_MESSAGE,
  isLegacyBinaryXls,
  loadExcelJs,
  readWorksheetAsObjects,
} from '@/lib/utilitas/spreadsheet-io';
import { normalizeIndonesiaPhoneForStorage } from '@/lib/utilitas/number-input';
import {
  isValidLatitudeLongitude,
  resolveCityDefaultCoords,
} from '@/services/geomarketing-logic';
import {
  normalizeMitraSpesialisasi,
  normalizePrincipalRecord,
  normalizePrincipalStatus,
  resolveProductSpesialisasi,
} from '@/services/principal-logic';
import {
  createEmptyProjectsMap as createEmptyPelangganProjects,
  normalizePelangganRecord,
} from '@/services/pelanggan-logic';
import type {
  AlamatHirarki,
  CrmRecord,
  EntityHistoryNote,
  GeoMarketingPin,
  KlienPicInfo,
  KontakSaluran,
  MitraSpesialisasi,
  PelangganProjectProgressLog,
  PelangganRecord,
  PrincipalHistoryEntry,
  PrincipalProductItem,
  PrincipalRecord,
  SentDocumentRecord,
} from '@/types/blueprint';
import {
  formatAlamatSingkat,
  hasAnyAlamatHirarki,
  normalizeAlamatHirarki,
  padRtRw,
  sanitizeDigits,
} from './address-helpers';
import { normalizeKlienKategori } from './klien-kategori';
import {
  KLIEN_DOKUMEN_SHEET,
  KLIEN_RIWAYAT_SHEET,
  KLIEN_SHEET_NAME,
  MITRA_DOKUMEN_SHEET,
  MITRA_PRODUK_SHEET,
  MITRA_RIWAYAT_SHEET,
  MITRA_SHEET_NAME,
  PELANGGAN_PROJECT_KEYS,
  PELANGGAN_RIWAYAT_SHEET,
  PELANGGAN_SHEET_NAME,
  SENT_DOC_KATEGORI_LIST,
  generateId,
  labelToDivisi,
  labelToPelangganKegiatan,
  labelToPelangganProjectKey,
  labelToPelangganStatus,
  labelToPipeline,
  labelToPrincipalHistoryKategori,
  labelToSentDocKategori,
  labelToTier,
  normalizeHeaderKey,
  parseOptionalInt,
  pick,
} from './database-excel-schema';

export { SENT_DOC_KATEGORI_LIST };
export {
  buildKlienWorkbookBuffer,
  buildMitraWorkbookBuffer,
  buildDatabaseCombinedWorkbookBuffer,
  buildKlienTemplateWorkbookBuffer,
  buildMitraTemplateWorkbookBuffer,
} from './database-excel-builders';

function findWorksheet(
  workbook: import('exceljs').Workbook,
  candidates: readonly string[],
): import('exceljs').Worksheet | undefined {
  const lowered = candidates.map((c) => c.toLowerCase());
  return workbook.worksheets.find((ws) =>
    lowered.some((cand) => ws.name.toLowerCase().trim() === cand),
  );
}

function parseAlamatFromFlatRow(row: Record<string, string>): AlamatHirarki | undefined {
  const raw: Partial<AlamatHirarki> = {
    provinsiId: pick(row, ['idProvinsi', 'provinsiId']),
    provinsi: pick(row, ['provinsi', 'province']),
    kotaKabId: pick(row, ['idKotaKab', 'kotaKabId']),
    kotaKab: pick(row, ['kotaKab', 'kotaKabupaten', 'kabupaten', 'regency']),
    kecamatanId: pick(row, ['idKecamatan', 'kecamatanId']),
    kecamatan: pick(row, ['kecamatan', 'district']),
    desaKelurahanId: pick(row, ['idDesaKel', 'desaKelurahanId', 'idDesaKelurahan']),
    desaKelurahan: pick(row, ['desaKelurahan', 'desa', 'kelurahan', 'village']),
    detailJalan: pick(row, ['detailJalanBlokNo', 'detailJalan', 'detailAlamat', 'jalan']),
    rt: pick(row, ['rt']),
    rw: pick(row, ['rw']),
    kodePos: pick(row, ['kodePos', 'postalCode']),
  };
  return hasAnyAlamatHirarki(raw) ? normalizeAlamatHirarki(raw) : undefined;
}

function parseSentDocRow(row: Record<string, string>, nowIso: string): SentDocumentRecord | null {
  const namaBerkas = pick(row, ['namaBerkas', 'namaDokumen', 'berkas']);
  if (!namaBerkas) return null;
  const sizeBytes = parseOptionalInt(pick(row, ['ukuranByte', 'sizeBytes', 'ukuran']));
  return {
    id: pick(row, ['idDokumen', 'id']) || generateId('doc_imp'),
    namaBerkas,
    kategoriDokumen: labelToSentDocKategori(pick(row, ['kategoriDokumen', 'kategori'])),
    tanggalKirim: pick(row, ['tanggalKirim', 'tanggal']) || nowIso.slice(0, 10),
    catatan: pick(row, ['catatan']),
    ...(pick(row, ['tautanEksternal', 'url', 'link'])
      ? { tautanEksternal: pick(row, ['tautanEksternal', 'url', 'link']) }
      : {}),
    ...(pick(row, ['namaFileLampiran', 'fileName', 'lampiran'])
      ? { fileName: pick(row, ['namaFileLampiran', 'fileName', 'lampiran']) }
      : {}),
    ...(pick(row, ['tipeMime', 'mimeType'])
      ? { mimeType: pick(row, ['tipeMime', 'mimeType']) }
      : {}),
    ...(sizeBytes !== undefined ? { sizeBytes } : {}),
    dikirimOlehNama: pick(row, ['dikirimOleh', 'dikirimOlehNama', 'oleh']) || 'Tim Internal',
    createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso', 'dibuatPada']) || nowIso,
  };
}

export interface ParsedDatabaseXlsxResult {
  ok: true;
  pins: GeoMarketingPin[];
  principals: PrincipalRecord[];
  pelanggan: PelangganRecord[];
}

export async function parseDatabaseXlsxBuffer(
  fileName: string,
  buffer: ArrayBuffer,
  actorName: string,
  options?: { preferEntity?: 'klien' | 'mitra' },
): Promise<ParsedDatabaseXlsxResult | { ok: false; message: string }> {
  if (isLegacyBinaryXls(fileName, buffer)) {
    return { ok: false, message: LEGACY_XLS_ERROR_MESSAGE };
  }

  let workbook: import('exceljs').Workbook;
  try {
    const ExcelJS = await loadExcelJs();
    workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
  } catch {
    return {
      ok: false,
      message: 'Berkas Excel (.xlsx) tidak dapat dibaca atau rusak.',
    };
  }

  const nowIso = new Date().toISOString();
  const actor = actorName || 'Tim Internal';

  // Temukan sheet (atau gunakan sheet pertama sebagai fallback sesuai preferEntity)
  let klienWs = findWorksheet(workbook, [KLIEN_SHEET_NAME, 'Klien', 'Data Pelanggan']);
  const klienRiwayatWs = findWorksheet(workbook, [KLIEN_RIWAYAT_SHEET, 'Riwayat Aktivitas Klien']);
  const klienDokumenWs = findWorksheet(workbook, [KLIEN_DOKUMEN_SHEET, 'Dokumen Klien']);
  const pelangganWs = findWorksheet(workbook, [PELANGGAN_SHEET_NAME, 'Solusi Pelanggan']);
  const pelangganRiwayatWs = findWorksheet(workbook, [PELANGGAN_RIWAYAT_SHEET, 'Histori Solusi']);

  let mitraWs = findWorksheet(workbook, [MITRA_SHEET_NAME, 'Mitra', 'Principal', 'Data Principal']);
  const mitraProdukWs = findWorksheet(workbook, [MITRA_PRODUK_SHEET, 'Produk Mitra', 'Produk & Harga']);
  const mitraRiwayatWs = findWorksheet(workbook, [MITRA_RIWAYAT_SHEET, 'History Mitra']);
  const mitraDokumenWs = findWorksheet(workbook, [MITRA_DOKUMEN_SHEET, 'Dokumen Mitra']);

  if (!klienWs && !mitraWs && !pelangganWs && workbook.worksheets[0]) {
    if (options?.preferEntity === 'mitra') {
      mitraWs = workbook.worksheets[0];
    } else {
      klienWs = workbook.worksheets[0];
    }
  }

  // ---- Parse Klien ----
  const pins: GeoMarketingPin[] = [];
  const pinById = new Map<string, GeoMarketingPin>();
  const pinByName = new Map<string, GeoMarketingPin>();

  if (klienWs) {
    const rows = readWorksheetAsObjects(klienWs);
    for (const row of rows) {
      const namaLokasi = pick(row, ['namaKlien', 'namaLokasi', 'nama', 'perusahaan']);
      if (namaLokasi.length < 2) continue;

      const rawId = pick(row, ['idKlien', 'id']);
      const id =
        rawId && !/^\(otomatis\)$/i.test(rawId) ? rawId : generateId('geo_imp');
      const kategori = normalizeKlienKategori(
        pick(row, ['statusKategori', 'kategori', 'jenis', 'status']).toLowerCase(),
      );
      const alamatLengkap = parseAlamatFromFlatRow(row);
      const kotaProvinsi =
        pick(row, ['kotaProvinsiRingkas', 'kotaProvinsi', 'kota']) ||
        alamatLengkap?.kotaKab ||
        'Jakarta';
      const industri = pick(row, ['industriSektor', 'industri', 'sektor']) || 'Umum / Lainnya';
      const alamatSingkat =
        pick(row, ['alamatSingkat', 'alamat']) ||
        (alamatLengkap ? formatAlamatSingkat(alamatLengkap) : '');

      const kontakPerusahaan: KontakSaluran = {
        website: pick(row, ['website', 'web']),
        telepon: normalizeIndonesiaPhoneForStorage(pick(row, ['teleponPerusahaan', 'telepon', 'telpon'])),
        whatsapp: normalizeIndonesiaPhoneForStorage(pick(row, ['whatsappPerusahaan', 'whatsapp', 'wa'])),
        email: pick(row, ['emailPerusahaan', 'email']),
      };
      const hasKontakPerusahaan = Boolean(
        kontakPerusahaan.website ||
          kontakPerusahaan.telepon ||
          kontakPerusahaan.whatsapp ||
          kontakPerusahaan.email,
      );

      const pic: KlienPicInfo = {
        nama: pick(row, ['namaPic', 'picNama']),
        jabatan: pick(row, ['jabatanPic', 'picJabatan']),
        whatsapp: normalizeIndonesiaPhoneForStorage(pick(row, ['whatsappPic', 'picWhatsapp'])),
        email: pick(row, ['emailPic', 'picEmail']),
      };
      const hasPic = Boolean(pic.nama || pic.jabatan || pic.whatsapp || pic.email);

      const kontakPic =
        pick(row, ['ringkasanPic', 'kontakPic', 'pic']) ||
        (pic.nama ? (pic.jabatan ? `${pic.nama} (${pic.jabatan})` : pic.nama) : '');

      const rawLat = pick(row, ['latitude', 'lat']);
      const rawLng = pick(row, ['longitude', 'lng', 'lon']);
      let lat = rawLat ? Number(rawLat.replace(',', '.')) : Number.NaN;
      let lng = rawLng ? Number(rawLng.replace(',', '.')) : Number.NaN;
      if (!isValidLatitudeLongitude(lat, lng)) {
        const preset = resolveCityDefaultCoords(kotaProvinsi);
        lat = preset?.latitude ?? -6.2088;
        lng = preset?.longitude ?? 106.8456;
      }

      const estimasiRaw = parseOptionalInt(pick(row, ['estNilaiJutaRp', 'estimasiNilaiJutaRp', 'estimasi']));
      const pin: GeoMarketingPin = {
        id,
        namaLokasi,
        kategori,
        industri,
        kotaProvinsi,
        alamatSingkat,
        ...(alamatLengkap ? { alamatLengkap } : {}),
        kontakPic,
        ...(hasKontakPerusahaan ? { kontakPerusahaan } : {}),
        ...(hasPic ? { pic } : {}),
        divisiMinat: labelToDivisi(pick(row, ['divisiMinat', 'divisi'])),
        statusPipeline: labelToPipeline(pick(row, ['statusPipeline', 'pipeline']), kategori),
        estimasiNilaiJutaRp: estimasiRaw ?? 0,
        latitude: lat,
        longitude: lng,
        catatanLapangan: pick(row, ['catatanLapangan', 'catatan']),
        riwayat: [],
        berkasTerkirim: [],
        createdByNama: pick(row, ['dibuatOleh', 'createdByNama']) || actor,
        createdAtIso: pick(row, ['tanggalDibuatIso', 'createdAtIso', 'dibuatPada']) || nowIso,
        updatedAtIso: pick(row, ['terakhirDiperbaruiIso', 'updatedAtIso', 'diperbaruiPada']) || nowIso,
      };
      pins.push(pin);
      pinById.set(pin.id, pin);
      pinByName.set(pin.namaLokasi.toLowerCase(), pin);
    }
  }

  // Lampirkan Riwayat Klien
  if (klienRiwayatWs) {
    for (const row of readWorksheetAsObjects(klienRiwayatWs)) {
      const entityId = pick(row, ['idKlien', 'entityId', 'idEntitas']);
      const entityNama = pick(row, ['namaKlien', 'entityNama', 'namaEntitas']);
      const target =
        (entityId ? pinById.get(entityId) : undefined) ??
        (entityNama ? pinByName.get(entityNama.toLowerCase()) : undefined);
      if (!target) continue;
      const judul = pick(row, ['judul']);
      const detail = pick(row, ['detailAktivitas', 'detail']);
      if (!judul && !detail) continue;
      const entry: EntityHistoryNote = {
        id: pick(row, ['idRiwayat', 'id']) || generateId('rkl_imp'),
        judul: judul || 'Catatan Aktivitas',
        detail,
        kategori: pick(row, ['kategori']) || 'Catatan Aktivitas',
        ...(pick(row, ['tanggal']) ? { tanggal: pick(row, ['tanggal']) } : {}),
        ...(pick(row, ['responKlien', 'respon']) ? { respon: pick(row, ['responKlien', 'respon']) } : {}),
        olehNama: pick(row, ['oleh', 'olehNama']) || actor,
        createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso']) || nowIso,
      };
      target.riwayat = [...(target.riwayat ?? []), entry];
    }
  }

  // Lampirkan Dokumen Terkirim Klien
  if (klienDokumenWs) {
    for (const row of readWorksheetAsObjects(klienDokumenWs)) {
      const entityId = pick(row, ['idEntitas', 'idKlien', 'entityId']);
      const entityNama = pick(row, ['namaEntitas', 'namaKlien', 'entityNama']);
      const target =
        (entityId ? pinById.get(entityId) : undefined) ??
        (entityNama ? pinByName.get(entityNama.toLowerCase()) : undefined);
      if (!target) continue;
      const doc = parseSentDocRow(row, nowIso);
      if (doc) {
        target.berkasTerkirim = [...(target.berkasTerkirim ?? []), doc];
      }
    }
  }

  // Hapus array kosong agar bersih sesuai konvensi opsional
  for (const pin of pins) {
    if (pin.riwayat && pin.riwayat.length === 0) delete pin.riwayat;
    if (pin.berkasTerkirim && pin.berkasTerkirim.length === 0) delete pin.berkasTerkirim;
  }

  // ---- Parse Layanan Pelanggan ----
  const pelangganMap = new Map<string, PelangganRecord>();
  const pelangganByName = new Map<string, PelangganRecord>();

  if (pelangganWs) {
    for (const row of readWorksheetAsObjects(pelangganWs)) {
      const namaPelanggan = pick(row, ['namaPelanggan', 'namaKlien', 'nama']);
      if (namaPelanggan.length < 2) continue;
      const pelId = pick(row, ['idPelanggan', 'id']) || `pel_imp_${namaPelanggan.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      let rec =
        pelangganMap.get(pelId) ?? pelangganByName.get(namaPelanggan.toLowerCase());
      if (!rec) {
        rec = {
          id: pelId,
          namaPelanggan,
          industriPerusahaan: pick(row, ['industriPerusahaan', 'industri']) || 'Umum',
          kontak: pick(row, ['kontak']),
          namaPic: pick(row, ['namaPic']),
          jabatanPic: pick(row, ['jabatanPic']),
          catatanUmum: pick(row, ['catatanUmum']),
          projects: createEmptyPelangganProjects(nowIso),
          createdByNama: pick(row, ['dibuatOleh', 'createdByNama']) || actor,
          createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso']) || nowIso,
          updatedAtIso: pick(row, ['diperbaruiPadaIso', 'updatedAtIso']) || nowIso,
        };
        pelangganMap.set(rec.id, rec);
        pelangganByName.set(rec.namaPelanggan.toLowerCase(), rec);
      }

      const key =
        labelToPelangganProjectKey(pick(row, ['kunciLayanan'])) ??
        labelToPelangganProjectKey(pick(row, ['namaLayanan', 'liniSolusi']));
      if (!key) continue;

      const estNilai = parseOptionalInt(pick(row, ['estimasiNilaiRp']));
      const compProduk = pick(row, ['kompetitorProduk']);
      const compPenyedia = pick(row, ['kompetitorPenyedia']);
      const compLama = pick(row, ['lamaKontrak', 'kompetitorLamaKontrak']);
      const compHarga = parseOptionalInt(pick(row, ['estHargaKompetitorRp', 'kompetitorHargaRp']));
      const hasComp = Boolean(compProduk || compPenyedia || compLama || compHarga !== undefined);

      rec.projects[key] = {
        key,
        status: labelToPelangganStatus(pick(row, ['status'])),
        detailProgress: pick(row, ['detailProgres', 'detailProgress']),
        ...(estNilai !== undefined ? { estimasiNilaiRp: estNilai } : {}),
        ...(hasComp
          ? {
              informasiPengguna: {
                namaProduk: compProduk,
                provider: compPenyedia,
                lamaKontrak: compLama,
                ...(compHarga !== undefined ? { estHargaRp: compHarga } : {}),
              },
            }
          : {}),
        updatedAtIso: pick(row, ['diperbaruiPadaIso', 'updatedAtIso']) || nowIso,
        updatedByNama: pick(row, ['diperbaruiOleh', 'updatedByNama']) || null,
        riwayat: [],
      };
    }
  }

  if (pelangganRiwayatWs) {
    for (const row of readWorksheetAsObjects(pelangganRiwayatWs)) {
      const pelId = pick(row, ['idPelanggan', 'pelangganId']);
      const namaPel = pick(row, ['namaPelanggan', 'namaKlien']);
      const rec =
        (pelId ? pelangganMap.get(pelId) : undefined) ??
        (namaPel ? pelangganByName.get(namaPel.toLowerCase()) : undefined);
      if (!rec) continue;
      const key =
        labelToPelangganProjectKey(pick(row, ['kunciLayanan'])) ??
        labelToPelangganProjectKey(pick(row, ['namaLayanan', 'liniSolusi']));
      if (!key) continue;
      const detail = pick(row, ['detail']);
      if (!detail) continue;

      const estNilai = parseOptionalInt(pick(row, ['estimasiNilaiRp']));
      const prevEstNilai = parseOptionalInt(pick(row, ['estNilaiSebelumnyaRp', 'previousEstimasiNilaiRp']));
      const prevStatusRaw = pick(row, ['statusSebelumnya', 'previousStatus']);
      const log: PelangganProjectProgressLog = {
        id: pick(row, ['idLog', 'id']) || generateId('plog_imp'),
        ...(labelToPelangganKegiatan(pick(row, ['kegiatan']))
          ? { kegiatan: labelToPelangganKegiatan(pick(row, ['kegiatan'])) }
          : {}),
        status: labelToPelangganStatus(pick(row, ['status'])),
        ...(prevStatusRaw ? { previousStatus: labelToPelangganStatus(prevStatusRaw) } : {}),
        detail,
        ...(pick(row, ['tanggalPenawaran', 'tanggal'])
          ? { tanggalPenawaran: pick(row, ['tanggalPenawaran', 'tanggal']) }
          : {}),
        ...(pick(row, ['respon']) ? { respon: pick(row, ['respon']) } : {}),
        ...(estNilai !== undefined ? { estimasiNilaiRp: estNilai } : {}),
        ...(prevEstNilai !== undefined ? { previousEstimasiNilaiRp: prevEstNilai } : {}),
        olehNama: pick(row, ['oleh', 'olehNama']) || actor,
        createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso']) || nowIso,
      };
      rec.projects[key].riwayat.push(log);
    }
  }

  // ---- Parse Mitra / Principal ----
  const principals: PrincipalRecord[] = [];
  const mitraById = new Map<string, PrincipalRecord>();
  const mitraByName = new Map<string, PrincipalRecord>();

  if (mitraWs) {
    for (const row of readWorksheetAsObjects(mitraWs)) {
      const namaPrincipal = pick(row, ['namaMitra', 'namaPrincipal', 'nama', 'perusahaan']);
      if (namaPrincipal.length < 2) continue;
      const rawId = pick(row, ['idMitra', 'id']);
      const id =
        rawId && !/^\(otomatis\)$/i.test(rawId) ? rawId : generateId('prc_imp');
      const alamatLengkap = parseAlamatFromFlatRow(row);
      const kotaNegara =
        pick(row, ['kotaNegaraRingkas', 'kotaNegara', 'kota']) ||
        alamatLengkap?.kotaKab ||
        'Jakarta';

      const kontakPerusahaan: KontakSaluran = {
        website: pick(row, ['website', 'web', 'url']),
        telepon: normalizeIndonesiaPhoneForStorage(pick(row, ['teleponPerusahaan', 'telepon', 'telpon'])),
        whatsapp: normalizeIndonesiaPhoneForStorage(pick(row, ['whatsappPerusahaan', 'whatsapp', 'wa'])),
        email: pick(row, ['emailPerusahaan', 'email']),
      };
      const pic: KlienPicInfo = {
        nama: pick(row, ['namaPic', 'pic']) || 'Tim Kemitraan',
        jabatan: pick(row, ['jabatanPic', 'jabatan']) || 'Account Manager',
        whatsapp: normalizeIndonesiaPhoneForStorage(pick(row, ['whatsappPic', 'picWhatsapp'])),
        email: pick(row, ['emailPic', 'picEmail']),
      };
      const legacyKontak =
        pick(row, ['ringkasanKontak', 'kontak']) ||
        [pic.whatsapp || kontakPerusahaan.whatsapp || kontakPerusahaan.telepon, pic.email || kontakPerusahaan.email]
          .filter(Boolean)
          .join(' / ') ||
        'Belum diisi';

      const rawLat = pick(row, ['latitude', 'lat']);
      const rawLng = pick(row, ['longitude', 'lng', 'lon']);
      const lat = rawLat ? Number(rawLat.replace(',', '.')) : Number.NaN;
      const lng = rawLng ? Number(rawLng.replace(',', '.')) : Number.NaN;
      const hasCoords = isValidLatitudeLongitude(lat, lng);

      const rec: PrincipalRecord = {
        id,
        namaPrincipal,
        kategoriUtama:
          pick(row, ['industriFokusLini', 'kategoriUtama', 'industri', 'kategori']) ||
          'Produk & Layanan Umum',
        tierKemitraan: labelToTier(pick(row, ['tierKemitraan', 'tier'])),
        statusKerjasama: normalizePrincipalStatus(pick(row, ['statusKerjasama', 'status'])),
        kotaNegara,
        ...(alamatLengkap ? { alamatLengkap } : {}),
        ...(hasCoords ? { latitude: lat, longitude: lng } : {}),
        website: kontakPerusahaan.website ?? '',
        namaPic: pic.nama ?? 'Tim Kemitraan',
        jabatanPic: pic.jabatan ?? 'Account Manager',
        kontak: legacyKontak,
        ...(kontakPerusahaan.website || kontakPerusahaan.telepon || kontakPerusahaan.whatsapp || kontakPerusahaan.email
          ? { kontakPerusahaan }
          : {}),
        ...(pic.nama || pic.jabatan || pic.whatsapp || pic.email ? { pic } : {}),
        catatanUmum: pick(row, ['catatanUmum', 'catatan']),
        produk: [],
        riwayat: [],
        berkasTerkirim: [],
        createdByNama: pick(row, ['dibuatOleh', 'createdByNama']) || actor,
        createdAtIso: pick(row, ['tanggalDibuatIso', 'createdAtIso', 'dibuatPada']) || nowIso,
        updatedAtIso: pick(row, ['terakhirDiperbaruiIso', 'updatedAtIso', 'diperbaruiPada']) || nowIso,
      };
      principals.push(rec);
      mitraById.set(rec.id, rec);
      mitraByName.set(rec.namaPrincipal.toLowerCase(), rec);
    }
  }

  // Lampirkan Produk & Harga Mitra
  if (mitraProdukWs) {
    for (const row of readWorksheetAsObjects(mitraProdukWs)) {
      const mitraId = pick(row, ['idMitra', 'mitraId']);
      const namaMitra = pick(row, ['namaMitra', 'namaPrincipal']);
      const target =
        (mitraId ? mitraById.get(mitraId) : undefined) ??
        (namaMitra ? mitraByName.get(namaMitra.toLowerCase()) : undefined);
      if (!target) continue;
      const namaProduk = pick(row, ['namaProduk', 'produk']);
      if (!namaProduk) continue;

      const hargaModal = parseOptionalInt(pick(row, ['hargaModalRp', 'hargaPrincipalRp', 'hargaMitraRp'])) ?? 0;
      const hargaJual = parseOptionalInt(pick(row, ['hargaJualRp'])) ?? 0;
      const minOrder = parseOptionalInt(pick(row, ['minOrder', 'minimumOrder']));
      const rawAktif = pick(row, ['statusAktif', 'aktif']).toLowerCase();
      const aktif = rawAktif === 'nonaktif' || rawAktif === 'false' || rawAktif === '0' ? false : true;
      const rawSpec = normalizeMitraSpesialisasi(pick(row, ['spesialisasi']));
      const prod: PrincipalProductItem = {
        id: pick(row, ['idProduk', 'id']) || generateId('prd_imp'),
        namaProduk,
        sku: pick(row, ['kodeSku', 'sku']) || `SKU-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        spesialisasi: (rawSpec ?? resolveProductSpesialisasi({
          spesialisasi: undefined,
          kategoriProduk: pick(row, ['kategoriProduk']),
          namaProduk,
        })) as MitraSpesialisasi,
        kategoriProduk: pick(row, ['kategoriProduk']) || 'Umum',
        satuan: pick(row, ['satuan']) || 'Unit',
        ...(minOrder !== undefined && minOrder > 0 ? { minimumOrder: minOrder } : {}),
        hargaPrincipalRp: hargaModal,
        hargaJualRp: hargaJual,
        garansiSla: pick(row, ['garansiSla', 'garansi']),
        spesifikasi: pick(row, ['spesifikasi']),
        aktif,
        updatedByNama: pick(row, ['diperbaruiOleh', 'updatedByNama']) || actor,
        updatedAtIso: pick(row, ['diperbaruiPadaIso', 'updatedAtIso']) || nowIso,
      };
      target.produk.push(prod);
    }
  }

  // Lampirkan Riwayat Mitra
  if (mitraRiwayatWs) {
    for (const row of readWorksheetAsObjects(mitraRiwayatWs)) {
      const mitraId = pick(row, ['idMitra', 'mitraId']);
      const namaMitra = pick(row, ['namaMitra', 'namaPrincipal']);
      const target =
        (mitraId ? mitraById.get(mitraId) : undefined) ??
        (namaMitra ? mitraByName.get(namaMitra.toLowerCase()) : undefined);
      if (!target) continue;
      const judul = pick(row, ['judul']);
      const detail = pick(row, ['detail']);
      if (!judul && !detail) continue;

      const hargaLama = parseOptionalInt(pick(row, ['hargaLamaRp']));
      const hargaBaru = parseOptionalInt(pick(row, ['hargaBaruRp']));
      const statusLamaRaw = pick(row, ['statusLama']);
      const statusBaruRaw = pick(row, ['statusBaru']);
      const entry: PrincipalHistoryEntry = {
        id: pick(row, ['idRiwayat', 'id']) || generateId('prchis_imp'),
        kategori: labelToPrincipalHistoryKategori(pick(row, ['kategori'])),
        ...(pick(row, ['tanggal']) ? { tanggal: pick(row, ['tanggal']) } : {}),
        judul: judul || 'Aktivitas Mitra',
        detail,
        ...(pick(row, ['respon']) ? { respon: pick(row, ['respon']) } : {}),
        ...(pick(row, ['idProduk', 'produkId']) ? { produkId: pick(row, ['idProduk', 'produkId']) } : {}),
        ...(pick(row, ['namaProduk', 'produkNama']) ? { produkNama: pick(row, ['namaProduk', 'produkNama']) } : {}),
        ...(hargaLama !== undefined ? { hargaLamaRp: hargaLama } : {}),
        ...(hargaBaru !== undefined ? { hargaBaruRp: hargaBaru } : {}),
        ...(statusLamaRaw ? { statusLama: normalizePrincipalStatus(statusLamaRaw) } : {}),
        ...(statusBaruRaw ? { statusBaru: normalizePrincipalStatus(statusBaruRaw) } : {}),
        olehNama: pick(row, ['oleh', 'olehNama']) || actor,
        createdAtIso: pick(row, ['dibuatPadaIso', 'createdAtIso']) || nowIso,
      };
      target.riwayat.push(entry);
    }
  }

  // Lampirkan Dokumen Terkirim Mitra
  if (mitraDokumenWs) {
    for (const row of readWorksheetAsObjects(mitraDokumenWs)) {
      const mitraId = pick(row, ['idEntitas', 'idMitra', 'mitraId']);
      const namaMitra = pick(row, ['namaEntitas', 'namaMitra', 'namaPrincipal']);
      const target =
        (mitraId ? mitraById.get(mitraId) : undefined) ??
        (namaMitra ? mitraByName.get(namaMitra.toLowerCase()) : undefined);
      if (!target) continue;
      const doc = parseSentDocRow(row, nowIso);
      if (doc) {
        target.berkasTerkirim = [...(target.berkasTerkirim ?? []), doc];
      }
    }
  }

  const normalizedPrincipals = principals.map((rec) => {
    const cleaned: PrincipalRecord = {
      ...rec,
      ...(rec.berkasTerkirim && rec.berkasTerkirim.length === 0
        ? {}
        : { berkasTerkirim: rec.berkasTerkirim }),
    };
    if (cleaned.berkasTerkirim && cleaned.berkasTerkirim.length === 0) {
      delete cleaned.berkasTerkirim;
    }
    return normalizePrincipalRecord(cleaned);
  });

  const pelanggan = Array.from(pelangganMap.values()).map(normalizePelangganRecord);

  if (pins.length === 0 && normalizedPrincipals.length === 0 && pelanggan.length === 0) {
    return {
      ok: false,
      message:
        'Tidak ada data Klien, Mitra, atau Pelanggan valid yang ditemukan pada berkas Excel tersebut.',
    };
  }

  return { ok: true, pins, principals: normalizedPrincipals, pelanggan };
}

