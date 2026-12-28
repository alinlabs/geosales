import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type LType from 'leaflet';
import { Loader2 } from 'lucide-react';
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
  fetchRoadRouteForWaypoints,
  formatDurationId,
  MAP_TILE_URLS,
  ROUTE_SOURCE_LABELS,
  sampleDirectionArrows,
  splitWaypointsByIslandOrJump,
  type MapTileMode,
  type ResolvedSalesRoute,
  type RouteLineMode,
  type RouteWaypoint,
} from '@/lib/peta/road-routing';
import { formatDistanceId, isValidLatitudeLongitude } from '@/services/sales-logic';
import type { SalesVisitRecord } from '@/types/blueprint';

export interface SalesRouteMapProps {
  visits: readonly SalesVisitRecord[];
  currentLocation?: { lat: number; lon: number } | null;
  highlightedLegIndex?: number | null;
  routeLineMode?: RouteLineMode;
  onChangeRouteLineMode?: (mode: RouteLineMode) => void;
  onRouteResolved?: (route: ResolvedSalesRoute | null, loading: boolean) => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildArrowIcon(L: typeof LType, bearingDeg: number, color: string): LType.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<div style="width:18px;height:18px;display:flex;align-items:center;justify-content:center;transform:rotate(${Math.round(bearingDeg)}deg);pointer-events:none;">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 2L13 12L8 9.5L3 12L8 2Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round"/>
      </svg>
    </div>`,
  });
}

export function SalesRouteMap({
  visits,
  currentLocation,
  highlightedLegIndex = null,
  routeLineMode,
  onChangeRouteLineMode,
  onRouteResolved,
}: SalesRouteMapProps) {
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
    zoom: 11,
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

  const validVisits = useMemo(
    () =>
      visits
        .filter((v) => isValidLatitudeLongitude(v.latitude, v.longitude))
        .sort((a, b) => a.urutan - b.urutan),
    [visits],
  );

  const waypoints = useMemo<RouteWaypoint[]>(() => {
    const list: RouteWaypoint[] = [];
    if (
      currentLocation &&
      isValidLatitudeLongitude(currentLocation.lat, currentLocation.lon)
    ) {
      list.push({
        latitude: currentLocation.lat,
        longitude: currentLocation.lon,
        label: 'Posisi Anda',
      });
    }
    for (const v of validVisits) {
      list.push({
        latitude: v.latitude!,
        longitude: v.longitude!,
        label: `#${v.urutan} ${v.klienNama}`,
      });
    }
    return list;
  }, [currentLocation, validVisits]);

  const routeSignature = useMemo(
    () =>
      `${activeLineMode}::` +
      waypoints
        .map((w) => `${w.latitude.toFixed(5)},${w.longitude.toFixed(5)},${w.label ?? ''}`)
        .join('|'),
    [activeLineMode, waypoints],
  );

  useEffect(() => {
    if (waypoints.length < 2) {
      setResolvedRoute(null);
      setRouteLoading(false);
      onRouteResolvedRef.current?.(null, false);
      return;
    }

    if (activeLineMode === 'straight') {
      const straight = buildStraightRouteForWaypoints(waypoints);
      setResolvedRoute(straight);
      setRouteLoading(false);
      onRouteResolvedRef.current?.(straight, false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setRouteLoading(true);
    onRouteResolvedRef.current?.(null, true);

    fetchRoadRouteForWaypoints(waypoints, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setResolvedRoute(result);
        setRouteLoading(false);
        onRouteResolvedRef.current?.(result, false);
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
  }, [routeSignature]);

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
    group.clearLayers();

    const latLngs: Array<[number, number]> = waypoints.map((w) => [
      w.latitude,
      w.longitude,
    ]);

    const fallbackSegments: Array<Array<[number, number]>> = splitWaypointsByIslandOrJump(
      waypoints,
    )
      .filter((g) => g.length >= 2)
      .map((g) => g.map((w) => [w.latitude, w.longitude] as [number, number]));

    const displaySegments: Array<Array<[number, number]>> =
      resolvedRoute && resolvedRoute.routeSegments && resolvedRoute.routeSegments.length > 0
        ? resolvedRoute.routeSegments
        : resolvedRoute &&
            resolvedRoute.coordinates.length >= 2 &&
            (resolvedRoute.crossIslandJumpCount ?? 0) === 0
          ? [resolvedRoute.coordinates]
          : fallbackSegments;

    const isStraightMode =
      activeLineMode === 'straight' || !resolvedRoute || resolvedRoute.source === 'straight';

    // 1. Garis rute jalan sebenarnya / garis lurus (terpisah per pulau tanpa menyeberangi laut)
    if (displaySegments.length > 0) {
      for (const segCoords of displaySegments) {
        if (segCoords.length < 2) continue;
        if (!isStraightMode) {
          L.polyline(segCoords, {
            color: '#ffffff',
            weight: 7,
            opacity: 0.78,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(group);
        }

        const mainLine = L.polyline(segCoords, {
          color: isStraightMode ? '#475569' : '#b8941f',
          weight: isStraightMode ? 3 : 4.5,
          opacity: isStraightMode ? 0.82 : 0.95,
          dashArray: isStraightMode ? '8, 7' : undefined,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);

        if (resolvedRoute) {
          const splitNote =
            (resolvedRoute.crossIslandJumpCount ?? 0) > 0
              ? `<br/><span style="color:#b45309;font-weight:600;">Lintas pulau terpisah (${displaySegments.length} segmen)</span>`
              : '';
          mainLine.bindPopup(
            `<div style="font-size:12px;line-height:1.45;">
              <strong>${escapeHtml(activeLineMode === 'straight' ? 'Garis Lurus (Mode Langsung)' : ROUTE_SOURCE_LABELS[resolvedRoute.source])}</strong><br/>
              Rute: ${escapeHtml(resolvedRoute.primaryRouteLabel)}<br/>
              Jarak: <strong>${escapeHtml(formatDistanceId(resolvedRoute.distanceKm))}</strong>${
                resolvedRoute.durationMinutes !== null
                  ? ` · ~${escapeHtml(formatDurationId(resolvedRoute.durationMinutes))}`
                  : ''
              }${splitNote}
            </div>`,
          );
        }

        if (!isStraightMode) {
          const arrows = sampleDirectionArrows(segCoords, 7);
          for (const arrow of arrows) {
            L.marker([arrow.latitude, arrow.longitude], {
              icon: buildArrowIcon(L, arrow.bearingDeg, '#b8941f'),
              interactive: false,
              zIndexOffset: 250,
            }).addTo(group);
          }
        }
      }
    }

    // 1b. Sorot segmen terpilih dari rincian rute
    const activeLeg =
      highlightedLegIndex !== null && resolvedRoute?.legs[highlightedLegIndex]
        ? resolvedRoute.legs[highlightedLegIndex]
        : null;
    if (activeLeg && activeLeg.coordinates.length >= 2) {
      L.polyline(activeLeg.coordinates, {
        color: '#ffffff',
        weight: 9,
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(group);
      L.polyline(activeLeg.coordinates, {
        color: '#2563eb',
        weight: 6,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
      })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.45;">
            <strong>Segmen ${activeLeg.index + 1}: ${escapeHtml(activeLeg.fromLabel)} → ${escapeHtml(activeLeg.toLabel)}</strong><br/>
            via ${escapeHtml(activeLeg.primaryRouteLabel)}<br/>
            Jarak: <strong>${escapeHtml(formatDistanceId(activeLeg.distanceKm))}</strong>${
              activeLeg.durationMinutes !== null
                ? ` · ~${escapeHtml(formatDurationId(activeLeg.durationMinutes))}`
                : ''
            }
          </div>`,
        )
        .addTo(group);
    }

    // 2. Titik posisi pengguna saat ini
    if (
      currentLocation &&
      isValidLatitudeLongitude(currentLocation.lat, currentLocation.lon)
    ) {
      const curPoint: [number, number] = [currentLocation.lat, currentLocation.lon];
      L.circleMarker(curPoint, {
        radius: 7,
        color: '#ffffff',
        fillColor: '#0ea5e9',
        fillOpacity: 0.95,
        weight: 2.5,
      })
        .bindPopup('<strong>Posisi Anda Saat Ini</strong>')
        .addTo(group);
    }

    // 3. Pin titik kunjungan bernomor
    for (const visit of validVisits) {
      const pt: [number, number] = [visit.latitude!, visit.longitude!];
      const bg =
        visit.status === 'selesai'
          ? '#16a34a'
          : visit.status === 'check_in'
            ? '#d97706'
            : visit.status === 'batal'
              ? '#64748b'
              : '#b8941f';
      const icon = L.divIcon({
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);">${visit.urutan}</div>`,
      });
      L.marker(pt, { icon, zIndexOffset: 350 })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4;"><strong>#${visit.urutan} ${escapeHtml(visit.klienNama)}</strong><br/>${escapeHtml(visit.jamRencana)} WIB · ${escapeHtml(visit.alamat || 'Tanpa alamat')}</div>`,
        )
        .addTo(group);
    }

    if (activeLeg && activeLeg.coordinates.length >= 2) {
      map.fitBounds(L.latLngBounds(activeLeg.coordinates), { padding: [48, 48] });
    } else if (displaySegments.length > 0) {
      map.fitBounds(L.latLngBounds([...latLngs, ...displaySegments.flat()]), { padding: [36, 36] });
    } else if (latLngs.length === 1) {
      map.setView(latLngs[0]!, 14);
    }
    syncZoomState();
  }, [waypoints, validVisits, currentLocation, resolvedRoute, highlightedLegIndex, activeLineMode, syncZoomState]);

  const handleFit = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    const pts: Array<[number, number]> = waypoints.map((w) => [w.latitude, w.longitude]);
    if (resolvedRoute && resolvedRoute.coordinates.length >= 2) {
      for (const c of resolvedRoute.coordinates) pts.push(c);
    }
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], animate: false });
    } else if (pts.length === 1) {
      map.setView(pts[0]!, 14, { animate: false });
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
  }, [waypoints, resolvedRoute, syncZoomState]);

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
          zoom: 11,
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

  return (
    <div
      data-map-root="true"
      data-full-view={isFullView ? 'true' : 'false'}
      className={
        isFullView
          ? 'fixed inset-0 z-[1100] !m-0 h-dvh w-screen overflow-hidden bg-[var(--warna-permukaan-sekunder)]'
          : 'relative isolate z-0 overflow-hidden rounded-xl border border-[var(--warna-border)] bg-[var(--warna-latar)] aspect-[4/3] w-full sm:aspect-auto sm:h-[380px]'
      }
    >
      <div
        ref={containerRef}
        data-zoom={zoomState.zoom.toFixed(2)}
        data-min-zoom={zoomState.minZoom.toFixed(2)}
        className="h-full w-full touch-none"
        aria-label="Peta rute kunjungan sales mengikuti jalan sebenarnya"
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
        fitTitle="Fit rute kunjungan"
        expandScopeTitle="Perluas cakupan peta (Indonesia)"
      />

      {/* Toggle mode tampilan garis rute: Rute Jalan vs Garis Lurus */}
      <div
        data-map-control="true"
        role="group"
        aria-label="Mode garis rute"
        className="absolute top-3 left-3 z-[400] inline-flex items-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)]/95 p-0.5 text-[11px] font-medium shadow-sm backdrop-blur-sm"
      >
        <button
          type="button"
          data-testid="sales-route-mode-road"
          aria-pressed={activeLineMode === 'road'}
          onClick={() => handleSelectLineMode('road')}
          className={`cursor-pointer rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
            activeLineMode === 'road'
              ? 'bg-[var(--warna-aksen-emas)] text-slate-950 font-semibold'
              : 'text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]'
          }`}
        >
          Rute Jalan
        </button>
        <button
          type="button"
          data-testid="sales-route-mode-straight"
          aria-pressed={activeLineMode === 'straight'}
          onClick={() => handleSelectLineMode('straight')}
          className={`cursor-pointer rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
            activeLineMode === 'straight'
              ? 'bg-[var(--warna-aksen-emas)] text-slate-950 font-semibold'
              : 'text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]'
          }`}
        >
          Garis Lurus
        </button>
      </div>

      {(routeLoading || (resolvedRoute && resolvedRoute.coordinates.length >= 2)) && (
        <div
          data-map-control="true"
          className="pointer-events-none absolute bottom-3 left-3 z-[400] flex max-w-[85%] items-center gap-1.5 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)]/95 px-2.5 py-1 text-[11px] text-[var(--warna-teks-utama)] shadow-sm"
        >
          {routeLoading ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>Menghitung rute perjalanan...</span>
            </>
          ) : resolvedRoute ? (
            <>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  activeLineMode === 'straight'
                    ? 'bg-slate-600'
                    : resolvedRoute.source === 'straight'
                      ? 'bg-slate-500'
                      : 'bg-[#b8941f]'
                }`}
              />
              <span className="truncate font-medium">
                {activeLineMode === 'straight'
                  ? `Garis lurus · ${formatDistanceId(resolvedRoute.distanceKm)}`
                  : resolvedRoute.source === 'straight'
                    ? 'Garis lurus (rute jalan offline)'
                    : `${resolvedRoute.primaryRouteLabel} · ${formatDistanceId(resolvedRoute.distanceKm)}`}
                {(resolvedRoute.crossIslandJumpCount ?? 0) > 0 ? ' · Lintas pulau terpisah' : ''}
              </span>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
