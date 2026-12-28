import { computeTrailDistanceKm, getTodayWibDateIso } from '@/services/sales-logic';
import type { AdminUserDirectoryEntry } from '@/lib/keamanan/audit-and-role-helpers';
import type {
  CrmRecord,
  PricingRequestRecord,
  SalesGpsPointRecord,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';

export interface SalesAreaPreset {
  label: string;
  region: string;
}

export interface SalesAreaCoverageRecord {
  userId: string;
  areas: string[];
  updatedAtIso: string;
  updatedByNama?: string;
}

export interface CustomSalesAreaItem {
  id: string;
  label: string;
  region: string;
  createdAtIso: string;
}

export const INDONESIA_MACRO_REGIONS = [
  'Jabodetabek & Banten',
  'Jawa Barat',
  'Jawa Tengah & DIY',
  'Jawa Timur',
  'Sumatra',
  'Bali & Nusa Tenggara',
  'Kalimantan',
  'Sulawesi',
  'Maluku & Papua',
] as const;

export type IndonesiaMacroRegion = (typeof INDONESIA_MACRO_REGIONS)[number];

export const INDONESIA_AREA_PRESETS: readonly SalesAreaPreset[] = [
  // Jabodetabek & Banten
  { label: 'DKI Jakarta', region: 'Jabodetabek & Banten' },
  { label: 'Jakarta Selatan', region: 'Jabodetabek & Banten' },
  { label: 'Jakarta Pusat', region: 'Jabodetabek & Banten' },
  { label: 'Jakarta Utara', region: 'Jabodetabek & Banten' },
  { label: 'Jakarta Barat', region: 'Jabodetabek & Banten' },
  { label: 'Jakarta Timur', region: 'Jabodetabek & Banten' },
  { label: 'Kota Bekasi', region: 'Jabodetabek & Banten' },
  { label: 'Kab. Bekasi (Cikarang)', region: 'Jabodetabek & Banten' },
  { label: 'Kota Tangerang & Tangsel', region: 'Jabodetabek & Banten' },
  { label: 'Kota Depok', region: 'Jabodetabek & Banten' },
  { label: 'Kota & Kab. Bogor', region: 'Jabodetabek & Banten' },
  { label: 'Cilegon & Serang (Banten)', region: 'Jabodetabek & Banten' },
  // Jawa Barat
  { label: 'Kota Bandung', region: 'Jawa Barat' },
  { label: 'Kab. Karawang', region: 'Jawa Barat' },
  { label: 'Kota Cirebon', region: 'Jawa Barat' },
  { label: 'Kota Tasikmalaya', region: 'Jawa Barat' },
  // Jawa Tengah & DIY
  { label: 'Kota Semarang', region: 'Jawa Tengah & DIY' },
  { label: 'Kota Surakarta (Solo)', region: 'Jawa Tengah & DIY' },
  { label: 'DI Yogyakarta', region: 'Jawa Tengah & DIY' },
  { label: 'Kab. Kendal & Pekalongan', region: 'Jawa Tengah & DIY' },
  // Jawa Timur
  { label: 'Kota Surabaya', region: 'Jawa Timur' },
  { label: 'Kab. Gresik & Sidoarjo', region: 'Jawa Timur' },
  { label: 'Kota Malang', region: 'Jawa Timur' },
  { label: 'Kota Kediri', region: 'Jawa Timur' },
  // Sumatra
  { label: 'Kota Medan (Sumatra Utara)', region: 'Sumatra' },
  { label: 'Kota Pekanbaru (Riau)', region: 'Sumatra' },
  { label: 'Kota Batam (Kep. Riau)', region: 'Sumatra' },
  { label: 'Kota Padang (Sumatra Barat)', region: 'Sumatra' },
  { label: 'Kota Palembang (Sumatra Selatan)', region: 'Sumatra' },
  { label: 'Kota Bandar Lampung', region: 'Sumatra' },
  { label: 'Kota Banda Aceh', region: 'Sumatra' },
  // Bali & Nusa Tenggara
  { label: 'Kota Denpasar & Badung (Bali)', region: 'Bali & Nusa Tenggara' },
  { label: 'Kota Mataram & Lombok (NTB)', region: 'Bali & Nusa Tenggara' },
  { label: 'Kota Kupang (NTT)', region: 'Bali & Nusa Tenggara' },
  // Kalimantan
  { label: 'Kota Balikpapan (Kaltim)', region: 'Kalimantan' },
  { label: 'Kota Samarinda & IKN (Kaltim)', region: 'Kalimantan' },
  { label: 'Kota Pontianak (Kalbar)', region: 'Kalimantan' },
  { label: 'Kota Banjarmasin (Kalsel)', region: 'Kalimantan' },
  // Sulawesi
  { label: 'Kota Makassar (Sulsel)', region: 'Sulawesi' },
  { label: 'Kota Manado & Bitung (Sulut)', region: 'Sulawesi' },
  { label: 'Kota Kendari (Sultra)', region: 'Sulawesi' },
  { label: 'Kota Palu (Sulteng)', region: 'Sulawesi' },
  // Maluku & Papua
  { label: 'Kota Ambon (Maluku)', region: 'Maluku & Papua' },
  { label: 'Kota Jayapura (Papua)', region: 'Maluku & Papua' },
  { label: 'Kab. Mimika (Papua Tengah)', region: 'Maluku & Papua' },
] as const;

export const DEFAULT_SALES_AREA_COVERAGES: Readonly<Record<string, readonly string[]>> = {
  'usr-temp-dev-sales': ['DKI Jakarta', 'Jakarta Selatan', 'Kota Bekasi', 'Kab. Bekasi (Cikarang)'],
  'usr-gmg-sales': ['DKI Jakarta', 'Kota Tangerang & Tangsel', 'Kota Depok'],
  'usr-sales-jabodetabek': ['Jakarta Pusat', 'Jakarta Utara', 'Cilegon & Serang (Banten)', 'Kota & Kab. Bogor'],
  'usr-sales-jabar': ['Kota Bandung', 'Kab. Karawang', 'Kota Cirebon'],
  'usr-sales-jateng': ['Kota Semarang', 'Kota Surakarta (Solo)', 'DI Yogyakarta'],
  'usr-sales-jatim': ['Kota Surabaya', 'Kab. Gresik & Sidoarjo', 'Kota Malang'],
  'usr-sales-sumut': ['Kota Medan (Sumatra Utara)', 'Kota Pekanbaru (Riau)', 'Kota Batam (Kep. Riau)'],
  'usr-sales-sumsel': ['Kota Palembang (Sumatra Selatan)', 'Kota Bandar Lampung', 'Kota Padang (Sumatra Barat)'],
  'usr-sales-kalimantan': ['Kota Balikpapan (Kaltim)', 'Kota Samarinda & IKN (Kaltim)', 'Kota Pontianak (Kalbar)', 'Kota Banjarmasin (Kalsel)'],
  'usr-sales-sulawesi': ['Kota Makassar (Sulsel)', 'Kota Manado & Bitung (Sulut)', 'Kota Kendari (Sultra)'],
  'usr-sales-balinusra': ['Kota Denpasar & Badung (Bali)', 'Kota Mataram & Lombok (NTB)', 'Kota Kupang (NTT)'],
  'usr-sales-papua': ['Kota Jayapura (Papua)', 'Kab. Mimika (Papua Tengah)', 'Kota Ambon (Maluku)'],
};

export interface SalesTeamMemberSummary {
  id: string;
  email: string;
  username?: string;
  nama: string;
  mitraId?: string;
  namaMitra?: string;
  kodeMitra?: string;
  aktif: boolean;
  gasUrl?: string;
  createdAtIso?: string;
  hasDirectoryAccount: boolean;
  source: 'worker_d1' | 'lokal' | 'aktivitas';
  areas: string[];
  areaRegions: string[];
  presensiMasukAtIso: string | null;
  presensiPulangAtIso: string | null;
  presensiCountToday: number;
  latestStatusKerja: SalesPresensiRecord['statusKerja'] | null;
  latestLokasiRingkas: string;
  visitsTotalToday: number;
  visitsDoneToday: number;
  visitsTotalAll: number;
  gpsPointCountToday: number;
  distanceKmToday: number;
  crmCount: number;
  pricingCount: number;
}

export interface SalesTeamAggregateStats {
  totalSales: number;
  aktifSales: number;
  nonaktifSales: number;
  hadirHariIni: number;
  totalKunjunganSelesai: number;
  totalKunjunganHariIni: number;
}

function normalizeEmailKey(email: string | undefined | null): string {
  return (email ?? '').trim().toLowerCase();
}

export function normalizeSalesAreaList(rawAreas: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawAreas) {
    const clean = item.trim().replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function inferAreaRegionFromLabel(
  areaLabel: string,
  customAreas: readonly CustomSalesAreaItem[] = [],
): string {
  const clean = areaLabel.trim().toLowerCase();
  if (!clean) return 'Nasional';

  const customMatch = customAreas.find(
    (c) => c.label.trim().toLowerCase() === clean,
  );
  if (customMatch?.region) return customMatch.region;

  const presetMatch = INDONESIA_AREA_PRESETS.find(
    (p) =>
      p.label.toLowerCase() === clean ||
      clean.includes(p.label.toLowerCase()) ||
      p.label.toLowerCase().includes(clean),
  );
  if (presetMatch) return presetMatch.region;

  for (const region of INDONESIA_MACRO_REGIONS) {
    if (clean.includes(region.toLowerCase())) return region;
  }

  if (/(jakarta|bekasi|cikarang|tangerang|tangsel|depok|bogor|serang|cilegon|banten)/.test(clean)) {
    return 'Jabodetabek & Banten';
  }
  if (/(bandung|karawang|cirebon|tasikmalaya|sukabumi|purwakarta|garut|jabar|jawa barat)/.test(clean)) {
    return 'Jawa Barat';
  }
  if (/(semarang|solo|surakarta|yogyakarta|jogja|magelang|kendal|pekalongan|purwokerto|jateng|diy)/.test(clean)) {
    return 'Jawa Tengah & DIY';
  }
  if (/(surabaya|malang|sidoarjo|gresik|kediri|banyuwangi|pasuruan|jatim|jawa timur)/.test(clean)) {
    return 'Jawa Timur';
  }
  if (/(medan|pekanbaru|batam|riau|padang|palembang|lampung|aceh|jambi|bengkulu|sumatra|sumatera)/.test(clean)) {
    return 'Sumatra';
  }
  if (/(bali|denpasar|badung|mataram|lombok|kupang|ntb|ntt|nusa tenggara)/.test(clean)) {
    return 'Bali & Nusa Tenggara';
  }
  if (/(balikpapan|samarinda|pontianak|banjarmasin|palangkaraya|kalimantan|ikn|bontang)/.test(clean)) {
    return 'Kalimantan';
  }
  if (/(makassar|manado|bitung|kendari|palu|gorontalo|sulawesi)/.test(clean)) {
    return 'Sulawesi';
  }
  if (/(ambon|jayapura|mimika|timika|sorong|merauke|maluku|papua|ternate)/.test(clean)) {
    return 'Maluku & Papua';
  }
  return 'Lainnya';
}

export function inferAreasFromLokasiText(lokasiText: string): string[] {
  const clean = lokasiText.trim().toLowerCase();
  if (!clean) return [];
  const matched: string[] = [];
  for (const preset of INDONESIA_AREA_PRESETS) {
    const keyword = preset.label
      .replace(/\(.*?\)/g, '')
      .replace(/\b(Kota|Kab\.|DI|DKI)\s+/gi, '')
      .trim()
      .toLowerCase();
    if (keyword && clean.includes(keyword)) {
      matched.push(preset.label);
    }
  }
  return normalizeSalesAreaList(matched);
}

export function mergeSalesTeamProfiles(params: {
  directoryUsers: readonly AdminUserDirectoryEntry[];
  presensi: readonly SalesPresensiRecord[];
  visits: readonly SalesVisitRecord[];
  gpsPoints: readonly SalesGpsPointRecord[];
  crmRecords?: readonly CrmRecord[];
  pricingRequests?: readonly PricingRequestRecord[];
  areaCoverages?: readonly SalesAreaCoverageRecord[];
  customAreas?: readonly CustomSalesAreaItem[];
  targetDate?: string;
}): SalesTeamMemberSummary[] {
  const targetDate = params.targetDate || getTodayWibDateIso();
  const byId = new Map<string, SalesTeamMemberSummary>();
  const emailToId = new Map<string, string>();
  const coverageMap = new Map<string, string[]>();

  for (const cov of params.areaCoverages ?? []) {
    coverageMap.set(cov.userId, normalizeSalesAreaList(cov.areas));
  }

  const ensureEntry = (seed: {
    id: string;
    email: string;
    username?: string;
    nama: string;
    mitraId?: string;
    namaMitra?: string;
    kodeMitra?: string;
    aktif?: boolean;
    gasUrl?: string;
    createdAtIso?: string;
    hasDirectoryAccount?: boolean;
    source?: 'worker_d1' | 'lokal' | 'aktivitas';
  }): SalesTeamMemberSummary => {
    const cleanEmail = normalizeEmailKey(seed.email);
    const existingById = byId.get(seed.id);
    if (existingById) return existingById;

    const existingIdByEmail = cleanEmail ? emailToId.get(cleanEmail) : undefined;
    if (existingIdByEmail && byId.has(existingIdByEmail)) {
      return byId.get(existingIdByEmail)!;
    }

    const defaultAreas = DEFAULT_SALES_AREA_COVERAGES[seed.id] ?? [];
    const resolvedAreas = coverageMap.has(seed.id)
      ? coverageMap.get(seed.id)!
      : normalizeSalesAreaList(defaultAreas);

    const created: SalesTeamMemberSummary = {
      id: seed.id,
      email: seed.email,
      username: seed.username,
      nama: seed.nama || seed.email || seed.id,
      mitraId: seed.mitraId,
      namaMitra: seed.namaMitra,
      kodeMitra: seed.kodeMitra,
      aktif: seed.aktif ?? true,
      gasUrl: seed.gasUrl,
      createdAtIso: seed.createdAtIso,
      hasDirectoryAccount: seed.hasDirectoryAccount ?? false,
      source: seed.source ?? 'aktivitas',
      areas: resolvedAreas,
      areaRegions: [],
      presensiMasukAtIso: null,
      presensiPulangAtIso: null,
      presensiCountToday: 0,
      latestStatusKerja: null,
      latestLokasiRingkas: '',
      visitsTotalToday: 0,
      visitsDoneToday: 0,
      visitsTotalAll: 0,
      gpsPointCountToday: 0,
      distanceKmToday: 0,
      crmCount: 0,
      pricingCount: 0,
    };
    byId.set(seed.id, created);
    if (cleanEmail) {
      emailToId.set(cleanEmail, seed.id);
    }
    return created;
  };

  for (const user of params.directoryUsers) {
    if (user.role !== 'sales') continue;
    ensureEntry({
      id: user.id,
      email: user.email,
      username: user.username,
      nama: user.nama,
      mitraId: user.mitraId,
      namaMitra: user.namaMitra,
      kodeMitra: user.kodeMitra,
      aktif: user.aktif,
      gasUrl: user.gasUrl,
      createdAtIso: user.createdAtIso,
      hasDirectoryAccount: true,
      source: user.source,
    });
  }

  const latestPresensiTs = new Map<string, number>();
  for (const p of params.presensi) {
    const member = ensureEntry({
      id: p.userId,
      email: p.userEmail,
      nama: p.userNama,
    });
    if (p.tanggal !== targetDate) continue;
    member.presensiCountToday += 1;
    if (p.tipe === 'masuk') {
      if (!member.presensiMasukAtIso || p.timestampIso < member.presensiMasukAtIso) {
        member.presensiMasukAtIso = p.timestampIso;
      }
    } else if (p.tipe === 'pulang') {
      if (!member.presensiPulangAtIso || p.timestampIso > member.presensiPulangAtIso) {
        member.presensiPulangAtIso = p.timestampIso;
      }
    }
    const ts = Date.parse(p.timestampIso);
    const prevTs = latestPresensiTs.get(member.id) ?? -Infinity;
    if (Number.isFinite(ts) && ts >= prevTs) {
      latestPresensiTs.set(member.id, ts);
      member.latestStatusKerja = p.statusKerja;
      member.latestLokasiRingkas = p.alamatRingkas || '';
    }
  }

  for (const v of params.visits) {
    const member = ensureEntry({
      id: v.userId,
      email: '',
      nama: v.userNama,
    });
    member.visitsTotalAll += 1;
    if (v.jadwalTanggal !== targetDate) continue;
    member.visitsTotalToday += 1;
    if (v.status === 'selesai') {
      member.visitsDoneToday += 1;
    }
  }

  const gpsByUserToday = new Map<string, SalesGpsPointRecord[]>();
  for (const g of params.gpsPoints) {
    const member = ensureEntry({
      id: g.userId,
      email: '',
      nama: g.userNama,
    });
    if (g.tanggal !== targetDate) continue;
    const list = gpsByUserToday.get(member.id) ?? [];
    list.push(g);
    gpsByUserToday.set(member.id, list);
  }

  for (const [memberId, pts] of gpsByUserToday.entries()) {
    const member = byId.get(memberId);
    if (!member) continue;
    member.gpsPointCountToday = pts.length;
    member.distanceKmToday = computeTrailDistanceKm(pts);
  }

  for (const crm of params.crmRecords ?? []) {
    const owner = byId.get(crm.createdByUserId);
    if (owner) owner.crmCount += 1;
  }

  for (const req of params.pricingRequests ?? []) {
    const owner = byId.get(req.submittedByUserId);
    if (owner) owner.pricingCount += 1;
  }

  const customAreas = params.customAreas ?? [];
  for (const member of byId.values()) {
    if (member.areas.length === 0 && member.latestLokasiRingkas) {
      member.areas = inferAreasFromLokasiText(member.latestLokasiRingkas);
    }
    const regionSet = new Set<string>();
    for (const area of member.areas) {
      regionSet.add(inferAreaRegionFromLabel(area, customAreas));
    }
    member.areaRegions = Array.from(regionSet);
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.aktif !== b.aktif) return a.aktif ? -1 : 1;
    if (Boolean(a.presensiMasukAtIso) !== Boolean(b.presensiMasukAtIso)) {
      return a.presensiMasukAtIso ? -1 : 1;
    }
    return a.nama.localeCompare(b.nama, 'id');
  });
}

