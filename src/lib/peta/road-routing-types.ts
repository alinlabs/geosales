import { haversineDistanceKm, isValidLatitudeLongitude } from '@/services/sales-logic';

export type RoadClass = 'tol' | 'arteri' | 'lokal';

export type RouteResolutionSource = 'osrm_match' | 'osrm_route' | 'straight';

export type RouteLineMode = 'road' | 'straight';

export type IndonesianIslandRegion =
  | 'sumatra'
  | 'jawa'
  | 'bali_nusra'
  | 'kalimantan'
  | 'sulawesi'
  | 'maluku_papua';

export const DEFAULT_MAX_SAME_ISLAND_JUMP_KM = 180;

export const ISLAND_REGION_LABELS: Record<IndonesianIslandRegion, string> = {
  sumatra: 'Sumatra',
  jawa: 'Jawa',
  bali_nusra: 'Bali & Nusa Tenggara',
  kalimantan: 'Kalimantan',
  sulawesi: 'Sulawesi',
  maluku_papua: 'Maluku & Papua',
};

export type MapTileMode = 'minimal' | 'jalan' | 'satelit';

export const DEFAULT_MAP_TILE_MODE: MapTileMode = 'minimal';

export const MAP_TILE_MODE_LABELS: Record<MapTileMode, string> = {
  minimal: 'Minimalis',
  jalan: 'Peta Jalan',
  satelit: 'Satelit',
};

export interface RouteWaypoint {
  latitude: number;
  longitude: number;
  label?: string;
  timestampIso?: string;
}

export interface DetectedRoadSegment {
  name: string;
  ref?: string;
  roadClass: RoadClass;
  distanceKm: number;
  durationMinutes: number;
}

export interface RouteLegDetail {
  index: number;
  fromLabel: string;
  toLabel: string;
  distanceKm: number;
  durationMinutes: number | null;
  source: RouteResolutionSource;
  coordinates: Array<[number, number]>;
  roads: DetectedRoadSegment[];
  primaryRouteLabel: string;
}

export interface ResolvedSalesRoute {
  coordinates: Array<[number, number]>;
  /**
   * Segmen polyline terpisah per pulau / lompatan antar-pulau sehingga
   * peta tidak menggambar garis menyeberangi laut.
   */
  routeSegments?: Array<Array<[number, number]>>;
  /** Jumlah perpindahan pulau/lompatan besar yang diputus garisnya. */
  crossIslandJumpCount?: number;
  distanceKm: number;
  durationMinutes: number | null;
  source: RouteResolutionSource;
  roads: DetectedRoadSegment[];
  primaryRouteLabel: string;
  legs: RouteLegDetail[];
  matchedPointsRatio?: number;
}

export interface OsrmStepLike {
  name?: string;
  ref?: string;
  distance?: number;
  duration?: number;
  mode?: string;
  maneuver?: {
    type?: string;
  };
}

export interface OsrmLegLike {
  distance?: number;
  duration?: number;
  steps?: OsrmStepLike[];
}

export const ROAD_CLASS_LABELS: Record<RoadClass, string> = {
  tol: 'Jalan Tol',
  arteri: 'Jalan Arteri / Protokol',
  lokal: 'Jalan Kota / Lokal',
};

export const ROUTE_SOURCE_LABELS: Record<RouteResolutionSource, string> = {
  osrm_match: 'Jalur Jalan Terdeteksi (GPS Match)',
  osrm_route: 'Rute Jalan (OSRM)',
  straight: 'Garis Lurus (Mode Cadangan)',
};

export const MAP_TILE_URLS: Record<
  MapTileMode,
  { light: string; dark: string; maxZoom: number; invertDark?: boolean }
> = {
  minimal: {
    light:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    dark:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
    invertDark: false,
  },
  jalan: {
    light:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    dark: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19,
    invertDark: true,
  },
  satelit: {
    light:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    dark:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    invertDark: false,
  },
};

const TOLL_PATTERN =
  /\b(jalan\s+tol|tol\s+|toll|jorr|jagorawi|cipularang|cipali|padaleunyi|sedyatmo|becakayu|mbz|japek|trans\s+jawa|inner\s+ring\s+road|outer\s+ring\s+road)\b/i;

