import type {
  SalesPresensiRecord,
  SalesPresensiTipe,
  SalesStatusKerja,
  SalesVisitRecord,
  SalesVisitStatus,
} from '@/types/blueprint';

export const PRESENSI_TIPE_LABELS: Record<SalesPresensiTipe, string> = {
  masuk: 'Presensi Masuk',
  pulang: 'Presensi Pulang',
};

export const STATUS_KERJA_LABELS: Record<SalesStatusKerja, string> = {
  kunjungan: 'Kunjungan Lapangan',
  wfo: 'Di Kantor (WFO)',
  wfh: 'Kerja Jarak Jauh (WFH)',
  izin: 'Izin / Dinas Luar',
};

export const VISIT_STATUS_LABELS: Record<SalesVisitStatus, string> = {
  direncanakan: 'Direncanakan',
  check_in: 'Sedang Kunjungan',
  selesai: 'Selesai',
  batal: 'Dibatalkan',
};

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceId(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return '-';
  if (distanceKm < 1) {
    return `${Math.max(1, Math.round(distanceKm * 1000))} m`;
  }
  return `${distanceKm.toFixed(distanceKm < 10 ? 1 : 0).replace('.', ',')} km`;
}

export function isValidLatitudeLongitude(lat: unknown, lon: unknown): boolean {
  const nLat = Number(lat);
  const nLon = Number(lon);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return false;
  return nLat >= -90 && nLat <= 90 && nLon >= -180 && nLon <= 180;
}

export function sanitizeExternalOrRelativeUrl(raw: string | undefined | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? '' : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export interface ValidatePresensiInput {
  tipe: SalesPresensiTipe;
  statusKerja: SalesStatusKerja;
  latitude: number | null;
  longitude: number | null;
  fotoUrl: string;
  catatan?: string;
}

export function validatePresensiInput(
  input: ValidatePresensiInput,
): { ok: true } | { ok: false; message: string } {
  if (input.tipe !== 'masuk' && input.tipe !== 'pulang') {
    return { ok: false, message: 'Jenis presensi harus Masuk atau Pulang.' };
  }
  if (!['kunjungan', 'wfo', 'wfh', 'izin'].includes(input.statusKerja)) {
    return { ok: false, message: 'Status kerja tidak valid.' };
  }
  if (
    input.latitude === null ||
    input.longitude === null ||
    !isValidLatitudeLongitude(input.latitude, input.longitude)
  ) {
    return {
      ok: false,
      message: 'Titik koordinat GPS wajib valid (ambil lokasi perangkat atau masukkan koordinat).',
    };
  }
  if (!sanitizeExternalOrRelativeUrl(input.fotoUrl)) {
    return {
      ok: false,
      message: 'Foto presensi wajib diunggah terlebih dahulu sebelum menyimpan presensi.',
    };
  }
  if ((input.catatan ?? '').length > 500) {
    return { ok: false, message: 'Catatan presensi maksimal 500 karakter.' };
  }
  return { ok: true };
}

export function getTodayWibDateIso(now = new Date()): string {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibDate = new Date(now.getTime() + wibOffsetMs);
  return wibDate.toISOString().slice(0, 10);
}

export interface TodayPresensiSummary {
  sudahMasuk: boolean;
  sudahPulang: boolean;
  masukRecord: SalesPresensiRecord | null;
  pulangRecord: SalesPresensiRecord | null;
  durasiMenit: number | null;
}

export function computeTodayPresensiStatus(
  records: readonly SalesPresensiRecord[],
  userId: string,
  tanggalIso: string,
): TodayPresensiSummary {
  const dayRecords = records
    .filter((r) => r.userId === userId && r.tanggal === tanggalIso)
    .sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));

  const masukRecord = dayRecords.find((r) => r.tipe === 'masuk') ?? null;
  const pulangRecord =
    [...dayRecords].reverse().find((r) => r.tipe === 'pulang') ?? null;

  let durasiMenit: number | null = null;
  if (masukRecord && pulangRecord) {
    const startMs = Date.parse(masukRecord.timestampIso);
    const endMs = Date.parse(pulangRecord.timestampIso);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
      durasiMenit = Math.round((endMs - startMs) / 60000);
    }
  }

  return {
    sudahMasuk: Boolean(masukRecord),
    sudahPulang: Boolean(pulangRecord),
    masukRecord,
    pulangRecord,
    durasiMenit,
  };
}

export function formatDurasiKerja(menit: number | null): string {
  if (menit === null || !Number.isFinite(menit) || menit < 0) return '-';
  const jam = Math.floor(menit / 60);
  const sisaMenit = menit % 60;
  if (jam === 0) return `${sisaMenit} mnt`;
  return `${jam} jam ${sisaMenit} mnt`;
}

/**
 * Nearest-neighbor route optimizer for sales visits that have valid coordinates.
 * Visits without coordinates are preserved at the end in their original order.
 */
