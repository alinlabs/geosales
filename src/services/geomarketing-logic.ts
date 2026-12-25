import { normalizeIndonesiaPhoneForStorage } from '@/lib/utilitas/number-input';
import type {
  AlamatHirarki,
  BlueprintDivisiId,
  CrmKategoriRecord,
  CrmRecord,
  GeoMarketingPin,
  KlienKategori,
  KlienPicInfo,
  KontakSaluran,
} from '@/types/blueprint';
import {
  isKlienPinKategori,
  normalizeKlienKategori,
} from '@/pages/admin/database/lib/klien-kategori';
import { buildAlamatSearchText } from '@/pages/admin/database/lib/address-helpers';

export interface CityCoordinatePreset {
  label: string;
  aliases: readonly string[];
  latitude: number;
  longitude: number;
}

export const INDONESIA_CITY_PRESETS: readonly CityCoordinatePreset[] = [
  {
    label: 'Jakarta Selatan',
    aliases: ['jakarta selatan', 'jaksel', 'kemang', 'kebayoran', 'tb simatupang'],
    latitude: -6.261493,
    longitude: 106.8106,
  },
  {
    label: 'Jakarta Pusat',
    aliases: ['jakarta pusat', 'jakpus', 'sudirman', 'thamrin', 'jakarta'],
    latitude: -6.186486,
    longitude: 106.834091,
  },
  {
    label: 'Jakarta Utara',
    aliases: ['jakarta utara', 'jakut', 'kelapa gading', 'sunter', 'tanjung priok'],
    latitude: -6.138414,
    longitude: 106.863956,
  },
  {
    label: 'Jakarta Barat',
    aliases: ['jakarta barat', 'jakbar', 'puri indah', 'slipi'],
    latitude: -6.167431,
    longitude: 106.763724,
  },
  {
    label: 'Jakarta Timur',
    aliases: ['jakarta timur', 'jaktim', 'pulogadung', 'cakung'],
    latitude: -6.225014,
    longitude: 106.900447,
  },
  {
    label: 'Bekasi',
    aliases: ['bekasi', 'kota bekasi'],
    latitude: -6.23827,
    longitude: 106.975573,
  },
  {
    label: 'Kab. Bekasi',
    aliases: ['cikarang', 'jababeka', 'lippo cikarang', 'mm2100'],
    latitude: -6.29812,
    longitude: 107.14563,
  },
  {
    label: 'Kab. Tangerang',
    aliases: ['tangerang', 'tangerang selatan', 'bsd', 'serpong', 'alam sutera', 'karawaci'],
    latitude: -6.28862,
    longitude: 106.66739,
  },
  {
    label: 'Depok',
    aliases: ['depok'],
    latitude: -6.402484,
    longitude: 106.794243,
  },
  {
    label: 'Bogor',
    aliases: ['bogor', 'sentul'],
    latitude: -6.597147,
    longitude: 106.806039,
  },
  {
    label: 'Karawang',
    aliases: ['karawang', 'kiic', 'suryacipta'],
    latitude: -6.32273,
    longitude: 107.337579,
  },
  {
    label: 'Bandung',
    aliases: ['bandung', 'jawa barat', 'cimahi'],
    latitude: -6.917464,
    longitude: 107.619123,
  },
  {
    label: 'Semarang',
    aliases: ['semarang', 'jawa tengah'],
    latitude: -6.966667,
    longitude: 110.416664,
  },
  {
    label: 'Yogyakarta',
    aliases: ['yogyakarta', 'jogja', 'sleman'],
    latitude: -7.79558,
    longitude: 110.36949,
  },
  {
    label: 'Surabaya',
    aliases: ['surabaya', 'sidoarjo', 'gresik', 'jawa timur'],
    latitude: -7.257472,
    longitude: 112.75209,
  },
  {
    label: 'Medan',
    aliases: ['medan', 'sumatera utara'],
    latitude: 3.595196,
    longitude: 98.672226,
  },
  {
    label: 'Palembang',
    aliases: ['palembang', 'sumatera selatan'],
    latitude: -2.976074,
    longitude: 104.775429,
  },
  {
    label: 'Balikpapan',
    aliases: ['balikpapan', 'kalimantan timur', 'samarinda'],
    latitude: -1.237927,
    longitude: 116.852853,
  },
  {
    label: 'Makassar',
    aliases: ['makassar', 'sulawesi selatan'],
    latitude: -5.147665,
    longitude: 119.432732,
  },
  {
    label: 'Denpasar / Bali',
    aliases: ['denpasar', 'bali', 'badung'],
    latitude: -8.670458,
    longitude: 115.212629,
  },
] as const;

