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

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatTimeWib(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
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

function findNearestStopLabel(
  lat: number,
  lon: number,
  stops: readonly RouteStopRecord[],
): string | null {
  let best: { label: string; distSq: number } | null = null;
  for (const s of stops) {
    const dLat = s.latitude - lat;
    const dLon = s.longitude - lon;
    const distSq = dLat * dLat + dLon * dLon;
    if (distSq <= 0.00001 && (!best || distSq < best.distSq)) {
      best = { label: `#${s.urutan} ${s.matchedLabel}`, distSq };
    }
  }
  return best?.label ?? null;
}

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
    return Array.from(map.entries()).map(([userId, points]) => ({
      userId,
      points: points.sort((a, b) => a.timestampIso.localeCompare(b.timestampIso)),
    }));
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
    group.clearLayers();

    const boundsPoints: Array<[number, number]> = [];
    for (const pt of sortedTrail) boundsPoints.push([pt.latitude, pt.longitude]);

    const fallbackSegments: Array<Array<[number, number]>> = [];
    for (const g of trailsByUser) {
      const islandGroups = splitWaypointsByIslandOrJump(g.points);
      for (const ig of islandGroups) {
        if (ig.length >= 2) {
          fallbackSegments.push(ig.map((p) => [p.latitude, p.longitude]));
        }
      }
    }

    const displaySegments: Array<Array<[number, number]>> =
      resolvedRoute && resolvedRoute.routeSegments && resolvedRoute.routeSegments.length > 0
        ? resolvedRoute.routeSegments
        : resolvedRoute &&
            resolvedRoute.coordinates.length >= 2 &&
            trailsByUser.length <= 1 &&
            (resolvedRoute.crossIslandJumpCount ?? 0) === 0
          ? [resolvedRoute.coordinates]
          : fallbackSegments;

    const isStraightMode =
      activeLineMode === 'straight' || !resolvedRoute || resolvedRoute.source === 'straight';
    const isMultiSales = trailsByUser.length > 1;
    const multiSalesPalette = [
      '#2563eb',
      '#0284c7',
      '#7c3aed',
      '#0f766e',
      '#b45309',
      '#be123c',
    ];

    // 1. Garis rute jalan sebenarnya / garis lurus (terpisah per pulau & per sales)
    if (displaySegments.length > 0) {
      const defaultColor =
        activeLineMode === 'straight'
          ? '#475569'
          : resolvedRoute?.source === 'osrm_match'
            ? '#2563eb'
            : resolvedRoute?.source === 'osrm_route'
              ? '#0284c7'
              : '#64748b';

      displaySegments.forEach((segCoords, segIdx) => {
        if (segCoords.length < 2) return;
        const mainColor =
          isMultiSales && activeLineMode !== 'straight'
            ? multiSalesPalette[segIdx % multiSalesPalette.length]!
            : defaultColor;

        if (!isStraightMode) {
          L.polyline(segCoords, {
            color: '#ffffff',
            weight: 7,
            opacity: 0.72,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(group);
        }

        const routeLine = L.polyline(segCoords, {
          color: mainColor,
          weight: isStraightMode ? 3 : 4.5,
          opacity: isStraightMode ? 0.82 : 0.92,
          dashArray: isStraightMode ? '8, 7' : undefined,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);

        if (resolvedRoute) {
          const splitNote =
            (resolvedRoute.crossIslandJumpCount ?? 0) > 0
              ? `<br/><span style="color:#b45309;font-weight:600;">Lintas pulau terpisah (${displaySegments.length} segmen)</span>`
              : '';
          routeLine.bindPopup(
            `<div style="font-size:12px;line-height:1.45;">
              <strong>${escapeHtml(activeLineMode === 'straight' ? 'Garis Lurus (Mode Langsung)' : ROUTE_SOURCE_LABELS[resolvedRoute.source])}</strong><br/>
              Koridor: ${escapeHtml(resolvedRoute.primaryRouteLabel)}<br/>
              Jarak total: <strong>${resolvedRoute.distanceKm.toFixed(1).replace('.', ',')} km</strong>${splitNote}
            </div>`,
          );
        }

        // Panah arah perjalanan sepanjang tiap segmen pulau
        if (!isStraightMode) {
          const arrows = sampleDirectionArrows(segCoords, isMultiSales ? 3 : 7);
          for (const arrow of arrows) {
            L.marker([arrow.latitude, arrow.longitude], {
              icon: buildArrowIcon(L, arrow.bearingDeg, mainColor),
              interactive: false,
              zIndexOffset: 250,
            }).addTo(group);
          }
        }
      });
    }

    // 1b. Sorot segmen tertentu ketika dipilih dari panel koridor di bawah
    const activeLeg =
      highlightedLegIndex !== null && resolvedRoute?.legs[highlightedLegIndex]
        ? resolvedRoute.legs[highlightedLegIndex]
        : null;
    if (activeLeg && activeLeg.coordinates.length >= 2) {
      L.polyline(activeLeg.coordinates, {
        color: '#ffffff',
        weight: 9,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(group);
      L.polyline(activeLeg.coordinates, {
        color: '#d97706',
        weight: 6,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
      })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4;">
            <strong>Segmen ${activeLeg.index + 1}: ${escapeHtml(activeLeg.fromLabel)} → ${escapeHtml(activeLeg.toLabel)}</strong><br/>
            via ${escapeHtml(activeLeg.primaryRouteLabel)}<br/>
            Jarak: ${activeLeg.distanceKm.toFixed(1).replace('.', ',')} km
          </div>`,
        )
        .addTo(group);
    }

    // 1c. Segmen macet / bergerak lambat mengikuti potongan segmen rute jalan yang cocok
    if (trafficSegments.length > 0 && displaySegments.length > 0) {
      const findMatchingPolyline = (startLat: number, startLon: number): Array<[number, number]> | null => {
        let bestPoly: Array<[number, number]> | null = null;
        let bestDistKm = 0.6;
        for (const poly of displaySegments) {
          for (const pt of poly) {
            const d = haversineDistanceKm(startLat, startLon, pt[0], pt[1]);
            if (d < bestDistKm) {
              bestDistKm = d;
              bestPoly = poly;
            }
          }
        }
        return bestPoly;
      };

      for (const seg of trafficSegments) {
        if (seg.coordinates.length < 2) continue;
        const matchedPoly = isStraightMode
          ? null
          : findMatchingPolyline(seg.startLat, seg.startLon);
        const slowRouteCoords =
          isStraightMode || !matchedPoly
            ? seg.coordinates
            : sliceRouteSegmentOnPolyline(
                matchedPoly,
                [seg.startLat, seg.startLon],
                [seg.endLat, seg.endLon],
                {
                  fallbackCoords: seg.coordinates,
                },
              );

        if (!isStraightMode) {
          L.polyline(slowRouteCoords, {
            color: '#ffffff',
            weight: 7.5,
            opacity: 0.85,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(group);
        }
        L.polyline(slowRouteCoords, {
          color: '#dc2626',
          weight: isStraightMode ? 3.5 : 5,
          opacity: 0.98,
          lineCap: 'round',
          lineJoin: 'round',
        })
          .bindPopup(
            `<div style="font-size:12px;line-height:1.45;">
              <strong style="color:#dc2626;">Terdeteksi Macet / Bergerak Lambat</strong><br/>
              Waktu: ${formatTimeWib(seg.startIso)} – ${formatTimeWib(seg.endIso)} WIB<br/>
              Durasi: <strong>${escapeHtml(formatDurasiKerja(seg.durasiMenit))}</strong> · Jarak: ${seg.jarakMeter} m<br/>
              Kecepatan rata-rata: <strong>${seg.avgSpeedKmh.toFixed(1).replace('.', ',')} km/jam</strong>
            </div>`,
          )
          .addTo(group);
      }
    }

    // 2. Titik breadcrumb GPS mentah agar verifikasi akurasi tetap transparan
    for (let i = 0; i < sortedTrail.length; i += 1) {
      const pt = sortedTrail[i]!;
      const isStart = i === 0;
      const isEnd = i === sortedTrail.length - 1 && sortedTrail.length > 1;
      const offlineNote = pt.isOfflineQueued
        ? `<br/><span style="color:#b45309;font-weight:600;">Riwayat Offline</span>${pt.syncedAtIso ? ` (sync ${formatTimeWib(pt.syncedAtIso)} WIB)` : ' (menunggu sync)'}`
        : '';
      if (isStart || isEnd) {
        const bg = isStart ? '#16a34a' : '#0f172a';
        const label = isStart ? 'M' : 'A';
        const title = isStart ? 'Titik Mulai' : 'Titik Terakhir';
        L.marker([pt.latitude, pt.longitude], {
          icon: L.divIcon({
            className: '',
            iconSize: [24, 24],
            iconAnchor: [12, 12],
            html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};color:#fff;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);">${label}</div>`,
          }),
          zIndexOffset: 300,
        })
          .bindPopup(
            `<div style="font-size:12px;"><strong>${title} (${formatTimeWib(pt.timestampIso)} WIB)</strong><br/>Sumber: ${escapeHtml(pt.source)}${offlineNote}<br/>${pt.latitude.toFixed(5)}, ${pt.longitude.toFixed(5)}</div>`,
          )
          .addTo(group);
      } else {
        L.circleMarker([pt.latitude, pt.longitude], {
          radius: pt.isOfflineQueued ? 4.5 : pt.source === 'session' ? 3 : 4.5,
          color: pt.isOfflineQueued ? '#b45309' : '#1e3a8a',
          fillColor: pt.isOfflineQueued
            ? '#f59e0b'
            : pt.source === 'presensi'
              ? '#16a34a'
              : '#60a5fa',
          fillOpacity: 0.9,
          weight: 1,
        })
          .bindPopup(
            `<div style="font-size:12px;"><strong>${formatTimeWib(pt.timestampIso)} WIB</strong><br/>Sumber: ${escapeHtml(pt.source)}${offlineNote}<br/>${pt.latitude.toFixed(5)}, ${pt.longitude.toFixed(5)}</div>`,
          )
          .addTo(group);
      }
    }

    // 3. Target rencana kunjungan (ring outline emas)
    for (const visit of plannedVisits) {
      if (!isValidLatitudeLongitude(visit.latitude, visit.longitude)) continue;
      const pt: [number, number] = [visit.latitude!, visit.longitude!];
      boundsPoints.push(pt);
      L.circleMarker(pt, {
        radius: 10,
        color: '#b8941f',
        fillColor: '#facc15',
        fillOpacity: 0.25,
        weight: 2,
        dashArray: '4, 3',
      })
        .bindPopup(
          `<div style="font-size:12px;"><strong>Rencana: ${escapeHtml(visit.klienNama)}</strong><br/>Jadwal: ${escapeHtml(visit.jamRencana)} WIB</div>`,
        )
        .addTo(group);
    }

    // 4. Area radius & marker titik singgah (stops + durasi)
    for (const stop of stops) {
      const pt: [number, number] = [stop.latitude, stop.longitude];
      boundsPoints.push(pt);

      const color =
        stop.matchStatus === 'sesuai_rencana'
          ? '#16a34a'
          : stop.matchStatus === 'customer_baru'
            ? '#0284c7'
            : stop.matchStatus === 'klien_terdaftar'
              ? '#d97706'
              : stop.matchStatus === 'mangkir'
                ? '#991b1b'
                : '#ea580c';

      L.circle(pt, {
        radius: radiusMeters,
        color,
        fillColor: color,
        fillOpacity: 0.14,
        weight: 1.5,
      }).addTo(group);

      const icon = L.divIcon({
        className: '',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        html: `<div style="width:30px;height:30px;border-radius:9999px;background:${color};color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);">${stop.urutan}</div>`,
      });

      L.marker(pt, { icon, zIndexOffset: 400 })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.45;">
            <strong>Titik Singgah #${stop.urutan}</strong><br/>
            ${escapeHtml(stop.matchedLabel)}<br/>
            <span style="color:${color};font-weight:600;">${escapeHtml(ROUTE_STOP_STATUS_LABELS[stop.matchStatus])}</span><br/>
            Waktu: ${formatTimeWib(stop.startIso)} – ${formatTimeWib(stop.endIso)} WIB<br/>
            Durasi: <strong>${escapeHtml(formatDurasiKerja(stop.durasiMenit))}</strong> (${stop.pointCount} titik)
          </div>`,
        )
        .addTo(group);
    }

    if (activeLeg && activeLeg.coordinates.length >= 2) {
      map.fitBounds(L.latLngBounds(activeLeg.coordinates), { padding: [48, 48] });
    } else if (displaySegments.length > 0) {
      const segPts = displaySegments.flat();
      map.fitBounds(L.latLngBounds([...boundsPoints, ...segPts]), { padding: [36, 36] });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0]!, 15);
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36] });
    }
    syncZoomState();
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

      {/* Toggle mode tampilan garis rute: Rute Jalan vs Garis Lurus */}
      <div
        data-map-control="true"
        role="group"
        aria-label="Mode garis rute"
        className="absolute top-3 left-3 z-[400] inline-flex items-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)]/95 p-0.5 text-[11px] font-medium shadow-sm backdrop-blur-sm"
      >
        <button
          type="button"
          data-testid="route-mode-road"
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
          data-testid="route-mode-straight"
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

      {/* Indikator status pemetaan rute jalan */}
      {(routeLoading || (resolvedRoute && resolvedRoute.coordinates.length >= 2)) && (
        <div
          data-map-control="true"
          className="pointer-events-none absolute bottom-3 left-3 z-[400] flex max-w-[85%] items-center gap-1.5 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)]/95 px-2.5 py-1 text-[11px] text-[var(--warna-teks-utama)] shadow-sm"
        >
          {routeLoading ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>Mendeteksi rute jalan dari jejak GPS...</span>
            </>
          ) : resolvedRoute ? (
            <>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  activeLineMode === 'straight'
                    ? 'bg-slate-600'
                    : resolvedRoute.source === 'osrm_match'
                      ? 'bg-blue-600'
                      : resolvedRoute.source === 'osrm_route'
                        ? 'bg-sky-600'
                        : 'bg-slate-500'
                }`}
              />
              <span className="truncate font-medium">
                {activeLineMode === 'straight'
                  ? `Garis lurus · ${resolvedRoute.distanceKm.toFixed(1).replace('.', ',')} km`
                  : resolvedRoute.source === 'straight'
                    ? 'Garis lurus (rute jalan offline)'
                    : resolvedRoute.primaryRouteLabel}
                {(resolvedRoute.crossIslandJumpCount ?? 0) > 0 ? ' · Lintas pulau terpisah' : ''}
              </span>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