export function orderVisitsNearestNeighbor(
  visits: readonly SalesVisitRecord[],
  startLat: number,
  startLon: number,
): SalesVisitRecord[] {
  const withCoords = visits.filter((v) =>
    isValidLatitudeLongitude(v.latitude, v.longitude),
  );
  const withoutCoords = visits.filter(
    (v) => !isValidLatitudeLongitude(v.latitude, v.longitude),
  );

  const remaining = [...withCoords];
  const ordered: SalesVisitRecord[] = [];
  let curLat = startLat;
  let curLon = startLon;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const candidate = remaining[i]!;
      const d = haversineDistanceKm(
        curLat,
        curLon,
        candidate.latitude!,
        candidate.longitude!,
      );
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0]!;
    ordered.push(next);
    curLat = next.latitude!;
    curLon = next.longitude!;
  }

  return [...ordered, ...withoutCoords].map((visit, index) => ({
    ...visit,
    urutan: index + 1,
  }));
}

export function computeRouteTotalDistanceKm(
  visits: readonly SalesVisitRecord[],
): number {
  const valid = visits.filter((v) =>
    isValidLatitudeLongitude(v.latitude, v.longitude),
  );
  let total = 0;
  for (let i = 1; i < valid.length; i += 1) {
    total += haversineDistanceKm(
      valid[i - 1]!.latitude!,
      valid[i - 1]!.longitude!,
      valid[i]!.latitude!,
      valid[i]!.longitude!,
    );
  }
  return total;
}

export function buildGoogleMapsPointUrl(lat: number, lon: number): string {
  const safeLat = Number(lat).toFixed(6);
  const safeLon = Number(lon).toFixed(6);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${safeLat},${safeLon}`)}`;
}

export function buildGoogleMapsDirectionsUrl(
  destLat: number,
  destLon: number,
  originLat?: number | null,
  originLon?: number | null,
): string {
  const dest = `${Number(destLat).toFixed(6)},${Number(destLon).toFixed(6)}`;
  const params = new URLSearchParams({ api: '1', destination: dest });
  if (
    originLat !== null &&
    originLat !== undefined &&
    originLon !== null &&
    originLon !== undefined &&
    isValidLatitudeLongitude(originLat, originLon)
  ) {
    params.set(
      'origin',
      `${Number(originLat).toFixed(6)},${Number(originLon).toFixed(6)}`,
    );
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export interface SalesMonitoringStats {
  totalPresensiHariIni: number;
  salesHadirHariIni: number;
  totalKunjunganHariIni: number;
  kunjunganSelesaiHariIni: number;
  kunjunganAktifHariIni: number;
}

export function computeSalesMonitoringStats(
  presensi: readonly SalesPresensiRecord[],
  visits: readonly SalesVisitRecord[],
  tanggalIso: string,
): SalesMonitoringStats {
  const presensiHariIni = presensi.filter((p) => p.tanggal === tanggalIso);
  const salesIdsHadir = new Set(
    presensiHariIni.filter((p) => p.tipe === 'masuk').map((p) => p.userId),
  );
  const visitsHariIni = visits.filter((v) => v.jadwalTanggal === tanggalIso);
  return {
    totalPresensiHariIni: presensiHariIni.length,
    salesHadirHariIni: salesIdsHadir.size,
    totalKunjunganHariIni: visitsHariIni.length,
    kunjunganSelesaiHariIni: visitsHariIni.filter((v) => v.status === 'selesai')
      .length,
    kunjunganAktifHariIni: visitsHariIni.filter((v) => v.status === 'check_in')
      .length,
  };
}

export type RouteStopMatchStatus =
  | 'sesuai_rencana'
  | 'customer_baru'
  | 'klien_terdaftar'
  | 'tidak_terjadwal'
  | 'mangkir';

export interface RouteStopRecord {
  id: string;
  urutan: number;
  latitude: number;
  longitude: number;
  startIso: string;
  endIso: string;
  durasiMenit: number;
  pointCount: number;
  matchStatus: RouteStopMatchStatus;
  matchedLabel: string;
  jarakDariTargetMeter: number | null;
}

export const GPS_ROUTE_POLL_INTERVAL_MS = 3 * 60 * 1000;

export function shouldRecordGpsBreadcrumb(
  lastPoint: { timestampIso: string; latitude: number; longitude: number } | null,
  nextPoint: { timestampIso: string; latitude: number; longitude: number },
  minIntervalMs = GPS_ROUTE_POLL_INTERVAL_MS,
  minDistanceMeters = 35,
): boolean {
  if (!lastPoint) return true;
  const elapsed = Date.parse(nextPoint.timestampIso) - Date.parse(lastPoint.timestampIso);
  if (Number.isFinite(elapsed) && elapsed >= minIntervalMs) return true;
  const distKm = haversineDistanceKm(
    lastPoint.latitude,
    lastPoint.longitude,
    nextPoint.latitude,
    nextPoint.longitude,
  );
  return distKm * 1000 >= minDistanceMeters;
}

export function computeTrailDistanceKm(
  points: ReadonlyArray<{ latitude: number; longitude: number; timestampIso: string }>,
): number {
  const sorted = [...points]
    .filter((p) => isValidLatitudeLongitude(p.latitude, p.longitude))
    .sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));
  let total = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    total += haversineDistanceKm(
      sorted[i - 1]!.latitude,
      sorted[i - 1]!.longitude,
      sorted[i]!.latitude,
      sorted[i]!.longitude,
    );
  }
  return total;
}

