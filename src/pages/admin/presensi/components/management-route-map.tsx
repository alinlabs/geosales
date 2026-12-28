import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type LType from 'leaflet';
import { MapControlsOverlay } from '@/components/shared/map-controls-overlay';
import {
  INDONESIA_MAP_BOUNDS,
  MAP_MAX_ZOOM,
  MAP_TILE_MAX_NATIVE_ZOOM,
  MAP_ZOOM_DELTA,
  MAP_ZOOM_SNAP,
} from '@/lib/peta/map-bounds';
import { attachPinchZoomListeners } from '@/lib/peta/map-gesture';
import {
  buildStraightRouteForWaypoints,
  DEFAULT_MAP_TILE_MODE,
  MAP_TILE_URLS,
  matchGpsTrailToRoads,
  ROUTE_SOURCE_LABELS,
  sampleDirectionArrows,
  sliceRouteSegmentOnPolyline,
  splitWaypointsByIslandOrJump,
  type DetectedRoadSegment,
  type MapTileMode,
  type ResolvedSalesRoute,
  type RouteLegDetail,
  type RouteLineMode,
  type RouteWaypoint,
} from '@/lib/peta/road-routing';
import {
  formatDurasiKerja,
  haversineDistanceKm,
  isValidLatitudeLongitude,
  ROUTE_STOP_STATUS_LABELS,
  type AnalyzedRouteStopRecord,
  type RouteStopRecord,
  type TrafficSegmentRecord,
} from '@/services/sales-logic';
import type {
  SalesGpsPointRecord,
  SalesVisitRecord,
} from '@/types/blueprint';

export interface ManagementRouteMapProps {
  trailPoints: readonly SalesGpsPointRecord[];
  stops: ReadonlyArray<RouteStopRecord | AnalyzedRouteStopRecord>;
  plannedVisits: readonly SalesVisitRecord[];
  trafficSegments?: readonly TrafficSegmentRecord[];
  radiusMeters: number;
  highlightedLegIndex?: number | null;
  focusedLocation?: { lat: number; lon: number; label?: string; token: number } | null;
  routeLineMode?: RouteLineMode;
  onChangeRouteLineMode?: (mode: RouteLineMode) => void;
  onRouteResolved?: (route: ResolvedSalesRoute | null, loading: boolean) => void;
}

