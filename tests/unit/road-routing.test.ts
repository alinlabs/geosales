import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChunkedIndices,
  buildPrimaryRouteLabel,
  buildStraightRouteForWaypoints,
  classifyRoadClass,
  clearRoadRouteCache,
  detectIndonesianIslandRegion,
  extractRoadsFromOsrmSteps,
  fetchRoadRouteForWaypoints,
  formatDurationId,
  matchGpsTrailToRoads,
  sampleDirectionArrows,
  simplifyTrailPoints,
  sliceRouteSegmentOnPolyline,
  splitWaypointsByIslandOrJump,
} from '../../src/lib/peta/road-routing';

test('classifyRoadClass mengenali jalan tol, arteri, dan jalan lokal Indonesia', () => {
  assert.equal(classifyRoadClass('Jalan Tol Dalam Kota', 'AH2'), 'tol');
  assert.equal(classifyRoadClass('Tol Jagorawi'), 'tol');
  assert.equal(classifyRoadClass('JORR W2'), 'tol');
  assert.equal(classifyRoadClass('Jl. Jenderal Sudirman'), 'arteri');
  assert.equal(classifyRoadClass('Jl. Gatot Subroto'), 'arteri');
  assert.equal(classifyRoadClass('Jalan Raya Bogor'), 'arteri');
  assert.equal(classifyRoadClass('Jalan Melati Indah'), 'lokal');
  assert.equal(classifyRoadClass(''), 'lokal');
});

test('extractRoadsFromOsrmSteps menggabungkan jarak, menyaring konektor kecil, dan mengurutkan koridor terbesar', () => {
  const roads = extractRoadsFromOsrmSteps([
    {
      steps: [
        { name: 'Jl. Melati', distance: 25, duration: 10 },
        { name: 'Jl. Jenderal Sudirman', distance: 1200, duration: 180 },
        { name: 'Jl. Jenderal Sudirman', distance: 800, duration: 120 },
        { name: 'Jalan Tol Dalam Kota', ref: 'AH2', distance: 3500, duration: 240 },
        { name: '', distance: 150, duration: 30 },
      ],
    },
  ]);

  assert.equal(roads.length, 2);
  assert.equal(roads[0]?.name, 'Jalan Tol Dalam Kota');
  assert.equal(roads[0]?.roadClass, 'tol');
  assert.equal(roads[0]?.distanceKm, 3.5);
  assert.equal(roads[1]?.name, 'Jl. Jenderal Sudirman');
  assert.equal(roads[1]?.roadClass, 'arteri');
  assert.equal(roads[1]?.distanceKm, 2);

  assert.equal(
    buildPrimaryRouteLabel(roads),
    'Jalan Tol Dalam Kota · Jl. Jenderal Sudirman',
  );
});

test('formatDurationId dan buildChunkedIndices berjalan konsisten', () => {
  assert.equal(formatDurationId(null), '-');
  assert.equal(formatDurationId(0.4), '1 mnt');
  assert.equal(formatDurationId(42), '42 mnt');
  assert.equal(formatDurationId(60), '1 jam');
  assert.equal(formatDurationId(95), '1 jam 35 mnt');

  const chunks = buildChunkedIndices(5, 3);
  assert.deepEqual(chunks, [
    [0, 1, 2],
    [2, 3, 4],
  ]);
  assert.deepEqual(buildChunkedIndices(2, 10), [[0, 1]]);
});

test('simplifyTrailPoints mempertahankan titik awal dan akhir serta menyaring duplikat rapat', () => {
  const simplified = simplifyTrailPoints(
    [
      { latitude: -6.2, longitude: 106.8, label: 'Start' },
      { latitude: -6.20001, longitude: 106.80001, label: 'Duplikat' },
      { latitude: -6.21, longitude: 106.81, label: 'Tengah' },
      { latitude: -6.22, longitude: 106.82, label: 'Akhir' },
    ],
    50,
  );
  assert.equal(simplified.length, 3);
  assert.equal(simplified[0]?.label, 'Start');
  assert.equal(simplified[2]?.label, 'Akhir');
});

test('sampleDirectionArrows menghasilkan panah arah dengan bearing valid pada rute panjang', () => {
  const coords: Array<[number, number]> = [
    [-6.2, 106.8],
    [-6.21, 106.8],
    [-6.22, 106.81],
    [-6.23, 106.82],
  ];
  const arrows = sampleDirectionArrows(coords, 4);
  assert.ok(arrows.length >= 1 && arrows.length <= 4);
  for (const a of arrows) {
    assert.ok(a.bearingDeg >= 0 && a.bearingDeg < 360);
  }
});

