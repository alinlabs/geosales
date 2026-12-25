import {
  parseDelimitedTable,
  rowsToDelimitedCsv,
  type CsvDelimiter,
} from '@/lib/utilitas/spreadsheet-io';
import { normalizeIndonesiaPhoneForStorage } from '@/lib/utilitas/number-input';
import {
  isValidLatitudeLongitude,
  resolveCityDefaultCoords,
  type UnifiedMapPin,
} from '@/services/geomarketing-logic';
import {
  buildPrincipalCsv,
  createPrincipalRecord,
  normalizePrincipalRecord,
  normalizePrincipalStatus,
} from '@/services/principal-logic';
import { normalizePelangganRecord } from '@/services/pelanggan-logic';
import type {
  AlamatHirarki,
  BlueprintDivisiId,
  CrmRecord,
  EntityHistoryNote,
  GeoMarketingPin,
  KlienPicInfo,
  KontakSaluran,
  PelangganRecord,
  PrincipalHistoryEntry,
  PrincipalProductItem,
  PrincipalRecord,
  PrincipalStatus,
  PrincipalTier,
  SentDocumentRecord,
} from '@/types/blueprint';
import {
  formatAlamatSingkat,
  hasAnyAlamatHirarki,
  normalizeAlamatHirarki,
  padRtRw,
  sanitizeDigits,
} from './address-helpers';
import {
  getKlienKategoriLabel,
  normalizeKlienKategori,
} from './klien-kategori';

function divisiToLabel(div?: BlueprintDivisiId): string {
  return div === 'ruangkarya' ? 'RuangKarya by GMG' : 'GMG Technology';
}

function parseDivisi(raw: string): BlueprintDivisiId {
  const s = raw.toLowerCase();
  if (s.includes('ruang') || s.includes('interior') || s.includes('print')) {
    return 'ruangkarya';
  }
  return 'gmg_technology';
}

function parseStatusPipeline(
  raw: string,
  kategori: GeoMarketingPin['kategori'],
): CrmRecord['statusPipeline'] {
  const s = raw.toLowerCase().replace(/_/g, ' ');
  if (s.includes('presentasi') || s.includes('penawaran')) return 'presentasi_penawaran';
  if (s.includes('nego')) return 'negosiasi';
  if (s.includes('aktif')) return 'aktif_kerjasama';
  if (s.includes('mitra siap')) return 'mitra_siap';
  if (s.includes('prospek baru')) return 'prospek_baru';
  if (kategori === 'klien') return 'aktif_kerjasama';
  if (kategori === 'qualified') return 'negosiasi';
  if (kategori === 'prospek') return 'presentasi_penawaran';
  return 'prospek_baru';
}

