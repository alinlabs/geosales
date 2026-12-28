import type LType from 'leaflet';
import {
  ROUTE_SOURCE_LABELS,
  sampleDirectionArrows,
  sliceRouteSegmentOnPolyline,
  splitWaypointsByIslandOrJump,
  type DetectedRoadSegment,
  type ResolvedSalesRoute,
  type RouteLegDetail,
  type RouteLineMode,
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
import {
  buildArrowIcon,
  escapeHtml,
  findNearestStopLabel,
  formatTimeWib,
} from './management-route-map-parts';

export function renderManagementRouteOverlays(params: {
  L: typeof LType;
  map: LType.Map;
  group: LType.LayerGroup;
  sortedTrail: readonly SalesGpsPointRecord[];
  trailsByUser: ReadonlyArray<{ userId: string; userNama: string; points: SalesGpsPointRecord[]; color: string }>;
  stops: ReadonlyArray<RouteStopRecord | AnalyzedRouteStopRecord>;
  plannedVisits: readonly SalesVisitRecord[];
  trafficSegments: readonly TrafficSegmentRecord[];
  radiusMeters: number;
  resolvedRoute: ResolvedSalesRoute | null;
  highlightedLegIndex: number | null;
  activeLineMode: RouteLineMode;
  syncZoomState: () => void;
}) {
  const {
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
  } = params;
  const L = params.L;
  const map = params.map;
  const group = params.group;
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
}
