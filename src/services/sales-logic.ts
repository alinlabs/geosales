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

export {
  analyzeGpsRoute,
  DELAY_REASON_LABELS,
  estimateNormalTravelMinutes,
  computeRouteTimeComparison,
  type TrafficSegmentRecord,
  type AnalyzedRouteStopRecord,
  type GpsRouteAnalysis,
  type AnalyzeGpsRouteOptions,
  type RouteDelayAutoIndicator,
  type RouteTimeLegComparison,
  type RouteTimeComparisonSummary,
} from './sales-route-analysis.ts';