export function buildKlienCsv(
  pins: readonly UnifiedMapPin[],
  options?: { delimiter?: CsvDelimiter; includeBom?: boolean },
): string {
  const headers = [
    'Nama Klien',
    'Jenis',
    'Industri',
    'Kota / Provinsi',
    'Provinsi',
    'Kota / Kabupaten',
    'Kecamatan',
    'Desa / Kelurahan',
    'Detail Alamat',
    'RT',
    'RW',
    'Kode Pos',
    'Alamat',
    'Web',
    'Telpon',
    'Whatsapp',
    'Email',
    'Nama PIC',
    'Jabatan PIC',
    'Whatsapp PIC',
    'Email PIC',
    'PIC / Kontak',
    'Estimasi Nilai (Juta Rp)',
    'Latitude',
    'Longitude',
    'Catatan',
    'ID Klien',
    'Divisi Minat',
    'Status Pipeline',
    'ID Provinsi',
    'ID Kota / Kab',
    'ID Kecamatan',
    'ID Desa / Kel',
    'Jumlah Riwayat',
    'Jumlah Dokumen',
    'Dibuat Oleh',
    'Dibuat Pada (ISO)',
    'Diperbarui Pada (ISO)',
  ];

  const rows = pins.map((pin) => {
    const al = pin.alamatLengkap;
    const kp = pin.kontakPerusahaan;
    const pic = pin.pic;
    return [
      pin.namaLokasi,
      getKlienKategoriLabel(pin.kategori),
      pin.industri,
      pin.kotaProvinsi,
      al?.provinsi ?? '',
      al?.kotaKab ?? '',
      al?.kecamatan ?? '',
      al?.desaKelurahan ?? '',
      al?.detailJalan ?? '',
      al?.rt ? padRtRw(al.rt) : '',
      al?.rw ? padRtRw(al.rw) : '',
      al?.kodePos ? sanitizeDigits(al.kodePos, 5) : '',
      pin.alamatSingkat,
      kp?.website ?? '',
      kp?.telepon ?? '',
      kp?.whatsapp ?? '',
      kp?.email ?? '',
      pic?.nama ?? '',
      pic?.jabatan ?? '',
      pic?.whatsapp ?? '',
      pic?.email ?? '',
      pin.kontakPic,
      String(pin.estimasiNilaiJutaRp || 0),
      String(pin.latitude),
      String(pin.longitude),
      pin.catatanLapangan,
      pin.id,
      divisiToLabel(pin.divisiMinat),
      pin.statusPipeline,
      al?.provinsiId ?? '',
      al?.kotaKabId ?? '',
      al?.kecamatanId ?? '',
      al?.desaKelurahanId ?? '',
      String((pin.riwayat ?? []).length),
      String((pin.berkasTerkirim ?? []).length),
      pin.createdByNama ?? '',
      pin.createdAtIso ?? '',
      pin.updatedAtIso ?? '',
    ];
  });

  return rowsToDelimitedCsv([headers, ...rows], {
    delimiter: options?.delimiter ?? ',',
    includeBom: options?.includeBom ?? false,
    protectFormulas: true,
  });
}

export function buildKlienJson(
  pins: readonly UnifiedMapPin[],
  pelangganRecords?: readonly PelangganRecord[],
): string {
  const serializedPins = pins.map((pin) => ({
    id: pin.id,
    namaLokasi: pin.namaLokasi,
    kategori: pin.kategori,
    industri: pin.industri,
    kotaProvinsi: pin.kotaProvinsi,
    alamatSingkat: pin.alamatSingkat,
    ...(pin.alamatLengkap ? { alamatLengkap: pin.alamatLengkap } : {}),
    kontakPic: pin.kontakPic,
    ...(pin.kontakPerusahaan
      ? { kontakPerusahaan: pin.kontakPerusahaan }
      : {}),
    ...(pin.pic ? { pic: pin.pic } : {}),
    divisiMinat: pin.divisiMinat,
    statusPipeline: pin.statusPipeline,
    estimasiNilaiJutaRp: pin.estimasiNilaiJutaRp,
    latitude: pin.latitude,
    longitude: pin.longitude,
    catatanLapangan: pin.catatanLapangan,
    ...(pin.riwayat && pin.riwayat.length > 0 ? { riwayat: pin.riwayat } : {}),
    ...(pin.berkasTerkirim && pin.berkasTerkirim.length > 0
      ? { berkasTerkirim: pin.berkasTerkirim }
      : {}),
    createdByNama: pin.createdByNama,
    createdAtIso: pin.createdAtIso,
    updatedAtIso: pin.updatedAtIso,
  }));

  if (pelangganRecords && pelangganRecords.length > 0) {
    return JSON.stringify(
      {
        schemaVersion: 2,
        exportedAtIso: new Date().toISOString(),
        data: serializedPins,
        layananPelanggan: pelangganRecords.map(normalizePelangganRecord),
      },
      null,
      2,
    );
  }

  return JSON.stringify(serializedPins, null, 2);
}

