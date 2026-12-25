import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INDONESIA_MAP_BOUNDS,
  MAP_MAX_BOUNDS_VISCOSITY,
  MAP_MAX_ZOOM,
  MAP_TILE_MAX_NATIVE_ZOOM,
  MAP_ZOOM_SNAP,
  computeBoundsFitZoom,
  computeIndonesiaMinZoom,
  computeListMapConstraints,
  computePointsBounds,
  computeRouteDetailConstraints,
} from '../../src/lib/peta/map-bounds.ts';

test('konstanta peta mencegah blur over-zoom dan memaksa batas solid', () => {
  assert.equal(MAP_TILE_MAX_NATIVE_ZOOM, 16);
  assert.equal(MAP_MAX_ZOOM, 16);
  assert.equal(MAP_ZOOM_SNAP, 0.25);
  assert.equal(MAP_MAX_BOUNDS_VISCOSITY, 1.0);
});

test('computeIndonesiaMinZoom mengunci zoom-out maksimal hanya 1 Indonesia', () => {
  const desktopMin = computeIndonesiaMinZoom(1200, 400);
  const mobileMin = computeIndonesiaMinZoom(390, 260);

  assert.ok(desktopMin >= 4.75 && desktopMin <= 5.5);
  assert.ok(mobileMin >= 3.25 && mobileMin <= 4.5);
  assert.equal((desktopMin / MAP_ZOOM_SNAP) % 1, 0);
  assert.equal((mobileMin / MAP_ZOOM_SNAP) % 1, 0);
});

test('computeListMapConstraints menjaga maxBounds pada 1 Indonesia dan padding aman untuk kontrol kiri', () => {
  const pins = [
    { latitude: -6.2088, longitude: 106.8456 },
    { latitude: -7.2575, longitude: 112.7521 },
  ];
  const constraints = computeListMapConstraints({
    pins,
    containerWidthPx: 1152,
    containerHeightPx: 384,
  });

  assert.equal(constraints.maxZoom, 16);
  assert.ok(constraints.minZoom >= 4.75);
  assert.ok(constraints.maxBounds.west <= INDONESIA_MAP_BOUNDS.west);
  assert.ok(constraints.maxBounds.east >= INDONESIA_MAP_BOUNDS.east);
  assert.ok(constraints.maxBounds.south <= INDONESIA_MAP_BOUNDS.south);
  assert.ok(constraints.maxBounds.north >= INDONESIA_MAP_BOUNDS.north);
  assert.equal(constraints.padding.topLeft[0], constraints.padding.bottomRight[0]);
  assert.ok(constraints.padding.topLeft[0] >= 16 && constraints.padding.topLeft[0] <= 24);
  assert.ok(constraints.padding.topLeft[1] >= 28);
});

test('computePointsBounds dan computeBoundsFitZoom menghasilkan zoom ujung titik ke ujung titik', () => {
  const bounds = computePointsBounds([
    { latitude: -6.1754, longitude: 106.8272 },
    { latitude: -6.2383, longitude: 106.9756 },
  ]);
  assert.ok(bounds !== null);

  const fitZoom = computeBoundsFitZoom({
    bounds,
    containerWidthPx: 900,
    containerHeightPx: 360,
    paddingTopLeft: [52, 34],
    paddingBottomRight: [24, 18],
  });

  assert.ok(fitZoom > 11 && fitZoom < 14);
});

test('computeRouteDetailConstraints mengunci zoom-out maksimal sejauh ujung titik saat ini dan titik klien/mitra', () => {
  const jakartaCenter = { latitude: -6.2088, longitude: 106.8456 };
  const bekasiClient = { latitude: -6.2383, longitude: 106.9756 };
  const surabayaClient = { latitude: -7.2575, longitude: 112.7521 };
  const indonesiaMin = computeIndonesiaMinZoom(900, 400);

  const shortRoute = computeRouteDetailConstraints({
    destination: bekasiClient,
    userCoords: jakartaCenter,
    containerWidthPx: 900,
    containerHeightPx: 400,
  });

  const longRoute = computeRouteDetailConstraints({
    destination: surabayaClient,
    userCoords: jakartaCenter,
    containerWidthPx: 900,
    containerHeightPx: 400,
  });

  const samePointRoute = computeRouteDetailConstraints({
    destination: jakartaCenter,
    userCoords: jakartaCenter,
    containerWidthPx: 900,
    containerHeightPx: 400,
  });

  assert.ok(shortRoute.minZoom > longRoute.minZoom);
  assert.ok(longRoute.minZoom >= indonesiaMin);
  assert.ok(shortRoute.minZoom >= 12 && shortRoute.minZoom <= 14.5);
  assert.ok(samePointRoute.minZoom <= 14.5);
  assert.ok(shortRoute.fitBounds !== null);
  assert.ok(shortRoute.maxBounds.west < jakartaCenter.longitude);
  assert.ok(shortRoute.maxBounds.east > bekasiClient.longitude);

  const detourRoute = computeRouteDetailConstraints({
    destination: bekasiClient,
    userCoords: jakartaCenter,
    routeCoordinates: [
      [jakartaCenter.latitude, jakartaCenter.longitude],
      [-6.35, 106.9],
      [bekasiClient.latitude, bekasiClient.longitude],
    ],
    containerWidthPx: 900,
    containerHeightPx: 400,
  });

  assert.ok(detourRoute.fitBounds !== null);
  assert.ok(detourRoute.fitBounds.south <= -6.35);
});

test('computeRouteDetailConstraints tetap membatasi zoom-out level kota bila GPS belum tersedia', () => {
  const noGps = computeRouteDetailConstraints({
    destination: { latitude: -6.2088, longitude: 106.8456 },
    userCoords: null,
    containerWidthPx: 900,
    containerHeightPx: 400,
  });

  assert.equal(noGps.fitBounds, null);
  assert.ok(noGps.minZoom >= 11);
  assert.ok(noGps.maxBounds.east - noGps.maxBounds.west < 1);
});
