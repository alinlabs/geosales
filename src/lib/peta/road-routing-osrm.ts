import { haversineDistanceKm, isValidLatitudeLongitude } from '@/services/sales-logic';
import {
  buildChunkedIndices,
  buildPrimaryRouteLabel,
  buildStraightRouteForWaypoints,
  DEFAULT_MAX_SAME_ISLAND_JUMP_KM,
  extractRoadsFromOsrmSteps,
  MAX_WAYPOINTS_PER_REQUEST,
  simplifyTrailPoints,
  splitWaypointsByIslandOrJump,
  type DetectedRoadSegment,
  type OsrmLegLike,
  type OsrmStepLike,
  type ResolvedSalesRoute,
  type RouteLegDetail,
  type RouteResolutionSource,
  type RouteWaypoint,
} from './road-routing-types.ts';

const OSRM_BASE_URL = 'https://router.project-osrm.org';
const DEFAULT_TIMEOUT_MS = 9000;

const routeCache = new Map<string, ResolvedSalesRoute>();

export function clearRoadRouteCache(): void {
  routeCache.clear();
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