export interface StopCandidateLocation {
  id: string;
  nama: string;
  latitude: number;
  longitude: number;
  kind: 'rencana' | 'klien';
}

export function detectRouteStops(
  points: ReadonlyArray<{
    id: string;
    timestampIso: string;
    latitude: number;
    longitude: number;
  }>,
  plannedVisits: ReadonlyArray<
    Pick<SalesVisitRecord, 'id' | 'klienNama' | 'latitude' | 'longitude'>
  >,
  clientPins: ReadonlyArray<{
    id: string;
    namaLokasi: string;
    latitude: number;
    longitude: number;
  }>,
  options?: {
    radiusMeters?: number;
    minDwellMinutes?: number;
  },
): RouteStopRecord[] {
  const radiusMeters = Math.max(30, options?.radiusMeters ?? 150);
  const minDwellMinutes = Math.max(0, options?.minDwellMinutes ?? 3);

  const valid = [...points]
    .filter((p) => isValidLatitudeLongitude(p.latitude, p.longitude))
    .sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));

  if (valid.length === 0) return [];

  const clusters: Array<typeof valid> = [];
  let current: typeof valid = [valid[0]!];

  const getCentroid = (group: typeof valid) => {
    const sumLat = group.reduce((s, p) => s + p.latitude, 0);
    const sumLon = group.reduce((s, p) => s + p.longitude, 0);
    return { lat: sumLat / group.length, lon: sumLon / group.length };
  };

  for (let i = 1; i < valid.length; i += 1) {
    const pt = valid[i]!;
    const center = getCentroid(current);
    const distMeters =
      haversineDistanceKm(center.lat, center.lon, pt.latitude, pt.longitude) * 1000;
    if (distMeters <= radiusMeters) {
      current.push(pt);
    } else {
      clusters.push(current);
      current = [pt];
    }
  }
  clusters.push(current);

  const matchThresholdMeters = radiusMeters + 100;
  const stops: RouteStopRecord[] = [];

  for (const cluster of clusters) {
    const startIso = cluster[0]!.timestampIso;
    const endIso = cluster[cluster.length - 1]!.timestampIso;
    const startMs = Date.parse(startIso);
    const endMs = Date.parse(endIso);
    const durasiMenit =
      Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? Math.round((endMs - startMs) / 60000)
        : 0;

    if (durasiMenit < minDwellMinutes && cluster.length < 2) {
      continue;
    }

    const center = getCentroid(cluster);

    let bestPlanned: { nama: string; distM: number } | null = null;
    for (const v of plannedVisits) {
      if (!isValidLatitudeLongitude(v.latitude, v.longitude)) continue;
      const distM =
        haversineDistanceKm(center.lat, center.lon, v.latitude!, v.longitude!) * 1000;
      if (distM <= matchThresholdMeters && (!bestPlanned || distM < bestPlanned.distM)) {
        bestPlanned = { nama: v.klienNama, distM: Math.round(distM) };
      }
    }

    let bestClient: { nama: string; distM: number } | null = null;
    if (!bestPlanned) {
      for (const pin of clientPins) {
        if (!isValidLatitudeLongitude(pin.latitude, pin.longitude)) continue;
        const distM =
          haversineDistanceKm(center.lat, center.lon, pin.latitude, pin.longitude) * 1000;
        if (distM <= matchThresholdMeters && (!bestClient || distM < bestClient.distM)) {
          bestClient = { nama: pin.namaLokasi, distM: Math.round(distM) };
        }
      }
    }

    const matchStatus: RouteStopMatchStatus = bestPlanned
      ? 'sesuai_rencana'
      : bestClient
        ? 'klien_terdaftar'
        : 'tidak_terjadwal';
    const matchedLabel = bestPlanned
      ? bestPlanned.nama
      : bestClient
        ? bestClient.nama
        : 'Titik Baru / Tidak Terjadwal';
    const jarakDariTargetMeter = bestPlanned
      ? bestPlanned.distM
      : bestClient
        ? bestClient.distM
        : null;

    stops.push({
      id: `stop-${stops.length + 1}-${cluster[0]!.id}`,
      urutan: stops.length + 1,
      latitude: Number(center.lat.toFixed(6)),
      longitude: Number(center.lon.toFixed(6)),
      startIso,
      endIso,
      durasiMenit,
      pointCount: cluster.length,
      matchStatus,
      matchedLabel,
      jarakDariTargetMeter,
    });
  }

  return stops;
}

export const ROUTE_STOP_STATUS_LABELS: Record<RouteStopMatchStatus, string> = {
  sesuai_rencana: 'Checkpoint Klien',
  customer_baru: 'Checkpoint Customer Baru',
  klien_terdaftar: 'Klien Terdaftar (Di Luar Rute)',
  tidak_terjadwal: 'Diam Singkat (Perlu Dicek)',
  mangkir: 'Terindikasi Mangkir',
};