export function buildMitraCsv(
  principals: readonly PrincipalRecord[],
  options?: { delimiter?: CsvDelimiter; includeBom?: boolean },
): string {
  return buildPrincipalCsv(principals, options);
}

export function buildMitraJson(principals: readonly PrincipalRecord[]): string {
  return JSON.stringify(principals.map(normalizePrincipalRecord), null, 2);
}

export function parseCsvTable(rawText: string): string[][] {
  return parseDelimitedTable(rawText);
}

function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickField(
  obj: Record<string, unknown>,
  aliases: readonly string[],
): string {
  const normalizedMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    normalizedMap.set(normalizeHeaderKey(k), v);
  }
  for (const alias of aliases) {
    const val = normalizedMap.get(normalizeHeaderKey(alias));
    if (val !== undefined && val !== null && String(val).trim().length > 0) {
      return String(val).trim();
    }
  }
  return '';
}

function extractRawObjects(
  fileName: string,
  content: string,
):
  | {
      ok: true;
      objects: Record<string, unknown>[];
      pelanggan: PelangganRecord[];
    }
  | { ok: false; message: string } {
  const lowerName = fileName.toLowerCase();
  const trimmed = content.trim();
  if (!trimmed) {
    return { ok: false, message: 'Isi berkas kosong.' };
  }

  if (lowerName.endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return {
          ok: true,
          objects: parsed.filter(
            (x): x is Record<string, unknown> =>
              Boolean(x) && typeof x === 'object' && !Array.isArray(x),
          ),
          pelanggan: [],
        };
      }
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        const rawPelanggan = Array.isArray(record.layananPelanggan)
          ? (record.layananPelanggan as PelangganRecord[]).map(normalizePelangganRecord)
          : [];
        const list = record.items ?? record.data ?? record.records;
        if (Array.isArray(list)) {
          return {
            ok: true,
            objects: list.filter(
              (x): x is Record<string, unknown> =>
                Boolean(x) && typeof x === 'object' && !Array.isArray(x),
            ),
            pelanggan: rawPelanggan,
          };
        }
        return { ok: true, objects: [record], pelanggan: rawPelanggan };
      }
      return { ok: false, message: 'Format JSON tidak dikenali.' };
    } catch {
      return { ok: false, message: 'Berkas JSON tidak valid atau rusak.' };
    }
  }

  const table = parseCsvTable(trimmed);
  if (table.length < 2) {
    return {
      ok: false,
      message: 'Berkas CSV minimal harus memiliki 1 baris header dan 1 baris data.',
    };
  }
  const headers = table[0] ?? [];
  const objects = table.slice(1).map((cols) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
  return { ok: true, objects, pelanggan: [] };
}

function generateImportId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeEntityHistoryArray(raw: unknown): EntityHistoryNote[] {
  if (!Array.isArray(raw)) return [];
  const result: EntityHistoryNote[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const judul = typeof r.judul === 'string' ? r.judul.trim() : '';
    const detail = typeof r.detail === 'string' ? r.detail.trim() : '';
    if (!judul && !detail) continue;
    const createdAtIso =
      typeof r.createdAtIso === 'string' && r.createdAtIso.trim()
        ? r.createdAtIso.trim()
        : new Date().toISOString();
    result.push({
      id:
        typeof r.id === 'string' && r.id.trim()
          ? r.id.trim()
          : generateImportId('rkl_imp'),
      judul: judul || 'Catatan Aktivitas',
      detail,
      kategori:
        typeof r.kategori === 'string' && r.kategori.trim()
          ? r.kategori.trim()
          : 'Catatan Aktivitas',
      ...(typeof r.tanggal === 'string' && r.tanggal.trim()
        ? { tanggal: r.tanggal.trim() }
        : {}),
      ...(typeof r.respon === 'string' && r.respon.trim()
        ? { respon: r.respon.trim() }
        : {}),
      olehNama:
        typeof r.olehNama === 'string' && r.olehNama.trim()
          ? r.olehNama.trim()
          : 'Tim Internal',
      createdAtIso,
    });
  }
  return result;
}