export function buildSalesAreaFilterOptions(
  profiles: readonly SalesTeamMemberSummary[],
  customAreas: readonly CustomSalesAreaItem[] = [],
): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [
    { value: 'semua', label: 'Semua Wilayah & Area' },
  ];

  const activeRegions = new Set<string>();
  const specificAreas = new Set<string>();

  for (const m of profiles) {
    for (const r of m.areaRegions) activeRegions.add(r);
    for (const a of m.areas) specificAreas.add(a);
  }
  for (const c of customAreas) {
    if (c.region) activeRegions.add(c.region);
    if (c.label) specificAreas.add(c.label);
  }

  for (const region of INDONESIA_MACRO_REGIONS) {
    if (activeRegions.has(region)) {
      options.push({
        value: `region:${region}`,
        label: `Wilayah: ${region}`,
      });
    }
  }

  const sortedAreas = Array.from(specificAreas).sort((a, b) =>
    a.localeCompare(b, 'id'),
  );
  for (const area of sortedAreas) {
    options.push({
      value: `area:${area}`,
      label: area,
    });
  }

  return options;
}

export function filterSalesTeamProfiles(
  profiles: readonly SalesTeamMemberSummary[],
  filters: {
    q?: string;
    statusAktif?: 'semua' | 'aktif' | 'nonaktif';
    kehadiran?: 'semua' | 'hadir' | 'belum';
    area?: string;
  },
): SalesTeamMemberSummary[] {
  const q = (filters.q ?? '').trim().toLowerCase();
  const statusAktif = filters.statusAktif ?? 'semua';
  const kehadiran = filters.kehadiran ?? 'semua';
  const areaFilter = (filters.area ?? 'semua').trim();

  return profiles.filter((member) => {
    if (statusAktif === 'aktif' && !member.aktif) return false;
    if (statusAktif === 'nonaktif' && member.aktif) return false;
    const hasAttendance =
      Boolean(member.presensiMasukAtIso) || member.presensiCountToday > 0;
    if (kehadiran === 'hadir' && !hasAttendance) return false;
    if (kehadiran === 'belum' && hasAttendance) return false;

    if (areaFilter && areaFilter !== 'semua') {
      if (areaFilter.startsWith('region:')) {
        const targetRegion = areaFilter.slice('region:'.length).trim().toLowerCase();
        const hasRegion = member.areaRegions.some(
          (r) => r.toLowerCase() === targetRegion,
        );
        if (!hasRegion) return false;
      } else {
        const targetArea = (
          areaFilter.startsWith('area:')
            ? areaFilter.slice('area:'.length)
            : areaFilter
        )
          .trim()
          .toLowerCase();
        const matchesArea =
          member.areas.some((a) => a.toLowerCase() === targetArea) ||
          member.areaRegions.some((r) => r.toLowerCase() === targetArea) ||
          member.areas.some((a) => a.toLowerCase().includes(targetArea));
        if (!matchesArea) return false;
      }
    }

    if (!q) return true;
    const haystack = [
      member.nama,
      member.email,
      member.username ?? '',
      member.namaMitra ?? '',
      member.kodeMitra ?? '',
      member.latestLokasiRingkas,
      member.areas.join(' '),
      member.areaRegions.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function computeSalesTeamSummaryStats(
  profiles: readonly SalesTeamMemberSummary[],
): SalesTeamAggregateStats {
  let aktifSales = 0;
  let hadirHariIni = 0;
  let totalKunjunganSelesai = 0;
  let totalKunjunganHariIni = 0;

  for (const member of profiles) {
    if (member.aktif) aktifSales += 1;
    if (member.presensiMasukAtIso || member.presensiCountToday > 0) {
      hadirHariIni += 1;
    }
    totalKunjunganSelesai += member.visitsDoneToday;
    totalKunjunganHariIni += member.visitsTotalToday;
  }

  return {
    totalSales: profiles.length,
    aktifSales,
    nonaktifSales: profiles.length - aktifSales,
    hadirHariIni,
    totalKunjunganSelesai,
    totalKunjunganHariIni,
  };
}

export function formatSalesIdentityMeta(member: {
  username?: string;
  email?: string;
  kodeMitra?: string;
  namaMitra?: string;
}): string {
  const parts: string[] = [];
  if (member.username?.trim()) {
    parts.push(`@${member.username.trim()}`);
  }
  if (member.email?.trim()) {
    parts.push(member.email.trim());
  }
  const mitraLabel = member.kodeMitra?.trim() || member.namaMitra?.trim();
  if (mitraLabel) {
    parts.push(mitraLabel);
  }
  return parts.join(' · ') || 'Akun Lapangan';
}