export interface OfflineGpsPointLike {
  id: string;
  timestampIso: string;
  isOfflineQueued?: boolean;
  syncedAtIso?: string;
}

/**
 * Menandai titik GPS yang direkam saat offline sebagai tersinkron tanpa pernah
 * menimpa `timestampIso` asli (waktu perekaman tetap terjaga sebagai riwayat).
 */
export function buildSyncedGpsPoints<T extends OfflineGpsPointLike>(
  queuedPoints: readonly T[],
  syncedAtIso: string,
): Array<T & { isOfflineQueued: true; syncedAtIso: string }> {
  return queuedPoints.map((pt) => ({
    ...pt,
    timestampIso: pt.timestampIso,
    isOfflineQueued: true as const,
    syncedAtIso: pt.syncedAtIso ?? syncedAtIso,
  }));
}

export interface TrafficSegmentRecord {
  id: string;
  startIso: string;
  endIso: string;
  durasiMenit: number;
  jarakMeter: number;
  avgSpeedKmh: number;
  startLat: number;
  startLon: number;
  endLat: number;
  endLon: number;
  coordinates: Array<[number, number]>;
}

export interface AnalyzedRouteStopRecord extends RouteStopRecord {
  maxRadiusMeters: number;
  hasOfflinePoints: boolean;
}

export interface GpsRouteAnalysis {
  stops: AnalyzedRouteStopRecord[];
  trafficSegments: TrafficSegmentRecord[];
  totalTrafficMinutes: number;
  totalTrafficKm: number;
  mangkirCount: number;
  newCustomerCount: number;
  offlinePointCount: number;
  delayedSyncCount: number;
  maxGapMinutes: number;
}

export interface AnalyzeGpsRouteOptions {
  /** Radius maksimal titik diam di tempat yang sama (default: 50 meter). */
  stationaryRadiusMeters?: number;
  /** Alias radius titik diam mangkir (menggantikan stationaryRadiusMeters bila diisi). */
  mangkirRadiusMeters?: number;
  /** Durasi diam (menit) di luar checkpoint sebelum dianggap mangkir (default: 30 menit). */
  mangkirMinutes?: number;
  /** Radius checkpoint untuk customer lama / terdaftar / lokasi presensi (default: 150 meter). */
  existingClientRadiusMeters?: number;
  /** Radius checkpoint untuk customer baru / prospek (default: 100 meter). */
  newCustomerRadiusMeters?: number;
  /** Radius toleransi pencocokan fallback (kompatibilitas lama). */
  visitMatchRadiusMeters?: number;
  /** Durasi minimum titik diam agar dicatat sebagai titik singgah (default: 5 menit). */
  minDwellMinutes?: number;
  /** Batas atas kecepatan rata-rata agar pergerakan lambat dianggap macet (default: 12 km/jam). */
  trafficMaxSpeedKmh?: number;
  /** Batas bawah kecepatan agar dianggap bergerak lambat / macet, bukan diam di tempat (default: 0.6 km/jam). */
  trafficMinSpeedKmh?: number;
  /** Batas maksimum jeda antar titik (menit) sebelum dianggap jeda sinyal/HP mati (default: 45 menit). */
  maxTrafficGapMinutes?: number;
}

/**
 * Menganalisis jejak GPS secara kronologis untuk membedakan:
 * 1. Checkpoint customer lama (`sesuai_rencana`) sesuai radius existingClientRadiusMeters.
 * 2. Checkpoint customer baru / prospek (`customer_baru`) sesuai radius newCustomerRadiusMeters.
 * 3. Diam singkat di luar checkpoint (`tidak_terjadwal`) vs `mangkir` (>= mangkirMinutes di radius mangkirRadiusMeters).
 * 4. Segmen macet / bergerak lambat (tetap berpindah jalur tapi kecepatan rendah <= trafficMaxSpeedKmh).
 * 5. Statistik riwayat offline (waktu rekam asli vs waktu sync) & jeda sinyal terbesar.
 */