export function isValidLatitudeLongitude(
  latitude: unknown,
  longitude: unknown,
): boolean {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    return false;
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  return latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

export function parseCoordinatePair(
  latInput: string | number | null | undefined,
  lngInput: string | number | null | undefined,
):
  | { ok: true; latitude: number; longitude: number }
  | { ok: false; message: string } {
  const latStr = String(latInput ?? '').trim().replace(',', '.');
  const lngStr = String(lngInput ?? '').trim().replace(',', '.');

  if (!latStr || !lngStr) {
    return {
      ok: false,
      message: 'Koordinat Latitude dan Longitude wajib diisi.',
    };
  }

  const lat = Number(latStr);
  const lng = Number(lngStr);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return {
      ok: false,
      message: 'Nilai Latitude harus berupa angka antara -90 sampai 90 (contoh: -6.261493).',
    };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return {
      ok: false,
      message: 'Nilai Longitude harus berupa angka antara -180 sampai 180 (contoh: 106.810600).',
    };
  }

  return {
    ok: true,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
  };
}

export function resolveCityDefaultCoords(
  kotaProvinsi: string,
): { latitude: number; longitude: number; matchedCity: string } | null {
  const clean = kotaProvinsi.trim().toLowerCase();
  if (!clean) return null;

  for (const preset of INDONESIA_CITY_PRESETS) {
    if (preset.aliases.some((alias) => clean.includes(alias))) {
      return {
        latitude: preset.latitude,
        longitude: preset.longitude,
        matchedCity: preset.label,
      };
    }
  }
  return null;
}

export function formatCoordinateString(latitude: number, longitude: number): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