const ARTERIAL_PATTERN =
  /\b(jenderal|jend\.|letjen|mayjen|brigjen|jalan\s+raya|jl\.\s*raya|raya\s+|bypass|ring\s+road|boulevard|blvd|protokol|arteri|nasional|lintas|sudirman|thamrin|gatot\s+subroto|rasuna\s+said|s\.\s*parman|panjaitan|ahmad\s+yani|m\.t\.\s*haryono|tb\s+simatupang|simatupang|daan\s+mogot|diponegoro|gajah\s+mada|hayam\s+wuruk|asia\s+afrika|soekarno[\s-]hatta|juanda|suparman)\b/i;

export const MAX_WAYPOINTS_PER_REQUEST = 24;

export function classifyRoadClass(name: string, ref?: string): RoadClass {
  const combined = `${name ?? ''} ${ref ?? ''}`.trim();
  if (!combined) return 'lokal';
  if (TOLL_PATTERN.test(combined)) return 'tol';
  if (ref && /^(AH\d+|E\d+|J\d+|T\d+)/i.test(ref.trim())) return 'tol';
  if (ARTERIAL_PATTERN.test(combined)) return 'arteri';
  if (ref && /^\d+$/.test(ref.trim())) return 'arteri';
  return 'lokal';
}

export function formatDurationId(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes < 0) {
    return '-';
  }
  const rounded = Math.max(1, Math.round(minutes));
  if (rounded < 60) return `${rounded} mnt`;
  const hours = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem > 0 ? `${hours} jam ${rem} mnt` : `${hours} jam`;
}

function normalizeRoadDisplayName(rawName?: string, rawRef?: string): string {
  const name = (rawName ?? '').trim();
  const ref = (rawRef ?? '').trim();
  if (!name && !ref) return '';
  if (!name) return ref;
  if (!ref) return name;
  if (name.toLowerCase().includes(ref.toLowerCase())) return name;
  return `${name} (${ref})`;
}

/**
 * Menggabungkan nama jalan dari step OSRM menjadi daftar koridor jalan yang rapi,
 * mengurutkan berdasarkan jarak tempuh terbesar.
 */
export function extractRoadsFromOsrmSteps(
  legs: ReadonlyArray<OsrmLegLike>,
  options?: { minDistanceMeters?: number; maxItems?: number },
): DetectedRoadSegment[] {
  const minDistanceMeters = options?.minDistanceMeters ?? 60;
  const maxItems = options?.maxItems ?? 12;

  const byKey = new Map<string, DetectedRoadSegment>();
  const allFallback = new Map<string, DetectedRoadSegment>();

  for (const leg of legs) {
    const steps = leg.steps ?? [];
    for (const step of steps) {
      const displayName = normalizeRoadDisplayName(step.name, step.ref);
      if (!displayName) continue;
      const distanceMeters = typeof step.distance === 'number' && Number.isFinite(step.distance)
        ? Math.max(0, step.distance)
        : 0;
      const durationSec = typeof step.duration === 'number' && Number.isFinite(step.duration)
        ? Math.max(0, step.duration)
        : 0;

      const key = displayName.toLowerCase();
      const targetAll = allFallback.get(key);
      if (targetAll) {
        targetAll.distanceKm += distanceMeters / 1000;
        targetAll.durationMinutes += durationSec / 60;
      } else {
        allFallback.set(key, {
          name: (step.name ?? '').trim() || displayName,
          ref: (step.ref ?? '').trim() || undefined,
          roadClass: classifyRoadClass(step.name ?? '', step.ref),
          distanceKm: distanceMeters / 1000,
          durationMinutes: durationSec / 60,
        });
      }

      if (distanceMeters < minDistanceMeters) continue;

      const existing = byKey.get(key);
      if (existing) {
        existing.distanceKm += distanceMeters / 1000;
        existing.durationMinutes += durationSec / 60;
      } else {
        byKey.set(key, {
          name: (step.name ?? '').trim() || displayName,
          ref: (step.ref ?? '').trim() || undefined,
          roadClass: classifyRoadClass(step.name ?? '', step.ref),
          distanceKm: distanceMeters / 1000,
          durationMinutes: durationSec / 60,
        });
      }
    }
  }

  const sourceMap = byKey.size > 0 ? byKey : allFallback;
  return Array.from(sourceMap.values())
    .sort((a, b) => b.distanceKm - a.distanceKm)
    .slice(0, maxItems)
    .map((item) => ({
      ...item,
      distanceKm: Number(item.distanceKm.toFixed(2)),
      durationMinutes: Number(item.durationMinutes.toFixed(1)),
    }));
}