export function analyzeGpsRoute(
  points: ReadonlyArray<{
    id: string;
    timestampIso: string;
    latitude: number;
    longitude: number;
    isOfflineQueued?: boolean;
    syncedAtIso?: string;
  }>,
  plannedVisits: ReadonlyArray<
    Pick<SalesVisitRecord, 'id' | 'klienNama' | 'latitude' | 'longitude' | 'klienId' | 'tipeCheckpoint'>
  >,
  clientPins: ReadonlyArray<{
    id: string;
    namaLokasi: string;
    latitude: number;
    longitude: number;
  }>,
  updateLocations: ReadonlyArray<{
    id: string;
    label: string;
    latitude: number;
    longitude: number;
    kind?: 'existing_client' | 'new_customer';
  }> = [],
  options?: AnalyzeGpsRouteOptions,
): GpsRouteAnalysis {
  const mangkirRadiusMeters = Math.max(
    25,
    options?.mangkirRadiusMeters ?? options?.stationaryRadiusMeters ?? 50,
  );
  const existingClientRadiusMeters = Math.max(
    mangkirRadiusMeters,
    options?.existingClientRadiusMeters ?? options?.visitMatchRadiusMeters ?? 150,
  );
  const newCustomerRadiusMeters = Math.max(
    25,
    options?.newCustomerRadiusMeters ?? 100,
  );
  const mangkirMinutes = Math.max(10, options?.mangkirMinutes ?? 30);
  const minDwellMinutes = Math.max(2, options?.minDwellMinutes ?? 5);
  const trafficMaxSpeedKmh = Math.max(4, options?.trafficMaxSpeedKmh ?? 12);
  const trafficMinSpeedKmh = Math.max(0.3, options?.trafficMinSpeedKmh ?? 0.6);
  const maxTrafficGapMinutes = Math.max(10, options?.maxTrafficGapMinutes ?? 45);

  const valid = [...points]
    .filter((p) => isValidLatitudeLongitude(p.latitude, p.longitude))
    .sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));

  if (valid.length === 0) {
    return {
      stops: [],
      trafficSegments: [],
      totalTrafficMinutes: 0,
      totalTrafficKm: 0,
      mangkirCount: 0,
      newCustomerCount: 0,
      offlinePointCount: 0,
      delayedSyncCount: 0,
      maxGapMinutes: 0,
    };
  }

  let offlinePointCount = 0;
  let delayedSyncCount = 0;
  let maxGapMinutes = 0;

  for (let i = 0; i < valid.length; i += 1) {
    const pt = valid[i]!;
    if (pt.isOfflineQueued) offlinePointCount += 1;
    if (pt.syncedAtIso) {
      const delayMs = Date.parse(pt.syncedAtIso) - Date.parse(pt.timestampIso);
      if (Number.isFinite(delayMs) && delayMs > 15_000) {
        delayedSyncCount += 1;
      }
    }
    if (i > 0) {
      const gapMs = Date.parse(pt.timestampIso) - Date.parse(valid[i - 1]!.timestampIso);
      if (Number.isFinite(gapMs) && gapMs > 0) {
        const gapMin = Math.round(gapMs / 60000);
        if (gapMin > maxGapMinutes) maxGapMinutes = gapMin;
      }
    }
  }

  const getCentroid = (group: typeof valid) => {
    const sumLat = group.reduce((s, p) => s + p.latitude, 0);
    const sumLon = group.reduce((s, p) => s + p.longitude, 0);
    return { lat: sumLat / group.length, lon: sumLon / group.length };
  };

  // 1. Kelompokkan titik diam di radius sempit (default 50 meter)
  const clusters: Array<typeof valid> = [];
  let current: typeof valid = [valid[0]!];
  for (let i = 1; i < valid.length; i += 1) {
    const pt = valid[i]!;
    const center = getCentroid(current);
    const distMeters =
      haversineDistanceKm(center.lat, center.lon, pt.latitude, pt.longitude) * 1000;
    if (distMeters <= mangkirRadiusMeters) {
      current.push(pt);
    } else {
      clusters.push(current);
      current = [pt];
    }
  }
  clusters.push(current);

  const stationaryPointIds = new Set<string>();
  const stops: AnalyzedRouteStopRecord[] = [];

  for (const cluster of clusters) {
    const startIso = cluster[0]!.timestampIso;
    const endIso = cluster[cluster.length - 1]!.timestampIso;
    const startMs = Date.parse(startIso);
    const endMs = Date.parse(endIso);
    const durasiMenit =
      Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? Math.round((endMs - startMs) / 60000)
        : 0;

    if (durasiMenit < minDwellMinutes || cluster.length < 2) {
      continue;
    }

    for (const pt of cluster) {
      stationaryPointIds.add(pt.id);
    }

    const center = getCentroid(cluster);
    let maxRadiusMeters = 0;
    let hasOfflinePoints = false;
    for (const pt of cluster) {
      const d =
        haversineDistanceKm(center.lat, center.lon, pt.latitude, pt.longitude) * 1000;
      if (d > maxRadiusMeters) maxRadiusMeters = d;
      if (pt.isOfflineQueued) hasOfflinePoints = true;
    }

    let bestExisting: { nama: string; distM: number } | null = null;
    let bestNewCustomer: { nama: string; distM: number } | null = null;

    for (const v of plannedVisits) {
      if (!isValidLatitudeLongitude(v.latitude, v.longitude)) continue;
      const isNew = v.tipeCheckpoint === 'new_customer' || (!v.klienId && v.tipeCheckpoint !== 'existing_client');
      const distM =
        haversineDistanceKm(center.lat, center.lon, v.latitude!, v.longitude!) * 1000;
      if (isNew) {
        if (distM <= newCustomerRadiusMeters && (!bestNewCustomer || distM < bestNewCustomer.distM)) {
          bestNewCustomer = { nama: v.klienNama, distM: Math.round(distM) };
        }
      } else if (distM <= existingClientRadiusMeters && (!bestExisting || distM < bestExisting.distM)) {
        bestExisting = { nama: v.klienNama, distM: Math.round(distM) };
      }
    }

    for (const loc of updateLocations) {
      if (!isValidLatitudeLongitude(loc.latitude, loc.longitude)) continue;
      const distM =
        haversineDistanceKm(center.lat, center.lon, loc.latitude, loc.longitude) * 1000;
      if (loc.kind === 'new_customer') {
        if (distM <= newCustomerRadiusMeters && (!bestNewCustomer || distM < bestNewCustomer.distM)) {
          bestNewCustomer = { nama: loc.label, distM: Math.round(distM) };
        }
      } else if (distM <= existingClientRadiusMeters && (!bestExisting || distM < bestExisting.distM)) {
        bestExisting = { nama: loc.label, distM: Math.round(distM) };
      }
    }

    let bestClient: { nama: string; distM: number } | null = null;
    if (!bestExisting && !bestNewCustomer) {
      for (const pin of clientPins) {
        if (!isValidLatitudeLongitude(pin.latitude, pin.longitude)) continue;
        const distM =
          haversineDistanceKm(center.lat, center.lon, pin.latitude, pin.longitude) * 1000;
        if (distM <= existingClientRadiusMeters && (!bestClient || distM < bestClient.distM)) {
          bestClient = { nama: pin.namaLokasi, distM: Math.round(distM) };
        }
      }
    }

    const isMangkir = !bestExisting && !bestNewCustomer && !bestClient && durasiMenit >= mangkirMinutes;
    const matchStatus: RouteStopMatchStatus = bestExisting
      ? 'sesuai_rencana'
      : bestNewCustomer
        ? 'customer_baru'
        : bestClient
          ? 'klien_terdaftar'
          : isMangkir
            ? 'mangkir'
            : 'tidak_terjadwal';
    const matchedLabel = bestExisting
      ? bestExisting.nama
      : bestNewCustomer
        ? bestNewCustomer.nama
        : bestClient
          ? bestClient.nama
          : isMangkir
            ? `Indikasi Mangkir (≥ ${mangkirMinutes} mnt · ${mangkirRadiusMeters} m)`
            : `Diam Singkat (${mangkirRadiusMeters} m) · Perlu Dicek`;
    const jarakDariTargetMeter = bestExisting
      ? bestExisting.distM
      : bestNewCustomer
        ? bestNewCustomer.distM
        : bestClient
          ? bestClient.distM
          : null;

    stops.push({
      id: `stop-${stops.length + 1}-${cluster[0]!.id}`,
      urutan: stops.length + 1,
      latitude: Number(center.lat.toFixed(6)),
      longitude: Number(center.lon.toFixed(6)),
      startIso,
      endIso,
      durasiMenit,
      pointCount: cluster.length,
      matchStatus,
      matchedLabel,
      jarakDariTargetMeter,
      maxRadiusMeters: Math.round(maxRadiusMeters),
      hasOfflinePoints,
    });
  }

  // 2. Deteksi segmen macet (tetap bergerak di jalur tetapi lambat & tidak terkunci di satu titik diam)
  const rawTraffic: Array<{
    from: (typeof valid)[number];
    to: (typeof valid)[number];
    distMeters: number;
    elapsedMinutes: number;
  }> = [];

  for (let i = 1; i < valid.length; i += 1) {
    const prev = valid[i - 1]!;
    const curr = valid[i]!;
    if (stationaryPointIds.has(prev.id) && stationaryPointIds.has(curr.id)) {
      continue;
    }
    const elapsedMs = Date.parse(curr.timestampIso) - Date.parse(prev.timestampIso);
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) continue;
    const elapsedMinutes = elapsedMs / 60000;
    if (elapsedMinutes > maxTrafficGapMinutes) continue;

    const distKm = haversineDistanceKm(
      prev.latitude,
      prev.longitude,
      curr.latitude,
      curr.longitude,
    );
    const distMeters = distKm * 1000;
    const speedKmh = distKm / (elapsedMs / 3_600_000);

    if (
      distMeters >= 20 &&
      speedKmh >= trafficMinSpeedKmh &&
      speedKmh <= trafficMaxSpeedKmh
    ) {
      rawTraffic.push({ from: prev, to: curr, distMeters, elapsedMinutes });
    }
  }

  const trafficSegments: TrafficSegmentRecord[] = [];
  for (const seg of rawTraffic) {
    const prevGroup = trafficSegments[trafficSegments.length - 1];
    if (prevGroup && prevGroup.endIso === seg.from.timestampIso) {
      const nextDist = prevGroup.jarakMeter + seg.distMeters;
      const startMs = Date.parse(prevGroup.startIso);
      const endMs = Date.parse(seg.to.timestampIso);
      const nextDurMin = Math.max(1, (endMs - startMs) / 60000);
      prevGroup.endIso = seg.to.timestampIso;
      prevGroup.endLat = seg.to.latitude;
      prevGroup.endLon = seg.to.longitude;
      prevGroup.jarakMeter = Math.round(nextDist);
      prevGroup.durasiMenit = Math.round(nextDurMin);
      prevGroup.avgSpeedKmh = Number(
        (nextDist / 1000 / ((endMs - startMs) / 3_600_000)).toFixed(1),
      );
      prevGroup.coordinates.push([seg.to.latitude, seg.to.longitude]);
    } else {
      const startMs = Date.parse(seg.from.timestampIso);
      const endMs = Date.parse(seg.to.timestampIso);
      const hours = Math.max((endMs - startMs) / 3_600_000, 1 / 60);
      trafficSegments.push({
        id: `macet-${trafficSegments.length + 1}-${seg.from.id}`,
        startIso: seg.from.timestampIso,
        endIso: seg.to.timestampIso,
        durasiMenit: Math.max(1, Math.round(seg.elapsedMinutes)),
        jarakMeter: Math.round(seg.distMeters),
        avgSpeedKmh: Number((seg.distMeters / 1000 / hours).toFixed(1)),
        startLat: seg.from.latitude,
        startLon: seg.from.longitude,
        endLat: seg.to.latitude,
        endLon: seg.to.longitude,
        coordinates: [
          [seg.from.latitude, seg.from.longitude],
          [seg.to.latitude, seg.to.longitude],
        ],
      });
    }
  }

  const totalTrafficMinutes = trafficSegments.reduce((s, t) => s + t.durasiMenit, 0);
  const totalTrafficKm = Number(
    (trafficSegments.reduce((s, t) => s + t.jarakMeter, 0) / 1000).toFixed(2),
  );
  const mangkirCount = stops.filter((s) => s.matchStatus === 'mangkir').length;
  const newCustomerCount = stops.filter((s) => s.matchStatus === 'customer_baru').length;

  return {
    stops,
    trafficSegments,
    totalTrafficMinutes,
    totalTrafficKm,
    mangkirCount,
    newCustomerCount,
    offlinePointCount,
    delayedSyncCount,
    maxGapMinutes,
  };
}

