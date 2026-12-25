import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import type LType from 'leaflet';
import { Button, Card } from '@/components';
import { MapControlsOverlay } from '@/components/shared/map-controls-overlay';
import {
  MAP_MAX_BOUNDS_VISCOSITY,
  MAP_MAX_ZOOM,
  MAP_TILE_MAX_NATIVE_ZOOM,
  MAP_ZOOM_DELTA,
  MAP_ZOOM_SNAP,
  computeRouteDetailConstraints,
  type GeographicBounds,
} from '@/lib/peta/map-bounds';
import { attachPinchZoomListeners } from '@/lib/peta/map-gesture';
import {
  computeAngleDeg,
  computeRotatedCanvasSize,
  normalizeBearingDeg,
  screenDeltaToMapPanDelta,
  shortestAngleDeltaDeg,
} from '@/lib/peta/map-rotation';
import {
  DEFAULT_MAP_TILE_MODE,
  MAP_TILE_URLS,
  type MapTileMode,
} from '@/lib/peta/road-routing';

export interface KlienRouteMapProps {
  destinationName: string;
  destinationAddress?: string;
  latitude: number;
  longitude: number;
}

interface UserCoords {
  latitude: number;
  longitude: number;
}

interface RouteSummary {
  distanceKm: number;
  durationMinutes: number | null;
  source: 'osrm' | 'straight';
  coordinates: Array<[number, number]>;
}

// Tile presets sourced from @/lib/peta/road-routing (MAP_TILE_URLS)

