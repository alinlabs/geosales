export interface LatLngPoint {
  latitude: number;
  longitude: number;
}

export interface GeographicBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface MapPaddingTuple {
  topLeft: [number, number];
  bottomRight: [number, number];
}

export const MAP_TILE_MAX_NATIVE_ZOOM = 16;
export const MAP_MAX_ZOOM = 16;
export const MAP_ZOOM_SNAP = 0.25;
export const MAP_ZOOM_DELTA = 0.5;
export const MAP_MAX_BOUNDS_VISCOSITY = 1.0;

/**
 * Batas geografis wilayah Indonesia (Sabang/Aceh hingga Merauke/Papua,
 * Miangas hingga Rote/NTT) agar tampilan peta daftar maksimal menampilkan 1 Indonesia.
 */
export const INDONESIA_MAP_BOUNDS: GeographicBounds = {
  south: -11.2,
  west: 94.8,
  north: 6.2,
  east: 141.2,
};

function clampLatitude(lat: number): number {
  return Math.max(-85.05112878, Math.min(85.05112878, lat));
}

function latToMercatorNormY(lat: number): number {
  const rad = (clampLatitude(lat) * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

export function snapZoomDown(
  zoom: number,
  snap = MAP_ZOOM_SNAP,
): number {
  if (!Number.isFinite(zoom)) return 5;
  return Math.floor((zoom + 1e-9) / snap) * snap;
}

export function snapZoomUp(
  zoom: number,
  snap = MAP_ZOOM_SNAP,
): number {
  if (!Number.isFinite(zoom)) return 5;
  return Math.ceil((zoom - 1e-9) / snap) * snap;
}

export function computePointsBounds(
  points: readonly LatLngPoint[],
): GeographicBounds | null {
  if (points.length === 0) return null;
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;

  for (const pt of points) {
    if (!Number.isFinite(pt.latitude) || !Number.isFinite(pt.longitude)) continue;
    if (pt.latitude < south) south = pt.latitude;
    if (pt.latitude > north) north = pt.latitude;
    if (pt.longitude < west) west = pt.longitude;
    if (pt.longitude > east) east = pt.longitude;
  }

  if (!Number.isFinite(south) || !Number.isFinite(west)) return null;
  return { south, west, north, east };
}

export function mergeBounds(
  a: GeographicBounds,
  b: GeographicBounds,
): GeographicBounds {
  return {
    south: Math.min(a.south, b.south),
    west: Math.min(a.west, b.west),
    north: Math.max(a.north, b.north),
    east: Math.max(a.east, b.east),
  };
}

export function padGeographicBounds(
  bounds: GeographicBounds,
  padRatio = 0.08,
  minDeltaDeg = 0.004,
): GeographicBounds {
  const latSpan = Math.max(0, bounds.north - bounds.south);
  const lngSpan = Math.max(0, bounds.east - bounds.west);
  const latPad = Math.max(minDeltaDeg, latSpan * padRatio);
  const lngPad = Math.max(minDeltaDeg, lngSpan * padRatio);

  return {
    south: Math.max(-85, bounds.south - latPad),
    west: Math.max(-180, bounds.west - lngPad),
    north: Math.min(85, bounds.north + latPad),
    east: Math.min(180, bounds.east + lngPad),
  };
}

/**
 * Menghitung level zoom Web Mercator (256px tile) agar seluruh `bounds`
 * tepat termuat di dalam kontainer dengan padding tertentu.
 */
export function computeBoundsFitZoom(params: {
  bounds: GeographicBounds;
  containerWidthPx: number;
  containerHeightPx: number;
  paddingTopLeft?: [number, number];
  paddingBottomRight?: [number, number];
  maxZoom?: number;
}): number {
  const maxZoom = params.maxZoom ?? MAP_MAX_ZOOM;
  const [padL, padT] = params.paddingTopLeft ?? [0, 0];
  const [padR, padB] = params.paddingBottomRight ?? [0, 0];

  const availW = Math.max(120, params.containerWidthPx - padL - padR);
  const availH = Math.max(80, params.containerHeightPx - padT - padB);

  const lngSpan = Math.max(0.0005, params.bounds.east - params.bounds.west);
  const normYNorth = latToMercatorNormY(params.bounds.north);
  const normYSouth = latToMercatorNormY(params.bounds.south);
  const normLatSpan = Math.max(0.000002, Math.abs(normYSouth - normYNorth));

  const zoomX = Math.log2((availW * 360) / (256 * lngSpan));
  const zoomY = Math.log2(availH / (256 * normLatSpan));
  const rawZoom = Math.min(zoomX, zoomY);

  return Math.max(3, Math.min(maxZoom, rawZoom));
}

export function computeIndonesiaMinZoom(
  containerWidthPx: number,
  containerHeightPx: number,
): number {
  const raw = computeBoundsFitZoom({
    bounds: INDONESIA_MAP_BOUNDS,
    containerWidthPx,
    containerHeightPx,
    paddingTopLeft: [12, 10],
    paddingBottomRight: [12, 10],
    maxZoom: MAP_MAX_ZOOM,
  });
  // Snap ke kelipatan 0.25 agar zoom-out maksimal menampilkan 1 Indonesia utuh (tidak tembus benua/dunia)
  return Math.max(3.25, Math.min(6, snapZoomUp(raw, MAP_ZOOM_SNAP)));
}

export function computeListMapPadding(
  containerWidthPx: number,
  containerHeightPx: number,
): MapPaddingTuple {
  const isCompact = containerWidthPx < 640;
  const padX = isCompact ? 16 : 20;
  const padTop = containerHeightPx < 220 ? 34 : 42;
  const padBottom = containerHeightPx < 220 ? 14 : 18;
  return {
    topLeft: [padX, padTop],
    bottomRight: [padX, padBottom],
  };
}

export function computeListMapConstraints(params: {
  pins: readonly LatLngPoint[];
  containerWidthPx: number;
  containerHeightPx: number;
}): {
  minZoom: number;
  maxZoom: number;
  maxBounds: GeographicBounds;
  padding: MapPaddingTuple;
} {
  const minZoom = computeIndonesiaMinZoom(
    params.containerWidthPx,
    params.containerHeightPx,
  );
  const pinBounds = computePointsBounds(params.pins);
  const maxBounds = pinBounds
    ? padGeographicBounds(mergeBounds(INDONESIA_MAP_BOUNDS, pinBounds), 0.01, 0.12)
    : INDONESIA_MAP_BOUNDS;

  return {
    minZoom,
    maxZoom: MAP_MAX_ZOOM,
    maxBounds,
    padding: computeListMapPadding(
      params.containerWidthPx,
      params.containerHeightPx,
    ),
  };
}

export function computeRouteDetailConstraints(params: {
  destination: LatLngPoint;
  userCoords: LatLngPoint | null;
  routeCoordinates?: readonly [number, number][] | null;
  containerWidthPx: number;
  containerHeightPx: number;
}): {
  minZoom: number;
  maxZoom: number;
  fitBounds: GeographicBounds | null;
  maxBounds: GeographicBounds;
  padding: MapPaddingTuple;
} {
  const isCompact = params.containerWidthPx < 640;
  const padX = isCompact ? 18 : 22;
  const padding: MapPaddingTuple = {
    topLeft: [padX, 42],
    bottomRight: [padX, 38],
  };
  const indonesiaMinZoom = computeIndonesiaMinZoom(
    params.containerWidthPx,
    params.containerHeightPx,
  );

  if (params.userCoords) {
    const allPoints: LatLngPoint[] = [
      params.userCoords,
      params.destination,
      ...(params.routeCoordinates ?? []).map(([lat, lng]) => ({
        latitude: lat,
        longitude: lng,
      })),
    ];
    const routeBounds =
      computePointsBounds(allPoints) ?? {
        south: Math.min(params.userCoords.latitude, params.destination.latitude),
        west: Math.min(params.userCoords.longitude, params.destination.longitude),
        north: Math.max(params.userCoords.latitude, params.destination.latitude),
        east: Math.max(params.userCoords.longitude, params.destination.longitude),
      };

    const endpointRawZoom = computeBoundsFitZoom({
      bounds: routeBounds,
      containerWidthPx: params.containerWidthPx,
      containerHeightPx: params.containerHeightPx,
      paddingTopLeft: padding.topLeft,
      paddingBottomRight: padding.bottomRight,
      maxZoom: MAP_MAX_ZOOM,
    });

    // Maksimal zoom-out adalah sejauh ujung ke ujung titik saat ini dengan titik tujuan.
    // Jika titik sangat berdekatan, batasi maksimal minZoom di 14.5 agar tetap ada konteks jalan sekitar.
    const snappedEndpointZoom = snapZoomDown(endpointRawZoom, MAP_ZOOM_SNAP);
    const minZoom = Math.max(
      indonesiaMinZoom,
      Math.min(14.5, snappedEndpointZoom),
    );
    const maxBounds = padGeographicBounds(routeBounds, 0.16, 0.008);

    return {
      minZoom,
      maxZoom: MAP_MAX_ZOOM,
      fitBounds: routeBounds,
      maxBounds,
      padding,
    };
  }

  // Saat lokasi GPS belum tersedia / ditolak, batasi maksimal zoom-out di level kota tujuan (tidak keluar ke dunia/blur)
  const localBox: GeographicBounds = {
    south: Math.max(-85, params.destination.latitude - 0.18),
    west: Math.max(-180, params.destination.longitude - 0.22),
    north: Math.min(85, params.destination.latitude + 0.18),
    east: Math.min(180, params.destination.longitude + 0.22),
  };
  return {
    minZoom: Math.max(indonesiaMinZoom, 11),
    maxZoom: MAP_MAX_ZOOM,
    fitBounds: null,
    maxBounds: localBox,
    padding,
  };
}
