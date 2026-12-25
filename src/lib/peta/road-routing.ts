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

const OSRM_BASE_URL = 'https://router.project-osrm.org';
const MAX_WAYPOINTS_PER_REQUEST = 24;
const DEFAULT_TIMEOUT_MS = 9000;

const routeCache = new Map<string, ResolvedSalesRoute>();

export function clearRoadRouteCache(): void {
  routeCache.clear();
}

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

function buildStraightFallback(
  waypoints: readonly RouteWaypoint[],
): ResolvedSalesRoute {
  return buildStraightRouteForWaypoints(waypoints, {
    label: 'Garis lurus (koneksi layanan peta tidak tersedia)',
  });
}

function makeCacheKey(prefix: string, waypoints: readonly RouteWaypoint[]): string {
  return `${prefix}:${waypoints
    .map((w) => `${w.latitude.toFixed(4)},${w.longitude.toFixed(4)}`)
    .join('|')}`;
}

function mergeRoadsList(
  lists: ReadonlyArray<ReadonlyArray<DetectedRoadSegment>>,
): DetectedRoadSegment[] {
  const map = new Map<string, DetectedRoadSegment>();
  for (const list of lists) {
    for (const item of list) {
      const key = `${item.name.toLowerCase()}|${(item.ref ?? '').toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.distanceKm += item.distanceKm;
        existing.durationMinutes += item.durationMinutes;
      } else {
        map.set(key, { ...item });
      }
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.distanceKm - a.distanceKm)
    .slice(0, 15)
    .map((item) => ({
      ...item,
      distanceKm: Number(item.distanceKm.toFixed(2)),
      durationMinutes: Number(item.durationMinutes.toFixed(1)),
    }));
}

function appendCoordsWithoutDup(
  target: Array<[number, number]>,
  incoming: ReadonlyArray<[number, number]>,
): void {
  for (const pt of incoming) {
    const prev = target[target.length - 1];
    if (prev && Math.abs(prev[0] - pt[0]) < 1e-6 && Math.abs(prev[1] - pt[1]) < 1e-6) {
      continue;
    }
    target.push(pt);
  }
}

function combineSignalWithTimeout(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onAbort);
      }
    },
  };
}

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: { coordinates?: Array<[number, number]> };
    legs?: OsrmLegLike[];
  }>;
}

interface OsrmMatchResponse {
  code?: string;
  matchings?: Array<{
    confidence?: number;
    distance?: number;
    duration?: number;
    geometry?: { coordinates?: Array<[number, number]> };
    legs?: OsrmLegLike[];
  }>;
  tracepoints?: Array<{ location?: [number, number] } | null>;
}

/**
 * Mengambil geometri koordinat dari satu leg (untuk menyorot segmen spesifik di peta).
 */
function buildLegCoordinatesFromStepsOrFallback(
  leg: OsrmLegLike & {
    steps?: Array<OsrmStepLike & { geometry?: { coordinates?: Array<[number, number]> } }>;
  },
  fallbackFrom: RouteWaypoint,
  fallbackTo: RouteWaypoint,
): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  for (const step of leg.steps ?? []) {
    const stepCoords = step.geometry?.coordinates;
    if (!Array.isArray(stepCoords)) continue;
    for (const [lng, lat] of stepCoords) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      appendCoordsWithoutDup(coords, [[lat, lng]]);
    }
  }
  if (coords.length >= 2) return coords;
  return [
    [fallbackFrom.latitude, fallbackFrom.longitude],
    [fallbackTo.latitude, fallbackTo.longitude],
  ];
}

async function fetchSingleSegmentRoadRoute(
  waypoints: readonly RouteWaypoint[],
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    useCache?: boolean;
    timeoutMs?: number;
  },
): Promise<ResolvedSalesRoute> {
  if (waypoints.length < 2) {
    return {
      coordinates: waypoints.map((w) => [w.latitude, w.longitude]),
      routeSegments: [],
      crossIslandJumpCount: 0,
      distanceKm: 0,
      durationMinutes: 0,
      source: 'osrm_route',
      roads: [],
      primaryRouteLabel: 'Minimal 2 titik untuk membentuk rute',
      legs: [],
    };
  }

  const useCache = options?.useCache ?? true;
  const cacheKey = makeCacheKey('route-seg', waypoints);
  if (useCache && routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey)!;
  }

  const fetcher = options?.fetchImpl ?? fetch;
  const chunks = buildChunkedIndices(waypoints.length, MAX_WAYPOINTS_PER_REQUEST);

  const combinedCoords: Array<[number, number]> = [];
  const allLegs: RouteLegDetail[] = [];
  const roadBuckets: DetectedRoadSegment[][] = [];
  let totalDistanceKm = 0;
  let totalDurationMinutes = 0;
  let hasDuration = false;
  let anyRoadMatched = false;

  for (const chunk of chunks) {
    const chunkWaypoints = chunk.map((idx) => waypoints[idx]!);
    const coordParam = chunkWaypoints
      .map((w) => `${w.longitude.toFixed(6)},${w.latitude.toFixed(6)}`)
      .join(';');
    const url = `${OSRM_BASE_URL}/route/v1/driving/${coordParam}?overview=full&geometries=geojson&steps=true`;

    const { signal, cleanup } = combineSignalWithTimeout(
      options?.signal,
      options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );
    try {
      const response = await fetcher(url, { signal });
      if (!response.ok) {
        const fb = buildStraightFallback(chunkWaypoints);
        appendCoordsWithoutDup(combinedCoords, fb.coordinates);
        totalDistanceKm += fb.distanceKm;
        for (const leg of fb.legs) {
          allLegs.push({ ...leg, index: allLegs.length });
        }
        continue;
      }

      const data = (await response.json()) as OsrmRouteResponse;
      const route = data.routes?.[0];
      const geomCoords = route?.geometry?.coordinates;
      if (!route || !Array.isArray(geomCoords) || geomCoords.length < 2) {
        const fb = buildStraightFallback(chunkWaypoints);
        appendCoordsWithoutDup(combinedCoords, fb.coordinates);
        totalDistanceKm += fb.distanceKm;
        for (const leg of fb.legs) {
          allLegs.push({ ...leg, index: allLegs.length });
        }
        continue;
      }

      anyRoadMatched = true;
      const latLngs: Array<[number, number]> = geomCoords.map(([lng, lat]) => [lat, lng]);
      appendCoordsWithoutDup(combinedCoords, latLngs);

      if (typeof route.distance === 'number' && Number.isFinite(route.distance)) {
        totalDistanceKm += route.distance / 1000;
      }
      if (typeof route.duration === 'number' && Number.isFinite(route.duration)) {
        totalDurationMinutes += route.duration / 60;
        hasDuration = true;
      }

      const rawLegs = route.legs ?? [];
      const chunkRoads = extractRoadsFromOsrmSteps(rawLegs);
      roadBuckets.push(chunkRoads);

      for (let i = 0; i < chunkWaypoints.length - 1; i += 1) {
        const fromWp = chunkWaypoints[i]!;
        const toWp = chunkWaypoints[i + 1]!;
        const rawLeg = rawLegs[i];
        const legRoads = rawLeg ? extractRoadsFromOsrmSteps([rawLeg], { maxItems: 6 }) : [];
        const legDistKm =
          rawLeg && typeof rawLeg.distance === 'number'
            ? rawLeg.distance / 1000
            : haversineDistanceKm(
                fromWp.latitude,
                fromWp.longitude,
                toWp.latitude,
                toWp.longitude,
              );
        const legDurMin =
          rawLeg && typeof rawLeg.duration === 'number' ? rawLeg.duration / 60 : null;
        const legCoords = rawLeg
          ? buildLegCoordinatesFromStepsOrFallback(
              rawLeg as OsrmLegLike & {
                steps?: Array<
                  OsrmStepLike & { geometry?: { coordinates?: Array<[number, number]> } }
                >;
              },
              fromWp,
              toWp,
            )
          : ([
              [fromWp.latitude, fromWp.longitude],
              [toWp.latitude, toWp.longitude],
            ] as Array<[number, number]>);

        allLegs.push({
          index: allLegs.length,
          fromLabel: fromWp.label || `Titik ${allLegs.length + 1}`,
          toLabel: toWp.label || `Titik ${allLegs.length + 2}`,
          distanceKm: Number(legDistKm.toFixed(2)),
          durationMinutes: legDurMin !== null ? Number(legDurMin.toFixed(1)) : null,
          source: 'osrm_route',
          coordinates: legCoords,
          roads: legRoads,
          primaryRouteLabel: buildPrimaryRouteLabel(legRoads),
        });
      }
    } catch {
      const fb = buildStraightFallback(chunkWaypoints);
      appendCoordsWithoutDup(combinedCoords, fb.coordinates);
      totalDistanceKm += fb.distanceKm;
      for (const leg of fb.legs) {
        allLegs.push({ ...leg, index: allLegs.length });
      }
    } finally {
      cleanup();
    }
  }

  const finalCoords =
    combinedCoords.length >= 2
      ? combinedCoords
      : waypoints.map((w) => [w.latitude, w.longitude] as [number, number]);
  const roads = mergeRoadsList(roadBuckets);
  const result: ResolvedSalesRoute = {
    coordinates: finalCoords,
    routeSegments: finalCoords.length >= 2 ? [finalCoords] : [],
    crossIslandJumpCount: 0,
    distanceKm: Number(totalDistanceKm.toFixed(2)),
    durationMinutes: hasDuration ? Number(totalDurationMinutes.toFixed(1)) : null,
    source: anyRoadMatched ? 'osrm_route' : 'straight',
    roads,
    primaryRouteLabel: anyRoadMatched
      ? buildPrimaryRouteLabel(roads)
      : 'Garis lurus (koneksi layanan peta tidak tersedia)',
    legs: allLegs,
  };

  if (useCache && anyRoadMatched) {
    routeCache.set(cacheKey, result);
  }
  return result;
}

function mergeResolvedIslandSegments(
  groups: readonly (readonly RouteWaypoint[])[],
  resolvedSegments: readonly ResolvedSalesRoute[],
  preferredSource: RouteResolutionSource,
): ResolvedSalesRoute {
  const allCoords: Array<[number, number]> = [];
  const routeSegments: Array<Array<[number, number]>> = [];
  const allLegs: RouteLegDetail[] = [];
  const roadBuckets: DetectedRoadSegment[][] = [];
  let totalDistanceKm = 0;
  let totalDurationMinutes = 0;
  let hasDuration = false;
  let anyMatch = false;
  let anyRoute = false;
  let ratioSum = 0;
  let ratioCount = 0;

  for (const group of groups) {
    for (const pt of group) {
      allCoords.push([pt.latitude, pt.longitude]);
    }
  }

  const coordList: Array<[number, number]> = [];
  for (const seg of resolvedSegments) {
    if (seg.source === 'osrm_match') anyMatch = true;
    if (seg.source === 'osrm_route') anyRoute = true;
    const segPolys =
      seg.routeSegments && seg.routeSegments.length > 0
        ? seg.routeSegments
        : seg.coordinates.length >= 2
          ? [seg.coordinates]
          : [];
    for (const poly of segPolys) {
      if (poly.length >= 2) {
        routeSegments.push(poly);
        for (const pt of poly) coordList.push(pt);
      }
    }
    totalDistanceKm += seg.distanceKm;
    if (seg.durationMinutes !== null) {
      totalDurationMinutes += seg.durationMinutes;
      hasDuration = true;
    }
    roadBuckets.push(seg.roads);
    for (const leg of seg.legs) {
      allLegs.push({ ...leg, index: allLegs.length });
    }
    if (seg.matchedPointsRatio !== undefined) {
      ratioSum += seg.matchedPointsRatio;
      ratioCount += 1;
    }
  }

  const crossIslandJumpCount = Math.max(0, groups.length - 1);
  const roads = mergeRoadsList(roadBuckets);
  const finalSource: RouteResolutionSource = anyMatch
    ? 'osrm_match'
    : anyRoute
      ? 'osrm_route'
      : 'straight';

  const islandCountLabel = `${groups.length} segmen pulau terpisah`;
  const primaryRouteLabel =
    finalSource === 'straight'
      ? `Garis lurus (${islandCountLabel})`
      : roads.length > 0
        ? `${buildPrimaryRouteLabel(roads)} · ${islandCountLabel}`
        : islandCountLabel;

  return {
    coordinates: coordList.length >= 2 ? coordList : allCoords,
    routeSegments,
    crossIslandJumpCount,
    distanceKm: Number(totalDistanceKm.toFixed(2)),
    durationMinutes: hasDuration ? Number(totalDurationMinutes.toFixed(1)) : null,
    source: resolvedSegments.length === 0 ? preferredSource : finalSource,
    roads,
    primaryRouteLabel,
    legs: allLegs,
    matchedPointsRatio:
      finalSource === 'osrm_match' && ratioCount > 0
        ? Number((ratioSum / ratioCount).toFixed(2))
        : undefined,
  };
}

/**
 * Menghitung rute jalan sebenarnya (via OSRM /route/v1/driving) antar titik kunjungan berurutan.
 * Titik lintas pulau otomatis dipisah per pulau tanpa menarik garis menyeberangi laut.
 * Selalu fallback ke garis lurus yang diberi label jelas jika API tidak dapat dijangkau.
 */
export async function fetchRoadRouteForWaypoints(
  rawWaypoints: readonly RouteWaypoint[],
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    useCache?: boolean;
    timeoutMs?: number;
    maxSameIslandJumpKm?: number;
  },
): Promise<ResolvedSalesRoute> {
  const waypoints = rawWaypoints.filter((w) =>
    isValidLatitudeLongitude(w.latitude, w.longitude),
  );
  if (waypoints.length < 2) {
    return {
      coordinates: waypoints.map((w) => [w.latitude, w.longitude]),
      routeSegments: [],
      crossIslandJumpCount: 0,
      distanceKm: 0,
      durationMinutes: 0,
      source: 'osrm_route',
      roads: [],
      primaryRouteLabel: 'Minimal 2 titik untuk membentuk rute',
      legs: [],
    };
  }

  const useCache = options?.useCache ?? true;
  const cacheKey = makeCacheKey('route', waypoints);
  if (useCache && routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey)!;
  }

  const groups = splitWaypointsByIslandOrJump(
    waypoints,
    options?.maxSameIslandJumpKm ?? DEFAULT_MAX_SAME_ISLAND_JUMP_KM,
  );
  if (groups.length === 1) {
    const single = await fetchSingleSegmentRoadRoute(groups[0]!, options);
    if (useCache && single.source !== 'straight') {
      routeCache.set(cacheKey, single);
    }
    return single;
  }

  const resolvedSegments: ResolvedSalesRoute[] = [];
  for (const group of groups) {
    if (group.length < 2) continue;
    const segResult = await fetchSingleSegmentRoadRoute(group, options);
    resolvedSegments.push(segResult);
  }

  const merged = mergeResolvedIslandSegments(groups, resolvedSegments, 'osrm_route');
  if (useCache && merged.source !== 'straight') {
    routeCache.set(cacheKey, merged);
  }
  return merged;
}

async function matchSingleSegmentTrailToRoads(
  simplified: readonly RouteWaypoint[],
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    useCache?: boolean;
    timeoutMs?: number;
  },
): Promise<ResolvedSalesRoute> {
  if (simplified.length < 2) {
    return {
      coordinates: simplified.map((p) => [p.latitude, p.longitude]),
      routeSegments: [],
      crossIslandJumpCount: 0,
      distanceKm: 0,
      durationMinutes: 0,
      source: 'osrm_match',
      roads: [],
      primaryRouteLabel: 'Minimal 2 titik GPS untuk mendeteksi rute',
      legs: [],
    };
  }

  const useCache = options?.useCache ?? true;
  const cacheKey = makeCacheKey('match-seg', simplified);
  if (useCache && routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey)!;
  }

  // Untuk titik yang sedikit atau terlalu jarang (jarak rata-rata > 600 m),
  // langsung gunakan /route/v1/driving agar mengikuti jalan raya tanpa gagal NoMatch/400.
  const segmentDistancesMeters: number[] = [];
  for (let i = 1; i < simplified.length; i += 1) {
    segmentDistancesMeters.push(
      haversineDistanceKm(
        simplified[i - 1]!.latitude,
        simplified[i - 1]!.longitude,
        simplified[i]!.latitude,
        simplified[i]!.longitude,
      ) * 1000,
    );
  }
  const sortedDists = [...segmentDistancesMeters].sort((a, b) => a - b);
  const medianDistMeters =
    sortedDists.length > 0 ? sortedDists[Math.floor(sortedDists.length / 2)]! : 0;

  if (simplified.length < 4 || medianDistMeters > 600) {
    const routed = await fetchSingleSegmentRoadRoute(simplified, options);
    if (useCache && routed.source !== 'straight') {
      routeCache.set(cacheKey, routed);
    }
    return routed;
  }

  const fetcher = options?.fetchImpl ?? fetch;
  const chunks = buildChunkedIndices(simplified.length, MAX_WAYPOINTS_PER_REQUEST);

  const combinedCoords: Array<[number, number]> = [];
  const roadBuckets: DetectedRoadSegment[][] = [];
  const allLegs: RouteLegDetail[] = [];
  let totalDistanceKm = 0;
  let totalDurationMinutes = 0;
  let hasDuration = false;
  let matchedCount = 0;
  let totalTracepoints = 0;
  let anyMatchSucceeded = false;
  let anyRouteSucceeded = false;

  for (const chunk of chunks) {
    const chunkPoints = chunk.map((idx) => simplified[idx]!);
    const coordParam = chunkPoints
      .map((p) => `${p.longitude.toFixed(6)},${p.latitude.toFixed(6)}`)
      .join(';');
    const radiusParam = chunkPoints.map(() => '45').join(';');

    const params = new URLSearchParams({
      overview: 'full',
      geometries: 'geojson',
      steps: 'true',
      gaps: 'ignore',
      tidy: 'true',
      radiuses: radiusParam,
    });

    const url = `${OSRM_BASE_URL}/match/v1/driving/${coordParam}?${params.toString()}`;
    const { signal, cleanup } = combineSignalWithTimeout(
      options?.signal,
      options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );

    try {
      const response = await fetcher(url, { signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as OsrmMatchResponse;
      const matchings = data.matchings ?? [];
      if (data.code !== 'Ok' || matchings.length === 0) {
        throw new Error('NoMatch');
      }

      const tracepoints = data.tracepoints ?? [];
      totalTracepoints += tracepoints.length || chunkPoints.length;
      matchedCount += tracepoints.filter((tp) => tp !== null && tp !== undefined).length;

      anyMatchSucceeded = true;
      for (const m of matchings) {
        const coords = m.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          appendCoordsWithoutDup(
            combinedCoords,
            coords.map(([lng, lat]) => [lat, lng] as [number, number]),
          );
        }
        if (typeof m.distance === 'number' && Number.isFinite(m.distance)) {
          totalDistanceKm += m.distance / 1000;
        }
        if (typeof m.duration === 'number' && Number.isFinite(m.duration)) {
          totalDurationMinutes += m.duration / 60;
          hasDuration = true;
        }
        if (Array.isArray(m.legs) && m.legs.length > 0) {
          const mRoads = extractRoadsFromOsrmSteps(m.legs);
          roadBuckets.push(mRoads);
        }
      }

      let legCursor = 0;
      for (const m of matchings) {
        for (const rawLeg of m.legs ?? []) {
          const fromPt = chunkPoints[Math.min(legCursor, chunkPoints.length - 1)]!;
          const toPt = chunkPoints[Math.min(legCursor + 1, chunkPoints.length - 1)]!;
          legCursor += 1;
          const legRoads = extractRoadsFromOsrmSteps([rawLeg], { maxItems: 6 });
          const legCoords = buildLegCoordinatesFromStepsOrFallback(
            rawLeg as OsrmLegLike & {
              steps?: Array<
                OsrmStepLike & { geometry?: { coordinates?: Array<[number, number]> } }
              >;
            },
            fromPt,
            toPt,
          );
          allLegs.push({
            index: allLegs.length,
            fromLabel: fromPt.label || `Titik ${legCursor}`,
            toLabel: toPt.label || `Titik ${legCursor + 1}`,
            distanceKm: Number(((rawLeg.distance ?? 0) / 1000).toFixed(2)),
            durationMinutes:
              typeof rawLeg.duration === 'number'
                ? Number((rawLeg.duration / 60).toFixed(1))
                : null,
            source: 'osrm_match',
            coordinates: legCoords,
            roads: legRoads,
            primaryRouteLabel: buildPrimaryRouteLabel(legRoads),
          });
        }
      }
    } catch {
      const routed = await fetchSingleSegmentRoadRoute(chunkPoints, {
        ...options,
        useCache: false,
      });
      if (routed.source !== 'straight') {
        anyRouteSucceeded = true;
      }
      if (chunks.length === 1 && routed.source !== 'straight') {
        const result: ResolvedSalesRoute = {
          ...routed,
          routeSegments: routed.coordinates.length >= 2 ? [routed.coordinates] : [],
          crossIslandJumpCount: 0,
          matchedPointsRatio: undefined,
        };
        if (useCache) routeCache.set(cacheKey, result);
        return result;
      }
      appendCoordsWithoutDup(combinedCoords, routed.coordinates);
      totalDistanceKm += routed.distanceKm;
      if (routed.durationMinutes !== null) {
        totalDurationMinutes += routed.durationMinutes;
        hasDuration = true;
      }
      roadBuckets.push(routed.roads);
      for (const leg of routed.legs) {
        allLegs.push({ ...leg, index: allLegs.length });
      }
    } finally {
      cleanup();
    }
  }

  const ratio =
    totalTracepoints > 0 ? Math.min(1, matchedCount / totalTracepoints) : undefined;

  if (combinedCoords.length < 2) {
    const routed = await fetchSingleSegmentRoadRoute(simplified, options);
    if (useCache && routed.source !== 'straight') {
      routeCache.set(cacheKey, routed);
    }
    return routed;
  }

  const finalSource: RouteResolutionSource = anyMatchSucceeded
    ? 'osrm_match'
    : anyRouteSucceeded
      ? 'osrm_route'
      : 'straight';

  const roads = mergeRoadsList(roadBuckets);
  const result: ResolvedSalesRoute = {
    coordinates: combinedCoords,
    routeSegments: [combinedCoords],
    crossIslandJumpCount: 0,
    distanceKm: Number(totalDistanceKm.toFixed(2)),
    durationMinutes: hasDuration ? Number(totalDurationMinutes.toFixed(1)) : null,
    source: finalSource,
    roads,
    primaryRouteLabel:
      finalSource === 'straight'
        ? 'Garis lurus (koneksi layanan peta tidak tersedia)'
        : buildPrimaryRouteLabel(roads),
    legs: allLegs,
    matchedPointsRatio:
      finalSource === 'osrm_match' && ratio !== undefined
        ? Number(ratio.toFixed(2))
        : undefined,
  };

  if (useCache && finalSource !== 'straight') {
    routeCache.set(cacheKey, result);
  }
  return result;
}

/**
 * Menyesuaikan jejak GPS rekaman (Sales Route) ke jaringan jalan sebenarnya menggunakan
 * OSRM Map Matching (/match/v1/driving/). Titik lintas pulau otomatis diputus per pulau
 * sehingga garis rute dimulai ulang di pulau tujuan tanpa menyeberangi laut.
 */
export async function matchGpsTrailToRoads(
  rawPoints: readonly RouteWaypoint[],
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    useCache?: boolean;
    timeoutMs?: number;
    maxSameIslandJumpKm?: number;
  },
): Promise<ResolvedSalesRoute> {
  const simplified = simplifyTrailPoints(rawPoints, 20);
  if (simplified.length < 2) {
    return {
      coordinates: simplified.map((p) => [p.latitude, p.longitude]),
      routeSegments: [],
      crossIslandJumpCount: 0,
      distanceKm: 0,
      durationMinutes: 0,
      source: 'osrm_match',
      roads: [],
      primaryRouteLabel: 'Minimal 2 titik GPS untuk mendeteksi rute',
      legs: [],
    };
  }

  const useCache = options?.useCache ?? true;
  const cacheKey = makeCacheKey('match', simplified);
  if (useCache && routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey)!;
  }

  const groups = splitWaypointsByIslandOrJump(
    simplified,
    options?.maxSameIslandJumpKm ?? DEFAULT_MAX_SAME_ISLAND_JUMP_KM,
  );
  if (groups.length === 1) {
    const single = await matchSingleSegmentTrailToRoads(groups[0]!, options);
    if (useCache && single.source !== 'straight') {
      routeCache.set(cacheKey, single);
    }
    return single;
  }

  const resolvedSegments: ResolvedSalesRoute[] = [];
  for (const group of groups) {
    if (group.length < 2) continue;
    const segResult = await matchSingleSegmentTrailToRoads(group, options);
    resolvedSegments.push(segResult);
  }

  const merged = mergeResolvedIslandSegments(groups, resolvedSegments, 'osrm_match');
  if (useCache && merged.source !== 'straight') {
    routeCache.set(cacheKey, merged);
  }
  return merged;
}

export interface DirectionArrowPoint {
  latitude: number;
  longitude: number;
  bearingDeg: number;
}

/**
 * Mengambil beberapa titik panah arah perjalanan yang merata di sepanjang polyline rute
 * sehingga arah gerak sales (Mulai -> Akhir) terbaca jelas pada peta.
 */
export function sampleDirectionArrows(
  coords: ReadonlyArray<[number, number]>,
  maxArrows = 6,
): DirectionArrowPoint[] {
  if (coords.length < 3 || maxArrows <= 0) return [];
  const cumulative: number[] = [0];
  let totalKm = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    totalKm += haversineDistanceKm(prev[0], prev[1], curr[0], curr[1]);
    cumulative.push(totalKm);
  }
  if (totalKm < 0.25) return [];

  const desiredCount = Math.min(maxArrows, Math.max(1, Math.floor(totalKm / 0.8)));
  const results: DirectionArrowPoint[] = [];

  for (let k = 1; k <= desiredCount; k += 1) {
    const targetDist = (totalKm * k) / (desiredCount + 1);
    let segIdx = 1;
    while (segIdx < cumulative.length - 1 && cumulative[segIdx]! < targetDist) {
      segIdx += 1;
    }
    const p1 = coords[Math.max(0, segIdx - 1)]!;
    const p2 = coords[segIdx]!;
    const dPrev = cumulative[Math.max(0, segIdx - 1)]!;
    const dCurr = cumulative[segIdx]!;
    const t = dCurr > dPrev ? (targetDist - dPrev) / (dCurr - dPrev) : 0.5;
    const lat = p1[0] + (p2[0] - p1[0]) * t;
    const lng = p1[1] + (p2[1] - p1[1]) * t;

    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const toDeg = (rad: number) => (rad * 180) / Math.PI;
    const dLng = toRad(p2[1] - p1[1]);
    const y = Math.sin(dLng) * Math.cos(toRad(p2[0]));
    const x =
      Math.cos(toRad(p1[0])) * Math.sin(toRad(p2[0])) -
      Math.sin(toRad(p1[0])) * Math.cos(toRad(p2[0])) * Math.cos(dLng);
    const bearingDeg = (toDeg(Math.atan2(y, x)) + 360) % 360;

    results.push({ latitude: lat, longitude: lng, bearingDeg });
  }
  return results;
}

export interface SliceRouteSegmentOptions {
  /** Jarak maksimum snap dari titik GPS ke polyline rute agar dianggap cocok (default: 0.5 km). */
  maxSnapDistanceKm?: number;
  /** Perkiraan posisi relatif titik awal (0..1) sepanjang rute untuk disambiguasi jalan pulang-pergi. */
  startProgressHint?: number;
  /** Perkiraan posisi relatif titik akhir (0..1) sepanjang rute. */
  endProgressHint?: number;
  /** Koordinat cadangan bila polyline rute belum tersedia atau terlalu jauh. */
  fallbackCoords?: ReadonlyArray<[number, number]>;
}

interface PolylineProjection {
  segIndex: number;
  t: number;
  progressKm: number;
  point: [number, number];
  distKm: number;
}

function projectPointToPolyline(
  routeCoords: ReadonlyArray<[number, number]>,
  cumulativeKm: readonly number[],
  totalKm: number,
  target: [number, number],
  options: {
    minProgressKm?: number;
    progressHint?: number;
    maxSnapDistanceKm: number;
  },
): PolylineProjection | null {
  const minProgressKm = options.minProgressKm ?? 0;
  const hintKm =
    options.progressHint !== undefined && Number.isFinite(options.progressHint) && totalKm > 0
      ? Math.max(0, Math.min(1, options.progressHint)) * totalKm
      : null;

  let best: PolylineProjection | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < routeCoords.length - 1; i += 1) {
    const a = routeCoords[i]!;
    const b = routeCoords[i + 1]!;
    const segStartKm = cumulativeKm[i]!;
    const segLenKm = cumulativeKm[i + 1]! - segStartKm;
    if (segStartKm + segLenKm < minProgressKm) continue;

    // Proyeksi lokal dengan koreksi cos(latitude) agar akurat pada lintang Indonesia
    const midLatRad = (((a[0] + b[0]) * 0.5) * Math.PI) / 180;
    const cosLat = Math.max(0.2, Math.cos(midLatRad));
    const abX = (b[1] - a[1]) * cosLat;
    const abY = b[0] - a[0];
    const abLenSq = abX * abX + abY * abY;
    let t =
      abLenSq > 0
        ? ((target[1] - a[1]) * cosLat * abX + (target[0] - a[0]) * abY) / abLenSq
        : 0;
    t = Math.max(0, Math.min(1, t));

    // Jika segmen melewati minProgressKm, jepit t agar hasil >= minProgressKm
    if (segLenKm > 0 && segStartKm + t * segLenKm < minProgressKm) {
      t = Math.max(0, Math.min(1, (minProgressKm - segStartKm) / segLenKm));
    }

    const projLat = a[0] + (b[0] - a[0]) * t;
    const projLon = a[1] + (b[1] - a[1]) * t;
    const distKm = haversineDistanceKm(target[0], target[1], projLat, projLon);
    if (distKm > options.maxSnapDistanceKm) continue;

    const progressKm = segStartKm + t * segLenKm;
    const hintPenalty =
      hintKm !== null && totalKm > 0 ? (Math.abs(progressKm - hintKm) / totalKm) * 0.25 : 0;
    const score = distKm + hintPenalty;

    if (score < bestScore) {
      bestScore = score;
      best = {
        segIndex: i,
        t,
        progressKm,
        point: [projLat, projLon],
        distKm,
      };
    }
  }

  return best;
}

/**
 * Memotong bagian polyline rute jalan (hasil OSRM Match / Route) antara titik awal dan akhir
 * segmen bergerak lambat / macet sehingga garis merah mengikuti lekuk jalan sebenarnya,
 * bukan garis lurus antar breadcrumb GPS.
 */
export function sliceRouteSegmentOnPolyline(
  routeCoords: ReadonlyArray<[number, number]>,
  start: [number, number],
  end: [number, number],
  options?: SliceRouteSegmentOptions,
): Array<[number, number]> {
  const fallback: Array<[number, number]> =
    options?.fallbackCoords && options.fallbackCoords.length >= 2
      ? options.fallbackCoords.map((p): [number, number] => [p[0], p[1]])
      : [
          [start[0], start[1]],
          [end[0], end[1]],
        ];

  if (routeCoords.length < 2) return fallback;

  const cumulativeKm: number[] = [0];
  let totalKm = 0;
  for (let i = 1; i < routeCoords.length; i += 1) {
    const prev = routeCoords[i - 1]!;
    const curr = routeCoords[i]!;
    totalKm += haversineDistanceKm(prev[0], prev[1], curr[0], curr[1]);
    cumulativeKm.push(totalKm);
  }
  if (totalKm <= 0) return fallback;

  const maxSnapDistanceKm = Math.max(0.05, options?.maxSnapDistanceKm ?? 0.5);

  const startProj = projectPointToPolyline(routeCoords, cumulativeKm, totalKm, start, {
    progressHint: options?.startProgressHint,
    maxSnapDistanceKm,
  });
  if (!startProj) return fallback;

  const endProj = projectPointToPolyline(routeCoords, cumulativeKm, totalKm, end, {
    minProgressKm: startProj.progressKm,
    progressHint: options?.endProgressHint,
    maxSnapDistanceKm,
  });
  if (!endProj || endProj.progressKm <= startProj.progressKm + 0.001) {
    return fallback;
  }

  const sliced: Array<[number, number]> = [startProj.point];
  for (let i = startProj.segIndex + 1; i <= endProj.segIndex; i += 1) {
    const vertex = routeCoords[i]!;
    const prev = sliced[sliced.length - 1]!;
    if (haversineDistanceKm(prev[0], prev[1], vertex[0], vertex[1]) >= 0.001) {
      sliced.push([vertex[0], vertex[1]]);
    }
  }
  const last = sliced[sliced.length - 1]!;
  if (haversineDistanceKm(last[0], last[1], endProj.point[0], endProj.point[1]) >= 0.001) {
    sliced.push(endProj.point);
  }

  return sliced.length >= 2 ? sliced : fallback;
}