export const DELAY_REASON_LABELS: Record<
  'macet' | 'cuaca' | 'menunggu_klien' | 'kendala_kendaraan' | 'lainnya',
  string
> = {
  macet: 'Macet / Kecelakaan',
  cuaca: 'Cuaca Buruk / Hujan',
  menunggu_klien: 'Menunggu Klien / Antre',
  kendala_kendaraan: 'Kendala Kendaraan',
  lainnya: 'Lainnya',
};

export type RouteDelayAutoIndicator =
  | 'tepat_waktu'
  | 'macet'
  | 'mangkir'
  | 'perlu_penjelasan';

export interface RouteTimeLegComparison {
  legKey: string;
  legLabel: string;
  distanceKm: number;
  estimatedMinutes: number;
  actualMinutes: number;
  diffMinutes: number;
  isLate: boolean;
  autoIndicator: RouteDelayAutoIndicator;
  startIso: string | null;
  endIso: string | null;
}

export interface RouteTimeComparisonSummary {
  totalEstimatedMinutes: number;
  totalActualMinutes: number;
  totalDiffMinutes: number;
  isTotalLate: boolean;
  totalAutoIndicator: RouteDelayAutoIndicator;
  legs: RouteTimeLegComparison[];
}

export function estimateNormalTravelMinutes(
  distanceKm: number,
  normalAvgSpeedKmh = 30,
): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return 0;
  const safeSpeed = Math.max(10, normalAvgSpeedKmh);
  return Math.max(1, Math.round((distanceKm / safeSpeed) * 60));
}

function windowsOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartIso: string,
  bEndIso: string,
): boolean {
  const bStart = Date.parse(bStartIso);
  const bEnd = Date.parse(bEndIso);
  if (!Number.isFinite(bStart) || !Number.isFinite(bEnd)) return false;
  return aStartMs <= bEnd && aEndMs >= bStart;
}

/**
 * Membandingkan estimasi waktu tempuh seharusnya (OSRM bila ada atau jarak ÷ kecepatan normal)
 * dengan waktu tempuh real berdasarkan timestamp GPS / check-in sales.
 */
export function computeRouteTimeComparison(params: {
  orderedVisits: ReadonlyArray<SalesVisitRecord>;
  gpsPoints: ReadonlyArray<{ timestampIso: string; latitude: number; longitude: number }>;
  trafficSegments: readonly TrafficSegmentRecord[];
  stops: readonly AnalyzedRouteStopRecord[];
  resolvedLegs?: ReadonlyArray<{ distanceKm: number; durationMinutes: number | null }>;
  resolvedTotalDurationMinutes?: number | null;
  totalDistanceKm: number;
  normalAvgSpeedKmh?: number;
  delayToleranceMinutes?: number;
}): RouteTimeComparisonSummary {
  const normalAvgSpeedKmh = Math.max(15, params.normalAvgSpeedKmh ?? 30);
  const delayToleranceMinutes = Math.max(5, params.delayToleranceMinutes ?? 15);
  const sortedGps = [...params.gpsPoints].sort((a, b) =>
    a.timestampIso.localeCompare(b.timestampIso),
  );
  const sortedVisits = [...params.orderedVisits].sort((a, b) => a.urutan - b.urutan);

  const legs: RouteTimeLegComparison[] = [];

  for (let i = 1; i < sortedVisits.length; i += 1) {
    const from = sortedVisits[i - 1]!;
    const to = sortedVisits[i]!;
    const resolved = params.resolvedLegs?.[i - 1];
    const distanceKm =
      resolved && Number.isFinite(resolved.distanceKm)
        ? resolved.distanceKm
        : isValidLatitudeLongitude(from.latitude, from.longitude) &&
            isValidLatitudeLongitude(to.latitude, to.longitude)
          ? Number(
              haversineDistanceKm(
                from.latitude!,
                from.longitude!,
                to.latitude!,
                to.longitude!,
              ).toFixed(2),
            )
          : 0;
    const estimatedMinutes =
      resolved?.durationMinutes !== null &&
      resolved?.durationMinutes !== undefined &&
      resolved.durationMinutes > 0
        ? Math.round(resolved.durationMinutes)
        : estimateNormalTravelMinutes(distanceKm, normalAvgSpeedKmh);

    const startIso = from.checkOutAtIso ?? from.checkInAtIso ?? null;
    const endIso = to.checkInAtIso ?? null;
    let actualMinutes = 0;
    let autoIndicator: RouteDelayAutoIndicator = 'tepat_waktu';

    if (startIso && endIso) {
      const startMs = Date.parse(startIso);
      const endMs = Date.parse(endIso);
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
        actualMinutes = Math.round((endMs - startMs) / 60000);
        const diff = actualMinutes - estimatedMinutes;
        if (diff > delayToleranceMinutes) {
          const hasTraffic = params.trafficSegments.some((t) =>
            windowsOverlap(startMs, endMs, t.startIso, t.endIso),
          );
          const hasMangkir = params.stops.some(
            (s) =>
              (s.matchStatus === 'mangkir' || s.matchStatus === 'tidak_terjadwal') &&
              windowsOverlap(startMs, endMs, s.startIso, s.endIso),
          );
          autoIndicator = hasMangkir
            ? 'mangkir'
            : hasTraffic
              ? 'macet'
              : 'perlu_penjelasan';
        }
      }
    }

    const diffMinutes = actualMinutes > 0 ? actualMinutes - estimatedMinutes : 0;
    const isLate = actualMinutes > 0 && diffMinutes > delayToleranceMinutes;
    legs.push({
      legKey: `leg-${from.id}-${to.id}`,
      legLabel: `${from.klienNama} → ${to.klienNama}`,
      distanceKm,
      estimatedMinutes,
      actualMinutes,
      diffMinutes,
      isLate,
      autoIndicator,
      startIso,
      endIso,
    });
  }

  const totalEstimatedMinutes =
    params.resolvedTotalDurationMinutes !== null &&
    params.resolvedTotalDurationMinutes !== undefined &&
    params.resolvedTotalDurationMinutes > 0
      ? Math.round(params.resolvedTotalDurationMinutes)
      : legs.length > 0
        ? legs.reduce((s, l) => s + l.estimatedMinutes, 0)
        : estimateNormalTravelMinutes(params.totalDistanceKm, normalAvgSpeedKmh);

  // Total waktu tempuh real: jika ada >= 2 titik GPS kurangi durasi titik diam di checkpoint klien / customer baru
  let totalActualMinutes = 0;
  if (sortedGps.length >= 2) {
    const spanMs =
      Date.parse(sortedGps[sortedGps.length - 1]!.timestampIso) -
      Date.parse(sortedGps[0]!.timestampIso);
    if (Number.isFinite(spanMs) && spanMs > 0) {
      const totalSpanMinutes = Math.round(spanMs / 60000);
      const validCheckpointDwellMinutes = params.stops
        .filter(
          (s) =>
            s.matchStatus === 'sesuai_rencana' ||
            s.matchStatus === 'customer_baru' ||
            s.matchStatus === 'klien_terdaftar',
        )
        .reduce((sum, s) => sum + s.durasiMenit, 0);
      totalActualMinutes = Math.max(0, totalSpanMinutes - validCheckpointDwellMinutes);
    }
  } else {
    totalActualMinutes = legs.reduce((s, l) => s + l.actualMinutes, 0);
  }

  const totalDiffMinutes =
    totalActualMinutes > 0 ? totalActualMinutes - totalEstimatedMinutes : 0;
  const isTotalLate =
    totalActualMinutes > 0 && totalDiffMinutes > delayToleranceMinutes;
  const totalAutoIndicator: RouteDelayAutoIndicator = !isTotalLate
    ? 'tepat_waktu'
    : params.stops.some((s) => s.matchStatus === 'mangkir' || s.matchStatus === 'tidak_terjadwal')
      ? 'mangkir'
      : params.trafficSegments.length > 0
        ? 'macet'
        : 'perlu_penjelasan';

  return {
    totalEstimatedMinutes,
    totalActualMinutes,
    totalDiffMinutes,
    isTotalLate,
    totalAutoIndicator,
    legs,
  };
}