function sanitizeSentDocsArray(raw: unknown): SentDocumentRecord[] {
  if (!Array.isArray(raw)) return [];
  const result: SentDocumentRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    const namaBerkas = typeof d.namaBerkas === 'string' ? d.namaBerkas.trim() : '';
    if (!namaBerkas) continue;
    const createdAtIso =
      typeof d.createdAtIso === 'string' && d.createdAtIso.trim()
        ? d.createdAtIso.trim()
        : new Date().toISOString();
    result.push({
      id:
        typeof d.id === 'string' && d.id.trim()
          ? d.id.trim()
          : generateImportId('doc_imp'),
      namaBerkas,
      kategoriDokumen:
        (typeof d.kategoriDokumen === 'string' && d.kategoriDokumen.trim()
          ? d.kategoriDokumen.trim()
          : 'Lainnya') as SentDocumentRecord['kategoriDokumen'],
      tanggalKirim:
        typeof d.tanggalKirim === 'string' && d.tanggalKirim.trim()
          ? d.tanggalKirim.trim()
          : createdAtIso.slice(0, 10),
      catatan: typeof d.catatan === 'string' ? d.catatan.trim() : '',
      ...(typeof d.tautanEksternal === 'string' && d.tautanEksternal.trim()
        ? { tautanEksternal: d.tautanEksternal.trim() }
        : {}),
      ...(typeof d.fileName === 'string' && d.fileName.trim()
        ? { fileName: d.fileName.trim() }
        : {}),
      ...(typeof d.mimeType === 'string' && d.mimeType.trim()
        ? { mimeType: d.mimeType.trim() }
        : {}),
      ...(typeof d.sizeBytes === 'number' && Number.isFinite(d.sizeBytes)
        ? { sizeBytes: Math.max(0, Math.round(d.sizeBytes)) }
        : {}),
      dikirimOlehNama:
        typeof d.dikirimOlehNama === 'string' && d.dikirimOlehNama.trim()
          ? d.dikirimOlehNama.trim()
          : 'Tim Internal',
      createdAtIso,
    });
  }
  return result;
}