export function buildPrimaryRouteLabel(roads: readonly DetectedRoadSegment[]): string {
  if (roads.length === 0) return 'Rute jalan tidak teridentifikasi';
  const prioritized = [...roads].sort((a, b) => {
    const score = (r: DetectedRoadSegment) =>
      r.distanceKm * (r.roadClass === 'tol' ? 1.5 : r.roadClass === 'arteri' ? 1.2 : 1);
    return score(b) - score(a);
  });
  const top = prioritized.slice(0, 2).map((r) => r.name);
  return top.join(' · ');
}

/**
 * Memecah daftar indeks titik menjadi beberapa batch yang saling tumpang tindih 1 titik
 * agar request OSRM tetap di bawah batas panjang URL & sambungan antar batch mulus.
 */
export function buildChunkedIndices(
  count: number,
  maxPerRequest = MAX_WAYPOINTS_PER_REQUEST,
): number[][] {
  if (count <= 0) return [];
  const safeMax = Math.max(2, Math.floor(maxPerRequest));
  if (count <= safeMax) {
    return [Array.from({ length: count }, (_, i) => i)];
  }
  const chunks: number[][] = [];
  let start = 0;
  while (start < count - 1) {
    const end = Math.min(count, start + safeMax);
    const chunk: number[] = [];
    for (let i = start; i < end; i += 1) {
      chunk.push(i);
    }
    chunks.push(chunk);
    if (end >= count) break;
    start = end - 1;
  }
  return chunks;
}

/**
 * Menyederhanakan titik GPS yang sangat berdekatan agar hasil map-matching bersih.
 * Titik pertama dan terakhir selalu dipertahankan.
 */
export function simplifyTrailPoints<T extends RouteWaypoint>(
  points: readonly T[],
  minSpacingMeters = 20,
): T[] {
  const valid = points.filter((p) => isValidLatitudeLongitude(p.latitude, p.longitude));
  if (valid.length <= 2) return [...valid];
  const kept: T[] = [valid[0]!];
  for (let i = 1; i < valid.length - 1; i += 1) {
    const prev = kept[kept.length - 1]!;
    const candidate = valid[i]!;
    const distMeters =
      haversineDistanceKm(
        prev.latitude,
        prev.longitude,
        candidate.latitude,
        candidate.longitude,
      ) * 1000;
    if (distMeters >= minSpacingMeters) {
      kept.push(candidate);
    }
  }
  kept.push(valid[valid.length - 1]!);
  return kept;
}

/**
 * Mengklasifikasikan wilayah pulau utama Indonesia dari koordinat lintang/bujur
 * agar rute lintas pulau otomatis diputus di laut dan dimulai ulang di pulau tujuan.
 */
export function detectIndonesianIslandRegion(
  lat: number,
  lon: number,
): IndonesianIslandRegion {
  if (lon >= 126.0) return 'maluku_papua';
  if (lat <= -7.5 && lon >= 114.42 && lon < 126.0) return 'bali_nusra';
  if (lat > -4.6 && lon >= 108.5 && lon < 118.4) return 'kalimantan';
  if (lat > -7.6 && lat <= 2.5 && lon >= 118.4 && lon < 126.0) return 'sulawesi';
  if (lon < 105.0 || (lon < 106.0 && lat > -5.92)) return 'sumatra';
  if (lat <= -5.85 && lat >= -8.9 && lon >= 105.0 && lon < 114.42) return 'jawa';
  if (lon < 108.5 && lat > -5.85) return 'sumatra';
  if (lon < 118.4 && lat > -5.85) return 'kalimantan';
  return 'jawa';
}