test('fetchRoadRouteForWaypoints mengembalikan geometri jalan & fallback garis lurus saat gagal', async () => {
  clearRoadRouteCache();
  const waypoints = [
    { latitude: -6.2088, longitude: 106.8456, label: 'Kantor' },
    { latitude: -6.2297, longitude: 106.8295, label: 'Klien A' },
  ];

  const mockSuccessFetch = (async () =>
    new Response(
      JSON.stringify({
        code: 'Ok',
        routes: [
          {
            distance: 4250,
            duration: 780,
            geometry: {
              coordinates: [
                [106.8456, -6.2088],
                [106.84, -6.215],
                [106.835, -6.222],
                [106.8295, -6.2297],
              ],
            },
            legs: [
              {
                distance: 4250,
                duration: 780,
                steps: [
                  { name: 'Jl. Gatot Subroto', distance: 2900, duration: 500 },
                  { name: 'Jl. Rasuna Said', distance: 1350, duration: 280 },
                ],
              },
            ],
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch;

  const okRoute = await fetchRoadRouteForWaypoints(waypoints, {
    fetchImpl: mockSuccessFetch,
    useCache: false,
  });
  assert.equal(okRoute.source, 'osrm_route');
  assert.equal(okRoute.coordinates.length, 4);
  assert.equal(okRoute.distanceKm, 4.25);
  assert.equal(okRoute.durationMinutes, 13);
  assert.equal(okRoute.roads[0]?.name, 'Jl. Gatot Subroto');
  assert.equal(okRoute.legs.length, 1);
  assert.equal(okRoute.legs[0]?.fromLabel, 'Kantor');
  assert.equal(okRoute.legs[0]?.toLabel, 'Klien A');

  const mockFailFetch = (async () => {
    throw new Error('Network down');
  }) as unknown as typeof fetch;
  const fallback = await fetchRoadRouteForWaypoints(waypoints, {
    fetchImpl: mockFailFetch,
    useCache: false,
  });
  assert.equal(fallback.source, 'straight');
  assert.equal(fallback.coordinates.length, 2);
  assert.ok(fallback.distanceKm > 0);
});

test('matchGpsTrailToRoads mendukung OSRM /match untuk jejak rapat dan langsung /route untuk titik jarang', async () => {
  clearRoadRouteCache();
  // Jejak GPS rapat (~250 m antar titik)
  const denseTrace = [
    { latitude: -6.2, longitude: 106.8, label: 'Mulai' },
    { latitude: -6.202, longitude: 106.8, label: 'Titik 2' },
    { latitude: -6.204, longitude: 106.8005, label: 'Titik 3' },
    { latitude: -6.206, longitude: 106.801, label: 'Akhir' },
  ];

  const mockMatchFetch = (async () =>
    new Response(
      JSON.stringify({
        code: 'Ok',
        tracepoints: [
          { location: [106.8, -6.2] },
          { location: [106.8, -6.202] },
          { location: [106.8005, -6.204] },
          { location: [106.801, -6.206] },
        ],
        matchings: [
          {
            distance: 900,
            duration: 180,
            geometry: {
              coordinates: [
                [106.8, -6.2],
                [106.8, -6.202],
                [106.8005, -6.204],
                [106.801, -6.206],
              ],
            },
            legs: [
              {
                distance: 300,
                duration: 60,
                steps: [{ name: 'Jl. M.H. Thamrin', distance: 300, duration: 60 }],
              },
              {
                distance: 300,
                duration: 60,
                steps: [{ name: 'Jalan Tol Dalam Kota', distance: 300, duration: 60 }],
              },
              {
                distance: 300,
                duration: 60,
                steps: [{ name: 'Jalan Tol Dalam Kota', distance: 300, duration: 60 }],
              },
            ],
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch;

  const matched = await matchGpsTrailToRoads(denseTrace, {
    fetchImpl: mockMatchFetch,
    useCache: false,
  });
  assert.equal(matched.source, 'osrm_match');
  assert.equal(matched.matchedPointsRatio, 1);
  assert.equal(matched.coordinates.length, 4);
  assert.equal(matched.legs.length, 3);
  assert.equal(matched.roads.some((r) => r.roadClass === 'tol'), true);

  // Titik rapat tetapi NoMatch -> otomatis fallback ke /route
  const calledDenseUrls: string[] = [];
  const mockNoMatchThenRoute = (async (url: RequestInfo | URL) => {
    const s = String(url);
    calledDenseUrls.push(s);
    if (s.includes('/match/')) {
      return new Response(JSON.stringify({ code: 'NoMatch' }), { status: 200 });
    }
    return new Response(
      JSON.stringify({
        code: 'Ok',
        routes: [
          {
            distance: 950,
            duration: 190,
            geometry: {
              coordinates: [
                [106.8, -6.2],
                [106.8, -6.203],
                [106.801, -6.206],
              ],
            },
            legs: [
              { distance: 475, duration: 95, steps: [{ name: 'Jl. Sudirman', distance: 475, duration: 95 }] },
              { distance: 475, duration: 95, steps: [{ name: 'Jl. Gatot Subroto', distance: 475, duration: 95 }] },
            ],
          },
        ],
      }),
      { status: 200 },
    );
  }) as unknown as typeof fetch;

  const fallbackRouted = await matchGpsTrailToRoads(denseTrace, {
    fetchImpl: mockNoMatchThenRoute,
    useCache: false,
  });
  assert.equal(fallbackRouted.source, 'osrm_route');
  assert.ok(calledDenseUrls.some((u) => u.includes('/match/')));
  assert.ok(calledDenseUrls.some((u) => u.includes('/route/')));
  assert.equal(fallbackRouted.roads.length, 2);

  // Titik jarang (> 600 m antar titik) -> langsung /route tanpa memanggil /match
  const sparseTrace = [
    { latitude: -6.1754, longitude: 106.8272, label: 'Monas' },
    { latitude: -6.224, longitude: 106.809, label: 'SCBD' },
    { latitude: -6.2435, longitude: 106.8635, label: 'Cawang' },
  ];
  const calledSparseUrls: string[] = [];
  const mockRouteOnly = (async (url: RequestInfo | URL) => {
    calledSparseUrls.push(String(url));
    return new Response(
      JSON.stringify({
        code: 'Ok',
        routes: [
          {
            distance: 14000,
            duration: 1200,
            geometry: {
              coordinates: [
                [106.8272, -6.1754],
                [106.809, -6.224],
                [106.8635, -6.2435],
              ],
            },
            legs: [
              { distance: 6500, duration: 550, steps: [{ name: 'Jl. Sudirman', distance: 6500, duration: 550 }] },
              { distance: 7500, duration: 650, steps: [{ name: 'Jalan Tol Dalam Kota', distance: 7500, duration: 650 }] },
            ],
          },
        ],
      }),
      { status: 200 },
    );
  }) as unknown as typeof fetch;
  const sparseRouted = await matchGpsTrailToRoads(sparseTrace, {
    fetchImpl: mockRouteOnly,
    useCache: false,
  });
  assert.equal(sparseRouted.source, 'osrm_route');
  assert.equal(calledSparseUrls.some((u) => u.includes('/match/')), false);
  assert.ok(calledSparseUrls.some((u) => u.includes('/route/')));
});

test('sliceRouteSegmentOnPolyline memotong rute berbelok mengikuti jalan, bukan garis lurus', () => {
  // Rute berbentuk huruf L (berbelok ke timur di [-6.21, 106.8])
  const routeCoords: Array<[number, number]> = [
    [-6.2, 106.8],
    [-6.205, 106.8],
    [-6.21, 106.8], // titik belok
    [-6.21, 106.805],
    [-6.21, 106.81],
  ];

  // Titik awal di ruas utara-selatan dan titik akhir di ruas barat-timur
  const curved = sliceRouteSegmentOnPolyline(
    routeCoords,
    [-6.205, 106.8001],
    [-6.2099, 106.805],
  );
  assert.equal(curved.length, 3);
  assert.ok(Math.abs(curved[1]![0] - -6.21) < 1e-6);
  assert.ok(Math.abs(curved[1]![1] - 106.8) < 1e-6);

  // Kedua titik berada di dalam satu segmen lurus -> terproyeksi tepat di atas jalan
  const singleSeg = sliceRouteSegmentOnPolyline(
    [
      [-6.2, 106.8],
      [-6.21, 106.8],
    ],
    [-6.202, 106.8002],
    [-6.207, 106.8002],
  );
  assert.equal(singleSeg.length, 2);
  assert.ok(Math.abs(singleSeg[0]![1] - 106.8) < 1e-5);
  assert.ok(Math.abs(singleSeg[1]![1] - 106.8) < 1e-5);

  // Jalan pulang-pergi menggunakan progress hint untuk memilih arah pulang (bukan berangkat)
  const outAndBack: Array<[number, number]> = [
    [-6.2, 106.8],
    [-6.21, 106.8],
    [-6.22, 106.8], // titik balik ~0.5
    [-6.21, 106.8],
    [-6.2, 106.8],
  ];
  const returnSlice = sliceRouteSegmentOnPolyline(
    outAndBack,
    [-6.212, 106.8],
    [-6.204, 106.8],
    {
      startProgressHint: 0.7,
      endProgressHint: 0.9,
    },
  );
  assert.equal(returnSlice.length, 3);
  assert.ok(returnSlice[0]![0] < returnSlice[1]![0]);
  assert.ok(returnSlice[1]![0] < returnSlice[2]![0]);

  // Bila titik GPS terlalu jauh dari polyline -> gunakan fallbackCoords
  const fallbackCoords: Array<[number, number]> = [
    [-6.3, 107.0],
    [-6.31, 107.01],
  ];
  const far = sliceRouteSegmentOnPolyline(
    routeCoords,
    fallbackCoords[0]!,
    fallbackCoords[1]!,
    { maxSnapDistanceKm: 0.3, fallbackCoords },
  );
  assert.deepEqual(far, fallbackCoords);
});

test('detectIndonesianIslandRegion dan splitWaypointsByIslandOrJump memutus rute lintas pulau dan lompatan jauh', () => {
  assert.equal(detectIndonesianIslandRegion(-7.21162, 112.72914), 'jawa');
  assert.equal(detectIndonesianIslandRegion(-8.69894, 115.17264), 'bali_nusra');
  assert.equal(detectIndonesianIslandRegion(-1.26412, 116.86738), 'kalimantan');
  assert.equal(detectIndonesianIslandRegion(-5.13819, 119.41342), 'sulawesi');
  assert.equal(detectIndonesianIslandRegion(3.58184, 98.67421), 'sumatra');
  assert.equal(detectIndonesianIslandRegion(-2.53371, 140.71813), 'maluku_papua');

  const jawaToBali = [
    { latitude: -7.21162, longitude: 112.72914, label: 'Surabaya 1' },
    { latitude: -7.3318, longitude: 112.7621, label: 'Surabaya 2' },
    { latitude: -8.69894, longitude: 115.17264, label: 'Kuta Bali' },
    { latitude: -8.67046, longitude: 115.21263, label: 'Denpasar Bali' },
  ];
  const groups = splitWaypointsByIslandOrJump(jawaToBali);
  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.length, 2);
  assert.equal(groups[1]?.length, 2);

  // Lompatan besar di pulau yang sama (Jakarta -> Surabaya > 180 km) tetap diputus
  const javaJump = splitWaypointsByIslandOrJump([
    { latitude: -6.2088, longitude: 106.8456, label: 'Jakarta' },
    { latitude: -7.2575, longitude: 112.7521, label: 'Surabaya' },
  ]);
  assert.equal(javaJump.length, 2);

  const straightCross = buildStraightRouteForWaypoints(jawaToBali);
  assert.equal(straightCross.source, 'straight');
  assert.equal(straightCross.crossIslandJumpCount, 1);
  assert.equal(straightCross.routeSegments?.length, 2);
  assert.equal(straightCross.legs.length, 2, 'Tidak boleh ada leg menyeberangi selat/laut');
});

test('fetchRoadRouteForWaypoints dan matchGpsTrailToRoads memisah segmen lintas pulau tanpa memanggil OSRM lintas laut', async () => {
  clearRoadRouteCache();
  const calledUrls: string[] = [];
  const mockIslandFetch = (async (url: RequestInfo | URL) => {
    const s = String(url);
    calledUrls.push(s);
    const coordMatch = s.match(/\/driving\/([^?]+)/);
    const pairs = (coordMatch?.[1] ?? '').split(';').map((p) => {
      const [lng, lat] = p.split(',').map(Number);
      return [lng, lat] as [number, number];
    });
    return new Response(
      JSON.stringify({
        code: 'Ok',
        routes: [
          {
            distance: 5000,
            duration: 600,
            geometry: { coordinates: pairs },
            legs: [
              {
                distance: 5000,
                duration: 600,
                steps: [{ name: 'Jl. Arteri Pulau', distance: 5000, duration: 600 }],
              },
            ],
          },
        ],
      }),
      { status: 200 },
    );
  }) as unknown as typeof fetch;

  const crossPoints = [
    { latitude: -1.26412, longitude: 116.86738, label: 'Balikpapan 1' },
    { latitude: -1.23792, longitude: 116.85285, label: 'Balikpapan 2' },
    { latitude: -5.13819, longitude: 119.41342, label: 'Makassar 1' },
    { latitude: -5.14766, longitude: 119.43273, label: 'Makassar 2' },
  ];

  const routed = await fetchRoadRouteForWaypoints(crossPoints, {
    fetchImpl: mockIslandFetch,
    useCache: false,
  });
  assert.equal(calledUrls.length, 2, 'Harus 2 request terpisah per pulau');
  assert.equal(routed.crossIslandJumpCount, 1);
  assert.equal(routed.routeSegments?.length, 2);
  assert.equal(routed.legs.length, 2);

  calledUrls.length = 0;
  const matched = await matchGpsTrailToRoads(crossPoints, {
    fetchImpl: mockIslandFetch,
    useCache: false,
  });
  assert.equal(matched.crossIslandJumpCount, 1);
  assert.equal(matched.routeSegments?.length, 2);
});