import { renderManagementRouteOverlays } from './management-route-map-draw';
import {
  buildArrowIcon,
  escapeHtml,
  findNearestStopLabel,
  formatTimeWib,
  ManagementRouteMapModeToggle,
  ManagementRouteMapStatusBar,
} from './management-route-map-parts';
export function ManagementRouteMap({
  trailPoints,
  stops,
  plannedVisits,
  trafficSegments = [],
  radiusMeters,
  highlightedLegIndex = null,
  focusedLocation = null,
  routeLineMode,
  onChangeRouteLineMode,
  onRouteResolved,
}: ManagementRouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const tileLayerRef = useRef<LType.TileLayer | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const onRouteResolvedRef = useRef(onRouteResolved);
  onRouteResolvedRef.current = onRouteResolved;

  const [mapReady, setMapReady] = useState(false);
  const [isFullView, setIsFullView] = useState(false);
  const [tileMode, setTileMode] = useState<MapTileMode>(DEFAULT_MAP_TILE_MODE);
  const tileModeRef = useRef<MapTileMode>(DEFAULT_MAP_TILE_MODE);
  tileModeRef.current = tileMode;
  const [internalLineMode, setInternalLineMode] = useState<RouteLineMode>('road');
  const activeLineMode: RouteLineMode = routeLineMode ?? internalLineMode;
  const handleSelectLineMode = useCallback(
    (nextMode: RouteLineMode) => {
      if (routeLineMode === undefined) {
        setInternalLineMode(nextMode);
      }
      onChangeRouteLineMode?.(nextMode);
    },
    [routeLineMode, onChangeRouteLineMode],
  );
  const [zoomState, setZoomState] = useState({
    zoom: 12,
    minZoom: 4,
    maxZoom: MAP_MAX_ZOOM,
  });
  const [resolvedRoute, setResolvedRoute] = useState<ResolvedSalesRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const syncZoomState = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    setZoomState({
      zoom: map.getZoom(),
      minZoom: map.getMinZoom(),
      maxZoom: map.getMaxZoom(),
    });
  }, []);

  const sortedTrail = useMemo(
    () =>
      [...trailPoints]
        .filter((p) => isValidLatitudeLongitude(p.latitude, p.longitude))
        .sort((a, b) => a.timestampIso.localeCompare(b.timestampIso)),
    [trailPoints],
  );

  // Kelompokkan jejak per akun sales agar mode "Semua Sales" tidak pernah
  // menggambar garis penghubung antar-sales maupun lintas pulau.
  const trailsByUser = useMemo(() => {
    const map = new Map<string, SalesGpsPointRecord[]>();
    for (const pt of sortedTrail) {
      const bucket = map.get(pt.userId);
      if (bucket) {
        bucket.push(pt);
      } else {
        map.set(pt.userId, [pt]);
      }
    }
    const colors = ['#1e3a8a', '#0f766e', '#b45309', '#7c3aed', '#be123c', '#0369a1'];
    return Array.from(map.entries()).map(([userId, points], idx) => {
      const sorted = points.sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));
      return {
        userId,
        userNama: sorted[0]?.userNama || 'Sales',
        points: sorted,
        color: colors[idx % colors.length]!,
      };
    });
  }, [sortedTrail]);

  // Kunci stabil agar re-render tidak memicu fetch ulang rute jalan
  const trailSignature = useMemo(
    () =>
      `${activeLineMode}::` +
      trailsByUser
        .map(
          (g) =>
            `${g.userId}=[${g.points
              .map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)},${p.timestampIso}`)
              .join('|')}]`,
        )
        .join(';'),
    [activeLineMode, trailsByUser],
  );

  const stopsRef = useRef(stops);
  stopsRef.current = stops;

  // Hitung rute jalan sebenarnya atau garis lurus eksplisit (selalu terpisah per sales & per pulau)
  useEffect(() => {
    const groupsWithRoute = trailsByUser.filter((g) => g.points.length >= 2);
    if (groupsWithRoute.length === 0) {
      setResolvedRoute(null);
      setRouteLoading(false);
      onRouteResolvedRef.current?.(null, false);
      return;
    }

    const buildWaypointsForGroup = (pts: readonly SalesGpsPointRecord[]): RouteWaypoint[] =>
      pts.map((pt, idx) => {
        const stopLabel = findNearestStopLabel(pt.latitude, pt.longitude, stopsRef.current);
        return {
          latitude: pt.latitude,
          longitude: pt.longitude,
          timestampIso: pt.timestampIso,
          label:
            stopLabel ??
            `${formatTimeWib(pt.timestampIso)} WIB${idx === 0 ? ' (Mulai)' : idx === pts.length - 1 ? ' (Akhir)' : ''}`,
        };
      });

    const combineUserRoutes = (results: readonly ResolvedSalesRoute[]): ResolvedSalesRoute => {
      if (results.length === 1) return results[0]!;
      const allCoords: Array<[number, number]> = [];
      const routeSegments: Array<Array<[number, number]>> = [];
      const allLegs: RouteLegDetail[] = [];
      const roadMap = new Map<string, DetectedRoadSegment>();
      let totalDistKm = 0;
      let totalDurMin = 0;
      let hasDuration = false;
      let crossIslandJumpCount = 0;
      let anyMatch = false;
      let anyRoute = false;

      for (const res of results) {
        if (res.source === 'osrm_match') anyMatch = true;
        if (res.source === 'osrm_route') anyRoute = true;
        crossIslandJumpCount += res.crossIslandJumpCount ?? 0;
        const polys =
          res.routeSegments && res.routeSegments.length > 0
            ? res.routeSegments
            : res.coordinates.length >= 2
              ? [res.coordinates]
              : [];
        for (const poly of polys) {
          if (poly.length >= 2) {
            routeSegments.push(poly);
            for (const pt of poly) allCoords.push(pt);
          }
        }
        totalDistKm += res.distanceKm;
        if (res.durationMinutes !== null) {
          totalDurMin += res.durationMinutes;
          hasDuration = true;
        }
        for (const road of res.roads) {
          const key = `${road.name.toLowerCase()}|${(road.ref ?? '').toLowerCase()}`;
          const prev = roadMap.get(key);
          if (prev) {
            prev.distanceKm += road.distanceKm;
            prev.durationMinutes += road.durationMinutes;
          } else {
            roadMap.set(key, { ...road });
          }
        }
        for (const leg of res.legs) {
          allLegs.push({ ...leg, index: allLegs.length });
        }
      }
      // Antar sales berbeda tetap dihitung sebagai segmen terpisah agar tidak dihubungkan
      const totalCrossBreaks =
        crossIslandJumpCount + Math.max(0, routeSegments.length - 1 > 0 && results.length > 1 ? results.length - 1 : 0);

      const finalSource = anyMatch
        ? 'osrm_match'
        : anyRoute
          ? 'osrm_route'
          : 'straight';
      const mergedRoads = Array.from(roadMap.values())
        .sort((a, b) => b.distanceKm - a.distanceKm)
        .slice(0, 12)
        .map((item) => ({
          ...item,
          distanceKm: Number(item.distanceKm.toFixed(2)),
          durationMinutes: Number(item.durationMinutes.toFixed(1)),
        }));
      return {
        coordinates: allCoords,
        routeSegments,
        crossIslandJumpCount: totalCrossBreaks,
        distanceKm: Number(totalDistKm.toFixed(2)),
        durationMinutes: hasDuration ? Number(totalDurMin.toFixed(1)) : null,
        source: finalSource,
        roads: mergedRoads,
        primaryRouteLabel:
          finalSource === 'straight'
            ? `Garis lurus (${results.length} sales · ${routeSegments.length} segmen terpisah)`
            : `${results.length} sales · ${routeSegments.length} segmen terpisah`,
        legs: allLegs,
      };
    };

    if (activeLineMode === 'straight') {
      const straightResults = groupsWithRoute.map((g) =>
        buildStraightRouteForWaypoints(buildWaypointsForGroup(g.points)),
      );
      const combined = combineUserRoutes(straightResults);
      setResolvedRoute(combined);
      setRouteLoading(false);
      onRouteResolvedRef.current?.(combined, false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setRouteLoading(true);
    onRouteResolvedRef.current?.(null, true);

    Promise.all(
      groupsWithRoute.map((g) =>
        matchGpsTrailToRoads(buildWaypointsForGroup(g.points), {
          signal: controller.signal,
        }),
      ),
    )
      .then((results) => {
        if (!active) return;
        const combined = combineUserRoutes(results);
        setResolvedRoute(combined);
        setRouteLoading(false);
        onRouteResolvedRef.current?.(combined, false);
      })
      .catch(() => {
        if (!active) return;
        setRouteLoading(false);
        onRouteResolvedRef.current?.(null, false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [trailSignature]);

  const applyTileLayer = useCallback((mode: MapTileMode) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    const isDark = document.documentElement.classList.contains('dark');
    const preset = MAP_TILE_URLS[mode];
    const darkTileClass =
      isDark && preset.invertDark
        ? 'invert hue-rotate-180 brightness-[0.88] contrast-[0.95] saturate-[0.7]'
        : '';
    tileLayerRef.current = L.tileLayer(isDark ? preset.dark : preset.light, {
      maxNativeZoom: Math.min(MAP_TILE_MAX_NATIVE_ZOOM, preset.maxZoom),
      maxZoom: MAP_MAX_ZOOM,
      className: darkTileClass,
    }).addTo(map);
  }, []);

  const drawOverlays = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;
    renderManagementRouteOverlays({
      L,
      map,
      group,
      sortedTrail,
      trailsByUser,
      stops,
      plannedVisits,
      trafficSegments,
      radiusMeters,
      resolvedRoute,
      highlightedLegIndex,
      activeLineMode,
      syncZoomState,
    });
  }, [sortedTrail, trailsByUser, stops, plannedVisits, trafficSegments, radiusMeters, resolvedRoute, highlightedLegIndex, activeLineMode, syncZoomState]);

  const handleFit = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    const pts: Array<[number, number]> = [];
    for (const p of sortedTrail) pts.push([p.latitude, p.longitude]);
    for (const s of stops) pts.push([s.latitude, s.longitude]);
    for (const v of plannedVisits) {
      if (isValidLatitudeLongitude(v.latitude, v.longitude)) {
        pts.push([v.latitude!, v.longitude!]);
      }
    }
    if (resolvedRoute && resolvedRoute.coordinates.length >= 2) {
      for (const c of resolvedRoute.coordinates) pts.push(c);
    }
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], animate: false });
    } else if (pts.length === 1) {
      map.setView(pts[0]!, 15, { animate: false });
    } else {
      map.fitBounds(
        L.latLngBounds(
          [INDONESIA_MAP_BOUNDS.south, INDONESIA_MAP_BOUNDS.west],
          [INDONESIA_MAP_BOUNDS.north, INDONESIA_MAP_BOUNDS.east],
        ),
        { padding: [12, 12], animate: false },
      );
    }
    syncZoomState();
  }, [sortedTrail, stops, plannedVisits, resolvedRoute, syncZoomState]);

  const handleExpandScope = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    map.fitBounds(
      L.latLngBounds(
        [INDONESIA_MAP_BOUNDS.south, INDONESIA_MAP_BOUNDS.west],
        [INDONESIA_MAP_BOUNDS.north, INDONESIA_MAP_BOUNDS.east],
      ),
      { padding: [12, 12], animate: false },
    );
    syncZoomState();
  }, [syncZoomState]);

  useEffect(() => {
    let active = true;
    import('leaflet')
      .then((mod) => {
        if (!active || !containerRef.current || mapRef.current) return;
        const L = mod.default ?? mod;
        leafletRef.current = L;
        const map = L.map(containerRef.current, {
          center: [-6.2088, 106.8456],
          zoom: 12,
          minZoom: 4,
          maxZoom: MAP_MAX_ZOOM,
          zoomSnap: MAP_ZOOM_SNAP,
          zoomDelta: MAP_ZOOM_DELTA,
          zoomControl: false,
          attributionControl: false,
          scrollWheelZoom: false,
          touchZoom: true,
          doubleClickZoom: true,
        });
        layerGroupRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;
        map.on('zoomend', syncZoomState);
        applyTileLayer(tileModeRef.current);
        drawOverlays();
        syncZoomState();
        setMapReady(true);
        window.setTimeout(() => {
          if (active && mapRef.current) {
            mapRef.current.invalidateSize();
          }
        }, 150);
      })
      .catch(() => {
        // Abaikan kegagalan impor Leaflet sementara agar tidak memicu unhandled_rejection
      });

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        layerGroupRef.current = null;
      }
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!mapReady || !el || !map || !L) return;

    return attachPinchZoomListeners({
      element: el,
      getZoom: () => map.getZoom(),
      getMinZoom: () => map.getMinZoom(),
      getMaxZoom: () => map.getMaxZoom(),
      onZoomAroundClientPoint: (point, nextZoom) => {
        const anchor = map.containerPointToLatLng(L.point(point.x, point.y));
        map.setZoomAround(anchor, nextZoom, { animate: false });
        syncZoomState();
      },
    });
  }, [mapReady, syncZoomState]);

  useEffect(() => {
    if (!isFullView) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFullView(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullView]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
      handleFit();
    }, 90);
    return () => window.clearTimeout(timer);
  }, [isFullView, mapReady, handleFit]);

  useEffect(() => {
    if (!mapReady) return;
    applyTileLayer(tileMode);
  }, [mapReady, tileMode, applyTileLayer]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      applyTileLayer(tileModeRef.current);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, [applyTileLayer]);

  useEffect(() => {
    drawOverlays();
  }, [drawOverlays]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !focusedLocation) return;
    if (!isValidLatitudeLongitude(focusedLocation.lat, focusedLocation.lon)) return;
    map.setView([focusedLocation.lat, focusedLocation.lon], Math.max(map.getZoom(), 17), {
      animate: true,
    });
    syncZoomState();
  }, [mapReady, focusedLocation, syncZoomState]);

  return (
    <div
      data-map-root="true"
      data-full-view={isFullView ? 'true' : 'false'}
      className={
        isFullView
          ? 'fixed inset-0 z-[1100] !m-0 h-dvh w-screen overflow-hidden bg-[var(--warna-permukaan-sekunder)]'
          : 'relative isolate z-0 overflow-hidden rounded-xl border border-[var(--warna-border)] bg-[var(--warna-latar)] aspect-[4/3] w-full sm:aspect-auto sm:h-[420px]'
      }
    >
      <div
        ref={containerRef}
        data-zoom={zoomState.zoom.toFixed(2)}
        data-min-zoom={zoomState.minZoom.toFixed(2)}
        className="h-full w-full touch-none"
        aria-label="Peta rekam jejak Sales Route mengikuti jalan sebenarnya untuk Manajemen"
      />

      <MapControlsOverlay
        mapReady={mapReady}
        isFullView={isFullView}
        onToggleFullView={() => setIsFullView((prev) => !prev)}
        onZoomIn={() => mapRef.current?.zoomIn(MAP_ZOOM_DELTA)}
        onZoomOut={() => mapRef.current?.zoomOut(MAP_ZOOM_DELTA)}
        canZoomIn={mapReady && zoomState.zoom < zoomState.maxZoom - 0.05}
        canZoomOut={mapReady && zoomState.zoom > zoomState.minZoom + 0.05}
        onFit={handleFit}
        onExpandScope={handleExpandScope}
        tileMode={tileMode}
        onChangeTileMode={setTileMode}
        testIdPrefix="route-map"
        fitTitle="Fit rute & titik singgah"
        expandScopeTitle="Perluas cakupan peta (Indonesia)"
      />

      <ManagementRouteMapModeToggle
        activeLineMode={activeLineMode}
        onSelectLineMode={handleSelectLineMode}
      />
      <ManagementRouteMapStatusBar
        routeLoading={routeLoading}
        resolvedRoute={resolvedRoute}
        activeLineMode={activeLineMode}
      />
    </div>
  );
}