/**
 * Memecah urutan titik rute/GPS menjadi beberapa segmen kontinu per pulau
 * ketika berpindah wilayah pulau atau terjadi lompatan jarak besar (> maxJumpKm).
 */
export function splitWaypointsByIslandOrJump<T extends RouteWaypoint>(
  points: readonly T[],
  maxJumpKm = DEFAULT_MAX_SAME_ISLAND_JUMP_KM,
): T[][] {
  const valid = points.filter((p) =>
    isValidLatitudeLongitude(p.latitude, p.longitude),
  );
  if (valid.length === 0) return [];
  const groups: T[][] = [[valid[0]!]];
  for (let i = 1; i < valid.length; i += 1) {
    const prev = valid[i - 1]!;
    const curr = valid[i]!;
    const prevIsland = detectIndonesianIslandRegion(prev.latitude, prev.longitude);
    const currIsland = detectIndonesianIslandRegion(curr.latitude, curr.longitude);
    const jumpKm = haversineDistanceKm(
      prev.latitude,
      prev.longitude,
      curr.latitude,
      curr.longitude,
    );
    if (prevIsland !== currIsland || jumpKm > maxJumpKm) {
      groups.push([curr]);
    } else {
      groups[groups.length - 1]!.push(curr);
    }
  }
  return groups;
}

/**
 * Membangun rute garis lurus eksplisit (tanpa memanggil OSRM) yang tetap
 * memutus garis lintas pulau agar mulai rapi dari masing-masing pulau.
 */
export function buildStraightRouteForWaypoints(
  rawWaypoints: readonly RouteWaypoint[],
  options?: { maxJumpKm?: number; label?: string },
): ResolvedSalesRoute {
  const groups = splitWaypointsByIslandOrJump(
    rawWaypoints,
    options?.maxJumpKm ?? DEFAULT_MAX_SAME_ISLAND_JUMP_KM,
  );
  const allCoords: Array<[number, number]> = [];
  const routeSegments: Array<Array<[number, number]>> = [];
  const legs: RouteLegDetail[] = [];
  let totalKm = 0;

  for (const group of groups) {
    const segCoords: Array<[number, number]> = group.map((w) => [
      w.latitude,
      w.longitude,
    ]);
    for (const pt of segCoords) allCoords.push(pt);
    if (segCoords.length >= 2) {
      routeSegments.push(segCoords);
    }
    for (let i = 1; i < group.length; i += 1) {
      const prev = group[i - 1]!;
      const curr = group[i]!;
      const distKm = haversineDistanceKm(
        prev.latitude,
        prev.longitude,
        curr.latitude,
        curr.longitude,
      );
      totalKm += distKm;
      const island = detectIndonesianIslandRegion(prev.latitude, prev.longitude);
      legs.push({
        index: legs.length,
        fromLabel: prev.label || `Titik ${legs.length + 1}`,
        toLabel: curr.label || `Titik ${legs.length + 2}`,
        distanceKm: Number(distKm.toFixed(2)),
        durationMinutes: null,
        source: 'straight',
        coordinates: [
          [prev.latitude, prev.longitude],
          [curr.latitude, curr.longitude],
        ],
        roads: [],
        primaryRouteLabel: `Garis lurus · Pulau ${ISLAND_REGION_LABELS[island]}`,
      });
    }
  }

  const crossIslandJumpCount = Math.max(0, groups.length - 1);
  return {
    coordinates: allCoords,
    routeSegments,
    crossIslandJumpCount,
    distanceKm: Number(totalKm.toFixed(2)),
    durationMinutes: null,
    source: 'straight',
    roads: [],
    primaryRouteLabel:
      options?.label ??
      (crossIslandJumpCount > 0
        ? `Garis lurus (${groups.length} segmen pulau terpisah)`
        : 'Garis lurus (jarak langsung antar titik)'),
    legs,
  };
}