export function parseKlienImportFile(
  fileName: string,
  content: string,
  actorName: string,
):
  | { ok: true; pins: GeoMarketingPin[]; pelanggan?: PelangganRecord[] }
  | { ok: false; message: string } {
  const extracted = extractRawObjects(fileName, content);
  if (!extracted.ok) return extracted;

  const nowIso = new Date().toISOString();
  const pins: GeoMarketingPin[] = [];

  for (const obj of extracted.objects) {
    const namaLokasi = pickField(obj, [
      'namaLokasi',
      'namaKlien',
      'nama',
      'name',
      'perusahaan',
    ]);
    if (namaLokasi.length < 2) continue;

    const rawId = pickField(obj, ['idKlien', 'id']);
    const id =
      rawId && !/^\(otomatis\)$/i.test(rawId) ? rawId : generateImportId('geo_imp');
    const rawJenis = pickField(obj, [
      'kategori',
      'statusKategori',
      'jenis',
      'status',
      'type',
    ]).toLowerCase();
    const kategori: GeoMarketingPin['kategori'] = normalizeKlienKategori(rawJenis);

    const nestedAlamat =
      obj.alamatLengkap && typeof obj.alamatLengkap === 'object'
        ? (obj.alamatLengkap as Partial<AlamatHirarki>)
        : null;
    const rawAlamatHirarki: Partial<AlamatHirarki> = {
      provinsiId: nestedAlamat?.provinsiId || pickField(obj, ['provinsiId', 'idProvinsi']),
      provinsi: nestedAlamat?.provinsi || pickField(obj, ['provinsi', 'province']),
      kotaKabId: nestedAlamat?.kotaKabId || pickField(obj, ['kotaKabId', 'idKotaKab']),
      kotaKab:
        nestedAlamat?.kotaKab ||
        pickField(obj, ['kotaKab', 'kotaKabupaten', 'kabupaten', 'regency']),
      kecamatanId:
        nestedAlamat?.kecamatanId || pickField(obj, ['kecamatanId', 'idKecamatan']),
      kecamatan: nestedAlamat?.kecamatan || pickField(obj, ['kecamatan', 'district']),
      desaKelurahanId:
        nestedAlamat?.desaKelurahanId ||
        pickField(obj, ['desaKelurahanId', 'idDesaKel', 'idDesaKelurahan']),
      desaKelurahan:
        nestedAlamat?.desaKelurahan ||
        pickField(obj, ['desaKelurahan', 'desa', 'kelurahan', 'village']),
      detailJalan:
        nestedAlamat?.detailJalan ||
        pickField(obj, ['detailAlamat', 'detailJalan', 'detailJalanBlokNo', 'jalan', 'street']),
      rt: nestedAlamat?.rt || pickField(obj, ['rt']),
      rw: nestedAlamat?.rw || pickField(obj, ['rw']),
      kodePos: nestedAlamat?.kodePos || pickField(obj, ['kodePos', 'postalCode']),
    };
    const alamatLengkap = hasAnyAlamatHirarki(rawAlamatHirarki)
      ? normalizeAlamatHirarki(rawAlamatHirarki)
      : undefined;

    const kotaProvinsi =
      pickField(obj, ['kotaProvinsi', 'kotaProvinsiRingkas', 'kota', 'city', 'lokasi']) ||
      alamatLengkap?.kotaKab ||
      'Jakarta';
    const industri =
      pickField(obj, ['industri', 'industriSektor', 'industry', 'bidang', 'sektor']) ||
      'Umum / Lainnya';
    const alamatSingkat =
      pickField(obj, ['alamatSingkat', 'alamat', 'address']) ||
      (alamatLengkap ? formatAlamatSingkat(alamatLengkap) : '');
    const nestedKontak =
      obj.kontakPerusahaan && typeof obj.kontakPerusahaan === 'object'
        ? (obj.kontakPerusahaan as Partial<KontakSaluran>)
        : null;
    const kontakPerusahaan: KontakSaluran = {
      website: nestedKontak?.website || pickField(obj, ['website', 'web']),
      telepon: normalizeIndonesiaPhoneForStorage(
        nestedKontak?.telepon ||
          pickField(obj, ['telepon', 'teleponPerusahaan', 'telpon', 'phone']),
      ),
      whatsapp: normalizeIndonesiaPhoneForStorage(
        nestedKontak?.whatsapp ||
          pickField(obj, ['whatsapp', 'whatsappPerusahaan', 'wa']),
      ),
      email: nestedKontak?.email || pickField(obj, ['email', 'emailPerusahaan']),
    };
    const hasKontakPerusahaan = Boolean(
      kontakPerusahaan.website ||
        kontakPerusahaan.telepon ||
        kontakPerusahaan.whatsapp ||
        kontakPerusahaan.email,
    );

    const nestedPic =
      obj.pic && typeof obj.pic === 'object'
        ? (obj.pic as Partial<KlienPicInfo>)
        : null;
    const pic: KlienPicInfo = {
      nama: nestedPic?.nama || pickField(obj, ['namaPic', 'picNama']),
      jabatan: nestedPic?.jabatan || pickField(obj, ['jabatanPic', 'picJabatan']),
      whatsapp: normalizeIndonesiaPhoneForStorage(
        nestedPic?.whatsapp || pickField(obj, ['whatsappPic', 'picWhatsapp']),
      ),
      email: nestedPic?.email || pickField(obj, ['emailPic', 'picEmail']),
    };
    const hasPic = Boolean(
      pic.nama || pic.jabatan || pic.whatsapp || pic.email,
    );

    const kontakPic =
      pickField(obj, ['kontakPic', 'ringkasanPic', 'pic', 'kontak', 'contact']) ||
      (pic.nama
        ? pic.jabatan
          ? `${pic.nama} (${pic.jabatan})`
          : pic.nama
        : '');
    const catatanLapangan = pickField(obj, ['catatanLapangan', 'catatan', 'notes']);
    const estimasiRaw = Number(
      pickField(obj, ['estimasiNilaiJutaRp', 'estNilaiJutaRp', 'estimasi', 'nilai']).replace(
        /[^\d.-]/g,
        '',
      ),
    );
    const estimasiNilaiJutaRp = Number.isFinite(estimasiRaw)
      ? Math.max(0, Math.round(estimasiRaw))
      : 0;

    const rawLat = pickField(obj, ['latitude', 'lat']);
    const rawLng = pickField(obj, ['longitude', 'lng', 'lon']);
    let lat = rawLat !== '' ? Number(rawLat.replace(',', '.')) : Number.NaN;
    let lng = rawLng !== '' ? Number(rawLng.replace(',', '.')) : Number.NaN;
    if (!isValidLatitudeLongitude(lat, lng)) {
      const preset = resolveCityDefaultCoords(kotaProvinsi);
      lat = preset?.latitude ?? -6.2088;
      lng = preset?.longitude ?? 106.8456;
    }

    const riwayat = sanitizeEntityHistoryArray(obj.riwayat);
    const berkasTerkirim = sanitizeSentDocsArray(obj.berkasTerkirim);
    const createdByNama =
      pickField(obj, ['createdByNama', 'dibuatOleh']) || actorName || 'Tim Internal';
    const createdAtIso =
      pickField(obj, ['createdAtIso', 'dibuatPadaIso', 'tanggalDibuatIso']) || nowIso;
    const updatedAtIso =
      pickField(obj, ['updatedAtIso', 'diperbaruiPadaIso', 'terakhirDiperbaruiIso']) ||
      nowIso;

    pins.push({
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
      divisiMinat: parseDivisi(pickField(obj, ['divisiMinat', 'divisi'])),
      statusPipeline: parseStatusPipeline(
        pickField(obj, ['statusPipeline', 'pipeline']),
        kategori,
      ),
      estimasiNilaiJutaRp,
      latitude: lat,
      longitude: lng,
      catatanLapangan,
      ...(riwayat.length > 0 ? { riwayat } : {}),
      ...(berkasTerkirim.length > 0 ? { berkasTerkirim } : {}),
      createdByNama,
      createdAtIso,
      updatedAtIso,
    });
  }

  if (pins.length === 0) {
    return {
      ok: false,
      message: 'Tidak ada data klien valid yang ditemukan pada berkas.',
    };
  }

  return {
    ok: true,
    pins,
    ...(extracted.pelanggan.length > 0 ? { pelanggan: extracted.pelanggan } : {}),
  };
}