function generatePinId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `geo_${crypto.randomUUID()}`;
  }
  return `geo_${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function cleanKontakSaluran(
  input?: KontakSaluran,
): KontakSaluran | undefined {
  if (!input) return undefined;
  const cleaned: KontakSaluran = {
    website: (input.website ?? '').trim(),
    telepon: normalizeIndonesiaPhoneForStorage(input.telepon ?? ''),
    whatsapp: normalizeIndonesiaPhoneForStorage(input.whatsapp ?? ''),
    email: (input.email ?? '').trim(),
  };
  if (
    !cleaned.website &&
    !cleaned.telepon &&
    !cleaned.whatsapp &&
    !cleaned.email
  ) {
    return undefined;
  }
  return cleaned;
}

export function cleanKlienPicInfo(
  input?: KlienPicInfo,
): KlienPicInfo | undefined {
  if (!input) return undefined;
  const cleaned: KlienPicInfo = {
    nama: (input.nama ?? '').trim(),
    jabatan: (input.jabatan ?? '').trim(),
    whatsapp: normalizeIndonesiaPhoneForStorage(input.whatsapp ?? ''),
    email: (input.email ?? '').trim(),
  };
  if (
    !cleaned.nama &&
    !cleaned.jabatan &&
    !cleaned.whatsapp &&
    !cleaned.email
  ) {
    return undefined;
  }
  return cleaned;
}

export function resolveKlienPicInfo(
  pic?: KlienPicInfo,
  fallbackKontakPic = '',
): Required<KlienPicInfo> {
  const nama = (pic?.nama ?? '').trim();
  const jabatan = (pic?.jabatan ?? '').trim();
  const whatsapp = normalizeIndonesiaPhoneForStorage(pic?.whatsapp ?? '');
  const email = (pic?.email ?? '').trim();

  if (nama || jabatan || whatsapp || email) {
    return { nama, jabatan, whatsapp, email };
  }

  const raw = fallbackKontakPic.trim();
  if (!raw) {
    return { nama: '', jabatan: '', whatsapp: '', email: '' };
  }

  const match = raw.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (match && match[1] && match[2]) {
    return {
      nama: match[1].trim(),
      jabatan: match[2].trim(),
      whatsapp: '',
      email: '',
    };
  }

  return { nama: raw, jabatan: '', whatsapp: '', email: '' };
}

export function formatPicSummary(
  pic?: KlienPicInfo,
  fallbackKontakPic = '',
): string {
  const nama = (pic?.nama ?? '').trim();
  const jabatan = (pic?.jabatan ?? '').trim();
  if (nama && jabatan) return `${nama} (${jabatan})`;
  if (nama) return nama;
  return fallbackKontakPic.trim();
}

export function createGeoMarketingPin(input: {
  id?: string;
  namaLokasi: string;
  kategori: CrmKategoriRecord;
  industri: string;
  kotaProvinsi: string;
  alamatSingkat?: string;
  alamatLengkap?: AlamatHirarki;
  kontakPic?: string;
  kontakPerusahaan?: KontakSaluran;
  pic?: KlienPicInfo;
  divisiMinat?: BlueprintDivisiId;
  statusPipeline?: CrmRecord['statusPipeline'];
  estimasiNilaiJutaRp?: number;
  latitude: string | number;
  longitude: string | number;
  catatanLapangan?: string;
  createdByNama: string;
  nowIso?: string;
}): { ok: true; pin: GeoMarketingPin } | { ok: false; message: string } {
  const namaLokasi = input.namaLokasi.trim();
  const industri = input.industri.trim();
  const kotaProvinsi = input.kotaProvinsi.trim();

  if (namaLokasi.length < 2) {
    return {
      ok: false,
      message: 'Nama perusahaan atau titik lokasi wajib diisi minimal 2 karakter.',
    };
  }
  if (kotaProvinsi.length < 2) {
    return {
      ok: false,
      message: 'Kota wajib diisi minimal 2 karakter.',
    };
  }

  const coords = parseCoordinatePair(input.latitude, input.longitude);
  if (!coords.ok) return coords;

  const safeNilai =
    typeof input.estimasiNilaiJutaRp === 'number' &&
    Number.isFinite(input.estimasiNilaiJutaRp)
      ? Math.max(0, Math.round(input.estimasiNilaiJutaRp))
      : 0;

  const nowIso = input.nowIso ?? new Date().toISOString();
  const cleanKontak = cleanKontakSaluran(input.kontakPerusahaan);
  const cleanPic = cleanKlienPicInfo(input.pic);
  const kontakPicSummary = formatPicSummary(cleanPic, input.kontakPic);

  return {
    ok: true,
    pin: {
      id: input.id?.trim() || generatePinId(),
      namaLokasi,
      kategori: input.kategori,
      industri: industri || 'Umum / B2B',
      kotaProvinsi,
      alamatSingkat: (input.alamatSingkat ?? '').trim(),
      ...(input.alamatLengkap ? { alamatLengkap: input.alamatLengkap } : {}),
      kontakPic: kontakPicSummary,
      ...(cleanKontak ? { kontakPerusahaan: cleanKontak } : {}),
      ...(cleanPic ? { pic: cleanPic } : {}),
      divisiMinat: input.divisiMinat ?? 'gmg_technology',
      statusPipeline: input.statusPipeline ?? 'prospek_baru',
      estimasiNilaiJutaRp: safeNilai,
      latitude: coords.latitude,
      longitude: coords.longitude,
      catatanLapangan: (input.catatanLapangan ?? '').trim(),
      createdByNama: input.createdByNama.trim() || 'Tim Marketing',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
  };
}

export interface UnifiedMapPin extends GeoMarketingPin {
  source: 'geomarketing' | 'crm';
  derivedCoords?: boolean;
}

export function mergeGeoMarketingPins(params: {
  savedPins: readonly GeoMarketingPin[];
  crmRecords: readonly CrmRecord[];
}): UnifiedMapPin[] {
  const result: UnifiedMapPin[] = params.savedPins.map((pin) => ({
    ...pin,
    kategori: isKlienPinKategori(pin.kategori)
      ? normalizeKlienKategori(pin.kategori)
      : 'mitra_strategis',
    source: 'geomarketing',
    derivedCoords: false,
  }));

  const existingNames = new Set(
    result.map((p) => p.namaLokasi.trim().toLowerCase()),
  );

  let fallbackIndex = 0;
  for (const crm of params.crmRecords) {
    if (existingNames.has(crm.namaEntitas.trim().toLowerCase())) {
      continue;
    }

    let lat = crm.latitude;
    let lng = crm.longitude;
    let derivedCoords = false;

    if (!isValidLatitudeLongitude(lat, lng)) {
      const preset = resolveCityDefaultCoords(crm.kotaProvinsi);
      if (!preset) continue;
      // Offset slightly so multiple CRM records in the same city do not stack on the exact same pixel
      const offsetAngle = (fallbackIndex % 8) * (Math.PI / 4);
      const offsetRadius = 0.008 * (1 + Math.floor(fallbackIndex / 8));
      lat = Number((preset.latitude + Math.sin(offsetAngle) * offsetRadius).toFixed(6));
      lng = Number((preset.longitude + Math.cos(offsetAngle) * offsetRadius).toFixed(6));
      derivedCoords = true;
      fallbackIndex += 1;
    }

    result.push({
      id: `crm-pin-${crm.id}`,
      namaLokasi: crm.namaEntitas,
      kategori: isKlienPinKategori(crm.kategori)
        ? normalizeKlienKategori(crm.kategori)
        : 'mitra_strategis',
      industri: crm.industri,
      kotaProvinsi: crm.kotaProvinsi,
      alamatSingkat: `${crm.kotaProvinsi} (dari Database CRM)`,
      kontakPic: crm.kontakPic,
      divisiMinat: crm.divisiMinat,
      statusPipeline: crm.statusPipeline,
      estimasiNilaiJutaRp: crm.estimasiNilaiJutaRp,
      latitude: lat!,
      longitude: lng!,
      catatanLapangan: crm.apnNote || crm.historyKerjasama || crm.dukunganMitra || '',
      createdByNama: crm.createdByNama,
      createdAtIso: crm.createdAtIso,
      updatedAtIso: crm.updatedAtIso,
      source: 'crm',
      derivedCoords,
    });
  }

  return result.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
}

export function filterGeoMarketingPins<T extends GeoMarketingPin>(
  pins: readonly T[],
  filter: {
    kategori?: CrmKategoriRecord | KlienKategori | 'semua';
    divisi?: BlueprintDivisiId | 'semua';
    q?: string;
  },
): T[] {
  const q = filter.q?.trim().toLowerCase() ?? '';
  const kategori = filter.kategori ?? 'semua';
  const divisi = filter.divisi ?? 'semua';

  return pins.filter((pin) => {
    if (kategori !== 'semua') {
      if (kategori === 'mitra_strategis') {
        if (pin.kategori !== 'mitra_strategis') return false;
      } else {
        if (
          !isKlienPinKategori(pin.kategori) ||
          normalizeKlienKategori(pin.kategori) !== normalizeKlienKategori(kategori)
        ) {
          return false;
        }
      }
    }
    if (divisi !== 'semua' && pin.divisiMinat !== divisi) return false;
    if (q) {
      const hay = [
        pin.namaLokasi,
        pin.industri,
        pin.kotaProvinsi,
        pin.alamatSingkat,
        buildAlamatSearchText(pin.alamatLengkap),
        pin.kontakPic,
        pin.kontakPerusahaan?.website,
        pin.kontakPerusahaan?.telepon,
        pin.kontakPerusahaan?.whatsapp,
        pin.kontakPerusahaan?.email,
        pin.pic?.nama,
        pin.pic?.jabatan,
        pin.pic?.whatsapp,
        pin.pic?.email,
        pin.catatanLapangan,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export interface GeoMarketingMapStats {
  totalTitik: number;
  lead: number;
  prospek: number;
  qualified: number;
  klien: number;
  dormant: number;
  calonPelanggan: number;
  pelangganAktif: number;
  mitraStrategis: number;
  totalPipelineJutaRp: number;
  kotaTerjangkau: number;
}

export function computeGeoMarketingMapStats(
  pins: readonly GeoMarketingPin[],
): GeoMarketingMapStats {
  const cities = new Set<string>();
  let lead = 0;
  let prospek = 0;
  let qualified = 0;
  let klien = 0;
  let dormant = 0;
  let mitraStrategis = 0;
  let totalPipelineJutaRp = 0;

  for (const pin of pins) {
    if (pin.kotaProvinsi.trim()) {
      cities.add(pin.kotaProvinsi.trim().toLowerCase());
    }
    if (pin.kategori === 'mitra_strategis') {
      mitraStrategis += 1;
    } else {
      const norm = normalizeKlienKategori(pin.kategori);
      if (norm === 'lead') lead += 1;
      else if (norm === 'prospek') prospek += 1;
      else if (norm === 'qualified') qualified += 1;
      else if (norm === 'klien') klien += 1;
      else if (norm === 'dormant') dormant += 1;
    }
    totalPipelineJutaRp += Math.max(0, pin.estimasiNilaiJutaRp || 0);
  }

  return {
    totalTitik: pins.length,
    lead,
    prospek,
    qualified,
    klien,
    dormant,
    calonPelanggan: lead + prospek + qualified,
    pelangganAktif: klien,
    mitraStrategis,
    totalPipelineJutaRp,
    kotaTerjangkau: cities.size,
  };
}