function isDarkThemeActive(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

function toLeafletBounds(
  L: typeof LType,
  bounds: GeographicBounds,
): LType.LatLngBounds {
  return L.latLngBounds(
    [bounds.south, bounds.west],
    [bounds.north, bounds.east],
  );
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function haversineDistanceKm(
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

function formatDistanceLabel(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.max(10, Math.round(distanceKm * 1000))} m`;
  }
  return `${distanceKm.toFixed(distanceKm < 10 ? 1 : 0).replace('.', ',')} km`;
}

function formatDurationLabel(minutes: number): string {
  if (minutes < 60) {
    return `${Math.max(1, Math.round(minutes))} Menit`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem > 0 ? `${hours} Jam ${rem} Menit` : `${hours} Jam`;
}

function buildDestinationMarkerSvg(): string {
  return `<div class="gmg-rot-counter" style="transform-origin:center bottom;">
    <svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2C7.86 2 4.5 5.36 4.5 9.5c0 5.33 6.32 11.42 7.05 12.1a.66.66 0 0 0 .9 0C13.18 20.92 19.5 14.83 19.5 9.5 19.5 5.36 16.14 2 12 2Z" fill="#D4A843" stroke="#FFFFFF" stroke-width="2" />
      <circle cx="12" cy="9.5" r="3" fill="#0F172A" />
    </svg>
  </div>`;
}

function buildUserMarkerSvg(): string {
  return `<div class="gmg-rot-counter" style="transform-origin:center center;">
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="11" fill="#38BDF8" fill-opacity="0.22" stroke="#38BDF8" stroke-width="1.5" />
      <circle cx="14" cy="14" r="6" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="2" />
    </svg>
  </div>`;
}

async function fetchDrivingRoute(
  origin: UserCoords,
  destination: UserCoords,
  signal: AbortSignal,
): Promise<RouteSummary> {
  const straightKm = haversineDistanceKm(
    origin.latitude,
    origin.longitude,
    destination.latitude,
    destination.longitude,
  );
  const fallback: RouteSummary = {
    distanceKm: straightKm,
    durationMinutes: null,
    source: 'straight',
    coordinates: [
      [origin.latitude, origin.longitude],
      [destination.latitude, destination.longitude],
    ],
  };

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=full&geometries=geojson`;
    const response = await fetch(url, { signal });
    if (!response.ok) return fallback;
    const data = (await response.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };
    const firstRoute = data.routes?.[0];
    const coords = firstRoute?.geometry?.coordinates;
    if (!firstRoute || !Array.isArray(coords) || coords.length < 2) {
      return fallback;
    }
    return {
      distanceKm:
        typeof firstRoute.distance === 'number'
          ? firstRoute.distance / 1000
          : straightKm,
      durationMinutes:
        typeof firstRoute.duration === 'number'
          ? firstRoute.duration / 60
          : null,
      source: 'osrm',
      coordinates: coords.map(([lng, lat]) => [lat, lng]),
    };
  } catch {
    return fallback;
  }
}

export function KlienRouteMap({
  destinationName,
  destinationAddress,
  latitude,
  longitude,
}: KlienRouteMapProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const tileLayerRef = useRef<LType.TileLayer | null>(null);
  const overlayLayerRef = useRef<LType.LayerGroup | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [isFullView, setIsFullView] = useState(false);
  const [tileMode, setTileMode] = useState<MapTileMode>(DEFAULT_MAP_TILE_MODE);
  const tileModeRef = useRef<MapTileMode>(DEFAULT_MAP_TILE_MODE);
  tileModeRef.current = tileMode;
  const [bearingDeg, setBearingDeg] = useState(0);
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 400 });
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<UserCoords | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [zoomState, setZoomState] = useState({
    zoom: 13,
    minZoom: 11,
    maxZoom: MAP_MAX_ZOOM,
  });

  const userCoordsRef = useRef<UserCoords | null>(null);
  const routeSummaryRef = useRef<RouteSummary | null>(null);
  const bearingRef = useRef(0);
  const viewportSizeRef = useRef({ width: 960, height: 400 });
  const dragInteractionRef = useRef<{
    mode: 'rotate' | 'pan';
    pointerId: number;
    lastX: number;
    lastY: number;
    lastAngleDeg: number;
  } | null>(null);
  const touchRotateRef = useRef<{ lastAngleDeg: number } | null>(null);

  userCoordsRef.current = userCoords;
  routeSummaryRef.current = routeSummary;
  bearingRef.current = bearingDeg;
  viewportSizeRef.current = viewportSize;

  const canvasSizePx = computeRotatedCanvasSize(
    viewportSize.width,
    viewportSize.height,
    24,
  );

  const hasValidDest =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180;

  const requestUserLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError(
        'Browser ini tidak mendukung deteksi lokasi GPS. Menampilkan titik lokasi tujuan.',
      );
      return;
    }
    setLocating(true);
    setLocationError(null);

    const handleSuccess = (pos: GeolocationPosition) => {
      setUserCoords({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      setLocationError(null);
      setLocating(false);
    };

    const handleFinalError = (err: GeolocationPositionError) => {
      setLocating(false);
      if (err.code === err.PERMISSION_DENIED) {
        setLocationError(
          'Izin akses lokasi GPS ditolak. Izinkan akses lokasi di browser lalu klik Muat Ulang Rute.',
        );
      } else {
        setLocationError(
          'Lokasi GPS Anda saat ini belum dapat dideteksi. Menampilkan titik lokasi perusahaan.',
        );
      }
    };

    navigator.geolocation.getCurrentPosition(
      handleSuccess,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          handleFinalError(err);
          return;
        }
        // Fallback ke akurasi standar jaringan/Wi-Fi apabila GPS presisi tinggi timeout/tidak tersedia
        navigator.geolocation.getCurrentPosition(
          handleSuccess,
          handleFinalError,
          {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 300000,
          },
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60000,
      },
    );
  }, []);

  // Hanya ambil lokasi otomatis apabila izin GPS sudah diberikan sebelumnya.
  // Saat izin belum diberikan, browser tidak akan menampilkan popup sampai pengguna menekan tombol.
  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.permissions ||
      typeof navigator.permissions.query !== 'function'
    ) {
      return;
    }
    let active = true;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (active && status.state === 'granted') {
          requestUserLocation();
        }
      })
      .catch(() => {
        // Biarkan menunggu klik manual pengguna
      });
    return () => {
      active = false;
    };
  }, [requestUserLocation]);

  // Fetch route whenever userCoords or destination changes
  useEffect(() => {
    if (!userCoords || !hasValidDest) {
      setRouteSummary(null);
      return;
    }
    const controller = new AbortController();
    setRouteLoading(true);
    fetchDrivingRoute(userCoords, { latitude, longitude }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setRouteSummary(result);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setRouteLoading(false);
        }
      });
    return () => {
      controller.abort();
    };
  }, [userCoords, latitude, longitude, hasValidDest]);

  const syncZoomState = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    setZoomState({
      zoom: map.getZoom(),
      minZoom: map.getMinZoom(),
      maxZoom: map.getMaxZoom(),
    });
  }, []);

  const applyTileLayer = useCallback((mode: MapTileMode) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    const isDark = isDarkThemeActive();
    const preset = MAP_TILE_URLS[mode];
    const darkTileClass =
      isDark && preset.invertDark
        ? 'invert hue-rotate-180 brightness-[0.88] contrast-[0.95] saturate-[0.7]'
        : '';
    tileLayerRef.current = L.tileLayer(isDark ? preset.dark : preset.light, {
      maxNativeZoom: Math.min(MAP_TILE_MAX_NATIVE_ZOOM, preset.maxZoom),
      maxZoom: MAP_MAX_ZOOM,
      noWrap: true,
      className: darkTileClass,
    }).addTo(map);
  }, []);

  const measureViewport = useCallback(() => {
    const vp = viewportRef.current;
    const width = vp?.clientWidth || viewportSizeRef.current.width || 720;
    const height = vp?.clientHeight || viewportSizeRef.current.height || 400;
    if (
      Math.abs(width - viewportSizeRef.current.width) >= 2 ||
      Math.abs(height - viewportSizeRef.current.height) >= 2
    ) {
      viewportSizeRef.current = { width, height };
      setViewportSize({ width, height });
    }
    return { width, height };
  }, []);

  const getEffectiveFitPadding = useCallback(
    (basePadding: { topLeft: [number, number]; bottomRight: [number, number] }) => {
      const vp = viewportSizeRef.current;
      const canvasPx = computeRotatedCanvasSize(vp.width, vp.height, 24);
      const offsetX = Math.max(0, Math.round((canvasPx - vp.width) / 2));
      const offsetY = Math.max(0, Math.round((canvasPx - vp.height) / 2));
      return {
        topLeft: [
          offsetX + basePadding.topLeft[0],
          offsetY + basePadding.topLeft[1],
        ] as [number, number],
        bottomRight: [
          offsetX + basePadding.bottomRight[0],
          offsetY + basePadding.bottomRight[1],
        ] as [number, number],
      };
    },
    [],
  );

  const applyRouteConstraints = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !hasValidDest) return null;

    const { width, height } = measureViewport();
    const constraints = computeRouteDetailConstraints({
      destination: { latitude, longitude },
      userCoords: userCoordsRef.current,
      routeCoordinates: routeSummaryRef.current?.coordinates ?? null,
      containerWidthPx: width,
      containerHeightPx: height,
    });

    map.setMinZoom(constraints.minZoom);
    map.setMaxZoom(constraints.maxZoom);
    map.setMaxBounds(toLeafletBounds(L, constraints.maxBounds));
    if (map.getZoom() < constraints.minZoom) {
      map.setZoom(constraints.minZoom, { animate: false });
    }
    syncZoomState();
    return constraints;
  }, [hasValidDest, latitude, longitude, measureViewport, syncZoomState]);

  // Init Leaflet map
  useEffect(() => {
    if (!hasValidDest) return;
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let themeObserver: MutationObserver | null = null;
    let invalidateTimer: number | null = null;

    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const L = await import('leaflet');
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;

      const { width: initialWidth, height: initialHeight } = measureViewport();
      const initialConstraints = computeRouteDetailConstraints({
        destination: { latitude, longitude },
        userCoords: userCoordsRef.current,
        routeCoordinates: routeSummaryRef.current?.coordinates ?? null,
        containerWidthPx: initialWidth,
        containerHeightPx: initialHeight,
      });

      const map = L.map(containerRef.current, {
        center: [latitude, longitude],
        zoom: Math.max(initialConstraints.minZoom, 13),
        minZoom: initialConstraints.minZoom,
        maxZoom: initialConstraints.maxZoom,
        zoomSnap: MAP_ZOOM_SNAP,
        zoomDelta: MAP_ZOOM_DELTA,
        maxBounds: toLeafletBounds(L, initialConstraints.maxBounds),
        maxBoundsViscosity: MAP_MAX_BOUNDS_VISCOSITY,
        bounceAtZoomLimits: false,
        worldCopyJump: false,
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: false,
        touchZoom: true,
        doubleClickZoom: true,
      });

      mapRef.current = map;
      applyTileLayer(tileModeRef.current);

      if (typeof MutationObserver !== 'undefined') {
        themeObserver = new MutationObserver(() => {
          applyTileLayer(tileModeRef.current);
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class'],
        });
      }

      map.on('zoomend', syncZoomState);

      overlayLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      if (typeof ResizeObserver !== 'undefined' && viewportRef.current) {
        resizeObserver = new ResizeObserver(() => {
          measureViewport();
          map.invalidateSize({ animate: false });
          applyRouteConstraints();
        });
        resizeObserver.observe(viewportRef.current);
      }

      invalidateTimer = window.setTimeout(() => {
        map.invalidateSize({ animate: false });
        applyRouteConstraints();
      }, 150);

      syncZoomState();
      setMapReady(true);
    }

    init();

    return () => {
      cancelled = true;
      if (invalidateTimer !== null) window.clearTimeout(invalidateTimer);
      resizeObserver?.disconnect();
      themeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
      leafletRef.current = null;
      setMapReady(false);
    };
  }, [hasValidDest, latitude, longitude, measureViewport, applyRouteConstraints, applyTileLayer, syncZoomState]);

  useEffect(() => {
    if (!mapReady) return;
    applyTileLayer(tileMode);
  }, [mapReady, tileMode, applyTileLayer]);

  const fitMapToMarkers = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !hasValidDest) return;

    const constraints = applyRouteConstraints();
    if (constraints?.fitBounds) {
      const spanLat = Math.abs(
        constraints.fitBounds.north - constraints.fitBounds.south,
      );
      const spanLng = Math.abs(
        constraints.fitBounds.east - constraints.fitBounds.west,
      );
      if (spanLat < 1e-5 && spanLng < 1e-5) {
        map.setView([latitude, longitude], Math.min(14.5, MAP_MAX_ZOOM), {
          animate: false,
        });
      } else {
        const effPad = getEffectiveFitPadding(constraints.padding);
        map.fitBounds(toLeafletBounds(L, constraints.fitBounds), {
          paddingTopLeft: effPad.topLeft,
          paddingBottomRight: effPad.bottomRight,
          maxZoom: 15,
          animate: false,
        });
      }
      syncZoomState();
      return;
    }

    map.setView(
      [latitude, longitude],
      Math.max(constraints?.minZoom ?? 11, 14),
      { animate: false },
    );
    syncZoomState();
  }, [
    hasValidDest,
    latitude,
    longitude,
    applyRouteConstraints,
    getEffectiveFitPadding,
    syncZoomState,
  ]);

  const handleExpandScope = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !hasValidDest) return;

    const constraints = applyRouteConstraints();
    if (!constraints) return;
    const bounds = toLeafletBounds(L, constraints.maxBounds);
    map.setView(bounds.getCenter(), constraints.minZoom, { animate: false });
    syncZoomState();
  }, [hasValidDest, applyRouteConstraints, syncZoomState]);

  // Sinkronisasi drag mode: saat diputar (!== 0°), drag diarahkan via panBy screen-aligned.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    if (Math.abs(bearingDeg) > 0.01) {
      map.dragging.disable();
    } else {
      map.dragging.enable();
    }
    map.touchZoom.enable();
  }, [mapReady, bearingDeg]);

  useEffect(() => {
    const vp = viewportRef.current;
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!mapReady || !vp || !map || !L) return;

    return attachPinchZoomListeners({
      element: vp,
      getZoom: () => map.getZoom(),
      getMinZoom: () => map.getMinZoom(),
      getMaxZoom: () => map.getMaxZoom(),
      getBearingDeg: () => bearingRef.current,
      getCanvasSize: () => ({ width: canvasSizePx, height: canvasSizePx }),
      onZoomAroundClientPoint: (point, nextZoom) => {
        const anchor = map.containerPointToLatLng(L.point(point.x, point.y));
        map.setZoomAround(anchor, nextZoom, { animate: false });
        syncZoomState();
      },
    });
  }, [mapReady, canvasSizePx, syncZoomState]);

  // Pastikan ukuran kanvas Leaflet selalu tersinkronisasi saat ukuran viewport atau full-view berubah.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
      applyRouteConstraints();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [canvasSizePx, mapReady, applyRouteConstraints]);

  useEffect(() => {
    if (!isFullView) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFullView(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullView]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const raf = window.requestAnimationFrame(() => {
      measureViewport();
      map.invalidateSize({ animate: false });
      fitMapToMarkers();
    });
    const timer = window.setTimeout(() => {
      measureViewport();
      map.invalidateSize({ animate: false });
      fitMapToMarkers();
    }, 110);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [isFullView, mapReady, measureViewport, fitMapToMarkers]);

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-map-control="true"]')) return;
    const vp = viewportRef.current;
    if (!vp) return;

    if (event.shiftKey && event.button === 0) {
      event.preventDefault();
      event.stopPropagation();
      const rect = vp.getBoundingClientRect();
      const center = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      dragInteractionRef.current = {
        mode: 'rotate',
        pointerId: event.pointerId,
        lastX: event.clientX,
        lastY: event.clientY,
        lastAngleDeg: computeAngleDeg(center, {
          x: event.clientX,
          y: event.clientY,
        }),
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }

    if (
      event.pointerType === 'mouse' &&
      event.button === 0 &&
      Math.abs(bearingRef.current) > 0.01
    ) {
      if (target?.closest('.leaflet-popup')) return;
      event.preventDefault();
      dragInteractionRef.current = {
        mode: 'pan',
        pointerId: event.pointerId,
        lastX: event.clientX,
        lastY: event.clientY,
        lastAngleDeg: 0,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }

  function handleViewportPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragInteractionRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (drag.mode === 'rotate') {
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const center = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      const nextAngle = computeAngleDeg(center, {
        x: event.clientX,
        y: event.clientY,
      });
      const delta = shortestAngleDeltaDeg(drag.lastAngleDeg, nextAngle);
      drag.lastAngleDeg = nextAngle;
      setBearingDeg((prev) => normalizeBearingDeg(prev + delta));
      return;
    }

    const map = mapRef.current;
    if (!map) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    const pan = screenDeltaToMapPanDelta(dx, dy, bearingRef.current);
    map.panBy([pan.x, pan.y], { animate: false });
  }

  function handleViewportPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragInteractionRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragInteractionRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleViewportTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    if (event.touches.length === 2) {
      const t0 = event.touches[0];
      const t1 = event.touches[1];
      if (!t0 || !t1) return;
      touchRotateRef.current = {
        lastAngleDeg: computeAngleDeg(
          { x: t0.clientX, y: t0.clientY },
          { x: t1.clientX, y: t1.clientY },
        ),
      };
    }
  }

  function handleViewportTouchMove(event: ReactTouchEvent<HTMLDivElement>) {
    if (event.touches.length === 2 && touchRotateRef.current) {
      const t0 = event.touches[0];
      const t1 = event.touches[1];
      if (!t0 || !t1) return;
      const nextAngle = computeAngleDeg(
        { x: t0.clientX, y: t0.clientY },
        { x: t1.clientX, y: t1.clientY },
      );
      const delta = shortestAngleDeltaDeg(
        touchRotateRef.current.lastAngleDeg,
        nextAngle,
      );
      touchRotateRef.current.lastAngleDeg = nextAngle;
      setBearingDeg((prev) => normalizeBearingDeg(prev + delta));
    }
  }

  function handleViewportTouchEnd(event: ReactTouchEvent<HTMLDivElement>) {
    if (event.touches.length < 2) {
      touchRotateRef.current = null;
    }
  }

  // Render destination marker, user marker, and route line
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = overlayLayerRef.current;
    if (!mapReady || !L || !map || !layer || !hasValidDest) return;

    layer.clearLayers();

    if (routeSummary && routeSummary.coordinates.length >= 2) {
      L.polyline(routeSummary.coordinates, {
        color: '#D4A843',
        weight: routeSummary.source === 'osrm' ? 4 : 3,
        opacity: 0.9,
        dashArray: routeSummary.source === 'osrm' ? undefined : '8 6',
      }).addTo(layer);
    }

    if (userCoords) {
      const userIcon = L.divIcon({
        html: buildUserMarkerSvg(),
        className: 'gmg-user-marker',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([userCoords.latitude, userCoords.longitude], {
        icon: userIcon,
        title: 'Lokasi Anda Saat Ini',
      })
        .bindPopup(
          `<div style="font-size:12px;font-family:inherit;"><strong>Lokasi Anda Saat Ini</strong></div>`,
        )
        .addTo(layer);
    }

    const destIcon = L.divIcon({
      html: buildDestinationMarkerSvg(),
      className: 'gmg-dest-marker',
      iconSize: [34, 34],
      iconAnchor: [17, 32],
      popupAnchor: [0, -28],
    });
    L.marker([latitude, longitude], {
      icon: destIcon,
      title: destinationName,
    })
      .bindPopup(
        `<div style="min-width:190px;font-family:inherit;font-size:12px;"><strong>${escapeHtml(destinationName)}</strong>${
          destinationAddress
            ? `<div style="margin-top:3px;opacity:0.85;font-size:11px;">${escapeHtml(destinationAddress)}</div>`
            : ''
        }</div>`,
      )
      .addTo(layer);

    fitMapToMarkers();
  }, [
    mapReady,
    hasValidDest,
    latitude,
    longitude,
    destinationName,
    destinationAddress,
    userCoords,
    routeSummary,
    fitMapToMarkers,
  ]);

  const googleMapsUrl = userCoords
    ? `https://www.google.com/maps/dir/?api=1&origin=${userCoords.latitude},${userCoords.longitude}&destination=${latitude},${longitude}&travelmode=driving`
    : `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`;

  if (!hasValidDest) {
    return (
      <Card className="p-5 sm:p-6" data-testid="klien-route-map-empty">
        <p className="text-xs text-[var(--warna-teks-muted)]">
          Koordinat lokasi perusahaan belum tersedia atau tidak valid.
        </p>
      </Card>
    );
  }

  return (
    <div
      data-full-view={isFullView ? 'true' : 'false'}
      className={
        isFullView
          ? 'fixed inset-0 z-[1200] !m-0 flex h-dvh w-screen flex-col overflow-hidden bg-[var(--warna-permukaan)]'
          : 'overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] shadow-[var(--bayangan-halus)]'
      }
      data-testid="klien-route-map-card"
    >
      {/* Header bar peta */}
      <div className="flex flex-col gap-3 border-b border-[var(--warna-border)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
            Rute Menuju {destinationName}
          </h3>

          {(locating || routeLoading || (routeSummary && userCoords) || locationError) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--warna-teks-sekunder)]">
              {locating || routeLoading ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>
                    {locating
                      ? 'Mendeteksi lokasi Anda saat ini...'
                      : 'Menghitung rute perjalanan...'}
                  </span>
                </span>
              ) : routeSummary && userCoords ? (
                <>
                  <span className="tabular-nums font-semibold text-[var(--warna-teks-utama)]">
                    Jarak: {formatDistanceLabel(routeSummary.distanceKm)}
                  </span>
                  {routeSummary.durationMinutes !== null ? (
                    <span className="tabular-nums">
                      Est. {formatDurationLabel(routeSummary.durationMinutes)}
                    </span>
                  ) : (
                    <span>Garis lurus (rute jalan tidak tersedia)</span>
                  )}
                </>
              ) : locationError ? (
                <span>{locationError}</span>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={requestUserLocation}
            isLoading={locating}
            data-testid="btn-refresh-route"
          >
            {!locating && (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {userCoords ? 'Muat Ulang Rute' : 'Gunakan Lokasi Saya'}
            </span>
          </Button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="link-google-maps-route"
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-md border border-[var(--warna-border-kuat)] bg-transparent px-3 py-1.5 text-xs font-semibold text-[var(--warna-teks-utama)] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buka Navigasi</span>
          </a>
        </div>
      </div>

      {/* Kanvas peta Leaflet dengan rotasi sumbu */}
      <div
        ref={viewportRef}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerEnd}
        onPointerCancel={handleViewportPointerEnd}
        onTouchStart={handleViewportTouchStart}
        onTouchMove={handleViewportTouchMove}
        onTouchEnd={handleViewportTouchEnd}
        className={
          isFullView
            ? 'relative min-h-0 flex-1 w-full overflow-hidden touch-none bg-[var(--warna-permukaan-sekunder)]'
            : 'relative aspect-[4/3] w-full overflow-hidden touch-none bg-[var(--warna-permukaan-sekunder)] sm:aspect-auto sm:h-[400px]'
        }
      >
        <div
          className="gmg-rotated-map-wrap absolute left-1/2 top-1/2"
          style={
            {
              width: `${canvasSizePx}px`,
              height: `${canvasSizePx}px`,
              marginLeft: `${-canvasSizePx / 2}px`,
              marginTop: `${-canvasSizePx / 2}px`,
              transform: `rotate(${bearingDeg}deg)`,
              transformOrigin: 'center center',
              '--gmg-counter-bearing': `${-bearingDeg}deg`,
            } as CSSProperties
          }
        >
          <div
            ref={containerRef}
            data-testid="route-map-canvas"
            data-zoom={zoomState.zoom.toFixed(2)}
            data-min-zoom={zoomState.minZoom.toFixed(2)}
            data-bearing={Math.round(bearingDeg)}
            className="h-full w-full z-0 touch-none"
            aria-label={`Peta rute menuju ${destinationName}`}
          />
        </div>

        <MapControlsOverlay
          mapReady={mapReady}
          isFullView={isFullView}
          onToggleFullView={() => setIsFullView((prev) => !prev)}
          onZoomIn={() => mapRef.current?.zoomIn(MAP_ZOOM_DELTA)}
          onZoomOut={() => mapRef.current?.zoomOut(MAP_ZOOM_DELTA)}
          canZoomIn={mapReady && zoomState.zoom < zoomState.maxZoom - 0.05}
          canZoomOut={mapReady && zoomState.zoom > zoomState.minZoom + 0.05}
          onFit={fitMapToMarkers}
          onExpandScope={handleExpandScope}
          tileMode={tileMode}
          onChangeTileMode={setTileMode}
          testIdPrefix="route-map"
          fitTestId="route-map-fit"
          fitTitle="Fit rute di peta"
          expandScopeTitle="Perluas cakupan peta rute"
        />

        {/* Kontrol Rotasi Sumbu (khusus peta rute) */}
        <div
          data-map-control="true"
          data-testid="route-map-rotate-controls"
          className="pointer-events-auto absolute bottom-3 right-3 z-[400] flex items-center overflow-hidden rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)]/95 shadow-sm"
        >
          <button
            type="button"
            onClick={() =>
              setBearingDeg((prev) => normalizeBearingDeg(prev - 15))
            }
            data-testid="route-map-rotate-left"
            aria-label="Putar peta berlawanan jarum jam 15 derajat"
            title="Putar kiri 15° (atau tahan Shift + geser)"
            className="inline-flex h-8 w-8 items-center justify-center border-r border-[var(--warna-border)] text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setBearingDeg(0)}
            data-testid="route-map-rotate-reset"
            aria-label={`Reset arah utara (rotasi saat ini ${Math.round(bearingDeg)} derajat)`}
            title={`Reset arah utara (${Math.round(bearingDeg)}°)`}
            className="inline-flex h-8 w-8 items-center justify-center border-r border-[var(--warna-border)] text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] cursor-pointer"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 transition-transform duration-150"
              style={{ transform: `rotate(${bearingDeg}deg)` }}
              aria-hidden="true"
            >
              <polygon points="12,3 15.5,12 8.5,12" fill="#D4A843" />
              <polygon points="12,21 15.5,12 8.5,12" fill="currentColor" opacity="0.35" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() =>
              setBearingDeg((prev) => normalizeBearingDeg(prev + 15))
            }
            data-testid="route-map-rotate-right"
            aria-label="Putar peta searah jarum jam 15 derajat"
            title="Putar kanan 15° (atau tahan Shift + geser)"
            className="inline-flex h-8 w-8 items-center justify-center text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)] cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Legenda ringkas */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)]/92 px-3 py-1.5 text-[11px] text-[var(--warna-teks-utama)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full bg-sky-500 ring-2 ring-sky-500/30"
              aria-hidden="true"
            />
            <span>Lokasi Anda</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin
              className="h-3.5 w-3.5 text-[#D4A843]"
              aria-hidden="true"
            />
            <span>Lokasi Perusahaan</span>
          </span>
        </div>
      </div>
    </div>
  );
}