function normalizeTier(raw: string): PrincipalTier {
  const s = raw.toLowerCase();
  if (s.includes('oem') || s.includes('pabrik')) return 'oem_factory';
  if (s.includes('distributor')) return 'distributor_resmi';
  if (s.includes('authorized') || s.includes('resmi')) return 'authorized_partner';
  return 'supplier_langsung';
}

function normalizeStatus(raw: string): PrincipalStatus {
  return normalizePrincipalStatus(raw);
}

export function parseMitraImportFile(
  fileName: string,
  content: string,
  actorName: string,
): { ok: true; principals: PrincipalRecord[] } | { ok: false; message: string } {
  const extracted = extractRawObjects(fileName, content);
  if (!extracted.ok) return extracted;

  const principals: PrincipalRecord[] = [];
  const nowIso = new Date().toISOString();

  for (const obj of extracted.objects) {
    const namaPrincipal = pickField(obj, [
      'namaPrincipal',
      'namaMitra',
      'nama',
      'name',
      'perusahaan',
    ]);
    if (namaPrincipal.length < 2) continue;

    const rawId = pickField(obj, ['idMitra', 'id']);
    const id =
      rawId && !/^\(otomatis\)$/i.test(rawId) ? rawId : undefined;
    const kategoriUtama =
      pickField(obj, ['kategoriUtama', 'industriFokusLini', 'industri', 'kategori', 'produk']) ||
      'Produk & Layanan Umum';
    const nestedAlamat =
      obj.alamatLengkap && typeof obj.alamatLengkap === 'object'
        ? (obj.alamatLengkap as Partial<AlamatHirarki>)
        : null;
    const rawAlamatHirarki: Partial<AlamatHirarki> = {
      provinsiId: nestedAlamat?.provinsiId || pickField(obj, ['provinsiId', 'idProvinsi']),
      provinsi: nestedAlamat?.provinsi || pickField(obj, ['provinsi', 'province']),
      kotaKabId: nestedAlamat?.kotaKabId || pickField(obj, ['kotaKabId', 'idKotaKab']),
      kotaKab:
        nestedAlamat?.kotaKab ||
        pickField(obj, ['kotaKab', 'kotaKabupaten', 'kabupaten', 'regency']),
      kecamatanId:
        nestedAlamat?.kecamatanId || pickField(obj, ['kecamatanId', 'idKecamatan']),
      kecamatan: nestedAlamat?.kecamatan || pickField(obj, ['kecamatan', 'district']),
      desaKelurahanId:
        nestedAlamat?.desaKelurahanId ||
        pickField(obj, ['desaKelurahanId', 'idDesaKel', 'idDesaKelurahan']),
      desaKelurahan:
        nestedAlamat?.desaKelurahan ||
        pickField(obj, ['desaKelurahan', 'desa', 'kelurahan', 'village']),
      detailJalan:
        nestedAlamat?.detailJalan ||
        pickField(obj, ['detailAlamat', 'detailJalan', 'detailJalanBlokNo', 'jalan', 'street']),
      rt: nestedAlamat?.rt || pickField(obj, ['rt']),
      rw: nestedAlamat?.rw || pickField(obj, ['rw']),
      kodePos: nestedAlamat?.kodePos || pickField(obj, ['kodePos', 'postalCode']),
    };
    const alamatLengkap = hasAnyAlamatHirarki(rawAlamatHirarki)
      ? normalizeAlamatHirarki(rawAlamatHirarki)
      : undefined;

    const kotaNegara =
      pickField(obj, ['kotaNegara', 'kotaNegaraRingkas', 'kota', 'city', 'lokasi']) ||
      alamatLengkap?.kotaKab ||
      'Jakarta';
    const tierKemitraan = normalizeTier(
      pickField(obj, ['tierKemitraan', 'tier', 'jenis']),
    );
    const statusKerjasama = normalizeStatus(
      pickField(obj, ['statusKerjasama', 'status']),
    );

    const nestedKontak =
      obj.kontakPerusahaan && typeof obj.kontakPerusahaan === 'object'
        ? (obj.kontakPerusahaan as Partial<KontakSaluran>)
        : null;
    const kontakPerusahaan: KontakSaluran = {
      website: nestedKontak?.website || pickField(obj, ['website', 'web', 'url', 'portal']),
      telepon: normalizeIndonesiaPhoneForStorage(
        nestedKontak?.telepon || pickField(obj, ['teleponPerusahaan', 'telepon', 'telpon']),
      ),
      whatsapp: normalizeIndonesiaPhoneForStorage(
        nestedKontak?.whatsapp || pickField(obj, ['whatsappPerusahaan', 'whatsapp', 'wa']),
      ),
      email: nestedKontak?.email || pickField(obj, ['emailPerusahaan', 'email']),
    };

    const nestedPic =
      obj.pic && typeof obj.pic === 'object'
        ? (obj.pic as Partial<KlienPicInfo>)
        : null;
    const pic: KlienPicInfo = {
      nama: nestedPic?.nama || pickField(obj, ['namaPic', 'pic']) || 'Tim Kemitraan',
      jabatan:
        nestedPic?.jabatan || pickField(obj, ['jabatanPic', 'jabatan']) || 'Account Manager',
      whatsapp: normalizeIndonesiaPhoneForStorage(
        nestedPic?.whatsapp || pickField(obj, ['whatsappPic', 'picWhatsapp']),
      ),
      email: nestedPic?.email || pickField(obj, ['emailPic', 'picEmail']),
    };

    const kontak =
      pickField(obj, ['kontak', 'ringkasanKontak', 'contact', 'telepon', 'email']) ||
      [pic.whatsapp || kontakPerusahaan.whatsapp || kontakPerusahaan.telepon, pic.email || kontakPerusahaan.email]
        .filter(Boolean)
        .join(' / ') ||
      '-';
    const website = kontakPerusahaan.website || pickField(obj, ['website', 'url', 'portal']);
    const catatanUmum = pickField(obj, ['catatanUmum', 'catatan', 'notes']);

    const rawLat = pickField(obj, ['latitude', 'lat']);
    const rawLng = pickField(obj, ['longitude', 'lng', 'lon']);
    const latRaw = rawLat !== '' ? Number(rawLat.replace(',', '.')) : Number.NaN;
    const lngRaw = rawLng !== '' ? Number(rawLng.replace(',', '.')) : Number.NaN;
    const hasCoords = isValidLatitudeLongitude(latRaw, lngRaw);
    const createdByNama =
      pickField(obj, ['createdByNama', 'dibuatOleh']) || actorName || 'Tim Internal';
    const createdAtIso =
      pickField(obj, ['createdAtIso', 'dibuatPadaIso', 'tanggalDibuatIso']) || nowIso;
    const updatedAtIso =
      pickField(obj, ['updatedAtIso', 'diperbaruiPadaIso', 'terakhirDiperbaruiIso']) ||
      createdAtIso;

    const res = createPrincipalRecord({
      ...(id ? { id } : {}),
      namaPrincipal,
      kategoriUtama,
      tierKemitraan,
      statusKerjasama,
      kotaNegara,
      ...(alamatLengkap ? { alamatLengkap } : {}),
      ...(hasCoords ? { latitude: latRaw, longitude: lngRaw } : {}),
      website,
      namaPic: pic.nama || 'Tim Kemitraan',
      jabatanPic: pic.jabatan || 'Account Manager',
      kontak: kontak.length >= 4 ? kontak : 'Belum diisi',
      kontakPerusahaan,
      pic,
      catatanUmum,
      createdByNama,
      createdAtIso,
    });

    if (res.ok) {
      const rawProduk = Array.isArray(obj.produk)
        ? (obj.produk as PrincipalProductItem[])
        : [];
      const rawRiwayat = Array.isArray(obj.riwayat)
        ? (obj.riwayat as PrincipalHistoryEntry[])
        : [];
      const berkasTerkirim = sanitizeSentDocsArray(obj.berkasTerkirim);

      principals.push(
        normalizePrincipalRecord({
          ...res.record,
          produk: rawProduk.length > 0 ? rawProduk : res.record.produk,
          riwayat: rawRiwayat.length > 0 ? rawRiwayat : res.record.riwayat,
          ...(berkasTerkirim.length > 0 ? { berkasTerkirim } : {}),
          updatedAtIso,
        }),
      );
    }
  }

  if (principals.length === 0) {
    return {
      ok: false,
      message: 'Tidak ada data mitra valid yang ditemukan pada berkas.',
    };
  }

  return { ok: true, principals };
}
