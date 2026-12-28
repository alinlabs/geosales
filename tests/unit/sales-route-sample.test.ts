import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  analyzeGpsRoute,
  buildSyncedGpsPoints,
  computeRouteTimeComparison,
  computeTrailDistanceKm,
  detectRouteStops,
  GPS_ROUTE_POLL_INTERVAL_MS,
  isValidLatitudeLongitude,
} from '../../src/services/sales-logic';

test('data sample kunjungan, presensi, dan jejak GPS rute sales membentuk rute lengkap dan 4 titik singgah terverifikasi', () => {
  const visitsJson = JSON.parse(
    fs.readFileSync('public/code/test/sales-kunjungan.json', 'utf8'),
  ) as {
    sales_kunjungan: Array<{
      id: string;
      urutan: number;
      klien_nama: string;
      latitude: number;
      longitude: number;
      status: string;
      check_in_at_iso: string | null;
    }>;
  };

  const presensiJson = JSON.parse(
    fs.readFileSync('public/code/test/sales-presensi.json', 'utf8'),
  ) as {
    sales_presensi: Array<{
      id: string;
      tipe: string;
      latitude: number;
      longitude: number;
    }>;
  };

  const gpsJson = JSON.parse(
    fs.readFileSync('public/code/test/sales-gps-trail.json', 'utf8'),
  ) as {
    sales_gps_trail: Array<{
      id: string;
      tanggal: string;
      timestamp_iso: string;
      latitude: number;
      longitude: number;
      source: string;
    }>;
  };

  assert.ok(visitsJson.sales_kunjungan.length >= 3);
  assert.ok(presensiJson.sales_presensi.length >= 2);
  assert.ok(gpsJson.sales_gps_trail.length >= 15);

  // Semua koordinat valid dan terurut kronologis
  const gpsPoints = gpsJson.sales_gps_trail.map((row) => {
    assert.equal(isValidLatitudeLongitude(row.latitude, row.longitude), true);
    return {
      id: row.id,
      timestampIso: row.timestamp_iso,
      latitude: row.latitude,
      longitude: row.longitude,
    };
  });
  for (let i = 1; i < gpsPoints.length; i += 1) {
    assert.ok(
      gpsPoints[i]!.timestampIso > gpsPoints[i - 1]!.timestampIso,
      'Titik GPS sample harus terurut kronologis',
    );
  }

  // Jarak total rute melampaui 35 km (Jakarta Selatan -> Bekasi Selatan -> Cikarang)
  const distKm = computeTrailDistanceKm(gpsPoints);
  assert.ok(distKm > 35, `Jarak rute sample terlalu pendek: ${distKm.toFixed(1)} km`);

  // Deteksi titik singgah menghasilkan 3 sesuai_rencana + 1 tidak_terjadwal
  const planned = visitsJson.sales_kunjungan.map((v) => ({
    id: v.id,
    klienNama: v.klien_nama,
    latitude: v.latitude,
    longitude: v.longitude,
  }));
  const stops = detectRouteStops(gpsPoints, planned, [], {
    radiusMeters: 150,
    minDwellMinutes: 3,
  });

  assert.equal(stops.length, 4);
  assert.equal(stops.filter((s) => s.matchStatus === 'sesuai_rencana').length, 3);
  assert.equal(stops.filter((s) => s.matchStatus === 'tidak_terjadwal').length, 1);
  assert.ok(stops.every((s) => s.durasiMenit >= 15));

  const routeViewSrc = fs.readFileSync(
    'src/pages/admin/sales/components/sales-route-monitor-view.tsx',
    'utf8',
  );
  assert.match(routeViewSrc, /analyzeGpsRoute/);
  assert.match(routeViewSrc, /gpsPrefs\.minDwellMinutes/);
  assert.doesNotMatch(routeViewSrc, /minDwellMinutes:\s*0/);

  const rutePageSrc = fs.readFileSync('src/pages/admin/rute/route.tsx', 'utf8');
  assert.match(rutePageSrc, /SalesRouteMonitorView/);

  // Pastikan idb-store mengimpor dan melakukan seed sales-gps-trail.json serta menyelaraskan tanggal ke hari ini
  const idbStoreSrc = fs.readFileSync('src/lib/dev-sandbox/idb-store.ts', 'utf8');
  assert.match(idbStoreSrc, /sales-gps-trail\.json/);
  assert.match(idbStoreSrc, /saveSalesGpsPointsBatch/);
  assert.match(idbStoreSrc, /rewriteIsoDateToToday/);
  assert.match(idbStoreSrc, /gmg_sales_gps_trail_v1/);

  // Pastikan schema.sql dan seed-sales-gps-trail.sql selaras dengan JSON
  const schemaSql = fs.readFileSync('public/code/cloudflare/schema.sql', 'utf8');
  assert.match(schemaSql, /CREATE TABLE IF NOT EXISTS sales_gps_trail/);
  assert.match(schemaSql, /is_offline_queued/);
  assert.match(schemaSql, /idx_sales_gps_trail_tanggal/);
  assert.match(schemaSql, /idx_sales_gps_trail_user/);

  const seedGpsSql = fs.readFileSync('public/code/cloudflare/seed-sales-gps-trail.sql', 'utf8');
  assert.match(seedGpsSql, /INSERT OR IGNORE INTO sales_gps_trail/);
  assert.equal((seedGpsSql.match(/'gps-sample-\d+'/g) ?? []).length, 18);

  // Pastikan semua status di sales-kunjungan.json mematuhi CHECK constraint SQL
  for (const v of visitsJson.sales_kunjungan) {
    assert.ok(['direncanakan', 'check_in', 'selesai', 'batal'].includes(v.status));
  }

  // Pastikan interval polling GPS 3 menit dan antrean offline terpasang di AdminLayout
  assert.equal(GPS_ROUTE_POLL_INTERVAL_MS, 3 * 60 * 1000);
  const layoutSrc = fs.readFileSync('src/components/layout/admin-layout.tsx', 'utf8');
  assert.match(layoutSrc, /readGpsRoutePrefs/);
  assert.match(layoutSrc, /buildSyncedGpsPoints/);
  assert.match(layoutSrc, /enqueueOfflineGpsPoint/);
  assert.match(layoutSrc, /flushOfflinePoints/);
});

test('sinkronisasi offline menjaga waktu perekaman asli (timestampIso) dan membedakan macet vs diam 50 meter di luar lokasi update', () => {
  const queuedOffline = [
    {
      id: 'off-1',
      timestampIso: '2026-12-25T02:00:00.000Z',
      latitude: -6.2,
      longitude: 106.8,
    },
    {
      id: 'off-2',
      timestampIso: '2026-12-25T02:03:00.000Z',
      latitude: -6.2015,
      longitude: 106.8,
    },
  ];
  const synced = buildSyncedGpsPoints(queuedOffline, '2026-12-25T03:00:00.000Z');
  assert.equal(synced[0]!.timestampIso, '2026-12-25T02:00:00.000Z');
  assert.equal(synced[1]!.timestampIso, '2026-12-25T02:03:00.000Z');
  assert.equal(synced[0]!.isOfflineQueued, true);
  assert.equal(synced[0]!.syncedAtIso, '2026-12-25T03:00:00.000Z');

  // Rute uji:
  // 1) Titik macet (bergerak maju ~160m per 3 menit = ~3.2 km/jam)
  // 2) Titik diam 15 menit dalam radius 50m di LUAR lokasi kunjungan/update (mangkir potensial)
  // 3) Titik diam 15 menit dalam radius 50m di LOKASI UPDATE (presensi/check-in)
  const trail = [
    { id: 'm1', timestampIso: '2026-12-25T01:00:00.000Z', latitude: -6.2, longitude: 106.8, isOfflineQueued: true, syncedAtIso: '2026-12-25T02:00:00.000Z' },
    { id: 'm2', timestampIso: '2026-12-25T01:03:00.000Z', latitude: -6.2015, longitude: 106.8 },
    { id: 'm3', timestampIso: '2026-12-25T01:06:00.000Z', latitude: -6.203, longitude: 106.8 },
    // Diam di luar lokasi update (~20m drift selama 15 menit; didahului jalan lancar ~20 km/jam dari m3 -> s1)
    { id: 's1', timestampIso: '2026-12-25T01:10:00.000Z', latitude: -6.21, longitude: 106.81 },
    { id: 's2', timestampIso: '2026-12-25T01:15:00.000Z', latitude: -6.2101, longitude: 106.8101 },
    { id: 's3', timestampIso: '2026-12-25T01:25:00.000Z', latitude: -6.21005, longitude: 106.81005 },
    // Diam di lokasi update / check-in (jeda 25 menit dari s3 -> u1)
    { id: 'u1', timestampIso: '2026-12-25T01:50:00.000Z', latitude: -6.23, longitude: 106.83 },
    { id: 'u2', timestampIso: '2026-12-25T02:05:00.000Z', latitude: -6.23005, longitude: 106.83002 },
  ];

  const analysis = analyzeGpsRoute(
    trail,
    [],
    [],
    [{ id: 'upd-1', label: 'Lokasi Presensi Masuk', latitude: -6.23, longitude: 106.83 }],
    {
      stationaryRadiusMeters: 50,
      visitMatchRadiusMeters: 150,
      minDwellMinutes: 5,
      trafficMaxSpeedKmh: 12,
    },
  );

  // Segmen macet terdeteksi dari m1 -> m2 -> m3 (~3.3 km/jam, 6 menit)
  assert.equal(analysis.trafficSegments.length, 1);
  assert.equal(analysis.trafficSegments[0]!.durasiMenit, 6);
  assert.ok(analysis.trafficSegments[0]!.avgSpeedKmh > 1 && analysis.trafficSegments[0]!.avgSpeedKmh <= 12);

  // Titik diam terdeteksi tepat 2: 1 tidak terjadwal (di luar update) + 1 sesuai lokasi update
  assert.equal(analysis.stops.length, 2);
  assert.equal(analysis.stops[0]!.matchStatus, 'tidak_terjadwal');
  assert.equal(analysis.stops[0]!.durasiMenit, 15);
  assert.ok(analysis.stops[0]!.maxRadiusMeters <= 50);
  assert.equal(analysis.stops[1]!.matchStatus, 'sesuai_rencana');
  assert.equal(analysis.stops[1]!.matchedLabel, 'Lokasi Presensi Masuk');

  // Statistik offline & jeda sinyal
  assert.equal(analysis.offlinePointCount, 1);
  assert.equal(analysis.delayedSyncCount, 1);
  assert.equal(analysis.maxGapMinutes, 25);
});

test('checkpoint customer baru, eskalasi mangkir 30 menit / 50m, dan perbandingan estimasi vs waktu real', () => {
  const trail = [
    // Diam 12 menit di checkpoint customer baru (dalam radius 100 m)
    { id: 'nc1', timestampIso: '2026-12-25T01:00:00.000Z', latitude: -6.2, longitude: 106.8 },
    { id: 'nc2', timestampIso: '2026-12-25T01:12:00.000Z', latitude: -6.2004, longitude: 106.8002 },
    // Bergerak lambat / macet 12 menit menuju titik berikutnya
    { id: 'tr1', timestampIso: '2026-12-25T01:16:00.000Z', latitude: -6.202, longitude: 106.802 },
    { id: 'tr2', timestampIso: '2026-12-25T01:20:00.000Z', latitude: -6.2035, longitude: 106.8035 },
    { id: 'tr3', timestampIso: '2026-12-25T01:24:00.000Z', latitude: -6.205, longitude: 106.805 },
    // Diam 35 menit dalam radius 50m di LUAR checkpoint klien/customer baru -> mangkir
    { id: 'mk1', timestampIso: '2026-12-25T01:30:00.000Z', latitude: -6.23, longitude: 106.83 },
    { id: 'mk2', timestampIso: '2026-12-25T01:45:00.000Z', latitude: -6.2301, longitude: 106.83008 },
    { id: 'mk3', timestampIso: '2026-12-25T02:05:00.000Z', latitude: -6.23005, longitude: 106.83004 },
    // Tiba di checkpoint customer sudah ada
    { id: 'ec1', timestampIso: '2026-12-25T02:20:00.000Z', latitude: -6.25, longitude: 106.85 },
    { id: 'ec2', timestampIso: '2026-12-25T02:35:00.000Z', latitude: -6.2502, longitude: 106.8502 },
  ];

  const plannedVisits = [
    {
      id: 'v-new',
      mitraId: 'mitra-1',
      userId: 'u1',
      userNama: 'Budi Sales',
      klienNama: 'Prospek Toko Baru',
      tipeCheckpoint: 'new_customer' as const,
      alamat: 'Jl. Prospek',
      latitude: -6.2001,
      longitude: 106.8001,
      jadwalTanggal: '2026-12-25',
      jamRencana: '08:00',
      urutan: 1,
      status: 'selesai' as const,
      checkInAtIso: '2026-12-25T01:00:00.000Z',
      checkOutAtIso: '2026-12-25T01:12:00.000Z',
      catatan: '',
      hasilKunjungan: 'Survei lokasi selesai',
      createdAtIso: '2026-12-25T00:00:00.000Z',
      updatedAtIso: '2026-12-25T01:12:00.000Z',
    },
    {
      id: 'v-old',
      mitraId: 'mitra-1',
      userId: 'u1',
      userNama: 'Budi Sales',
      klienId: 'klien-existing-1',
      klienNama: 'PT Klien Lama',
      tipeCheckpoint: 'existing_client' as const,
      alamat: 'Jl. Lama',
      latitude: -6.25,
      longitude: 106.85,
      jadwalTanggal: '2026-12-25',
      jamRencana: '09:20',
      urutan: 2,
      status: 'selesai' as const,
      checkInAtIso: '2026-12-25T02:20:00.000Z',
      checkOutAtIso: '2026-12-25T02:35:00.000Z',
      catatan: '',
      hasilKunjungan: 'Follow up kontrak',
      createdAtIso: '2026-12-25T00:00:00.000Z',
      updatedAtIso: '2026-12-25T02:35:00.000Z',
    },
  ];

  const analysis = analyzeGpsRoute(trail, plannedVisits, [], [], {
    existingClientRadiusMeters: 150,
    newCustomerRadiusMeters: 100,
    mangkirRadiusMeters: 50,
    mangkirMinutes: 30,
    minDwellMinutes: 5,
    trafficMaxSpeedKmh: 12,
  });

  assert.equal(analysis.newCustomerCount, 1);
  assert.equal(analysis.mangkirCount, 1);
  assert.equal(analysis.stops.find((s) => s.matchStatus === 'customer_baru')?.matchedLabel, 'Prospek Toko Baru');
  assert.equal(analysis.stops.find((s) => s.matchStatus === 'mangkir')?.durasiMenit, 35);
  assert.equal(analysis.stops.find((s) => s.matchStatus === 'sesuai_rencana')?.matchedLabel, 'PT Klien Lama');

  // Perbandingan waktu tempuh: leg 1->2 jarak ~7.8 km @ 30 km/jam ≈ 16 menit, real 68 menit -> mangkir
  const comparison = computeRouteTimeComparison({
    orderedVisits: plannedVisits,
    gpsPoints: trail,
    trafficSegments: analysis.trafficSegments,
    stops: analysis.stops,
    totalDistanceKm: computeTrailDistanceKm(trail),
    normalAvgSpeedKmh: 30,
    delayToleranceMinutes: 15,
  });

  assert.equal(comparison.legs.length, 1);
  assert.equal(comparison.legs[0]!.actualMinutes, 68);
  assert.ok(comparison.legs[0]!.estimatedMinutes >= 10 && comparison.legs[0]!.estimatedMinutes <= 25);
  assert.equal(comparison.legs[0]!.isLate, true);
  assert.equal(comparison.legs[0]!.autoIndicator, 'mangkir');
  assert.equal(comparison.isTotalLate, true);
  assert.equal(comparison.totalAutoIndicator, 'mangkir');

  // Jika tidak ada mangkir tapi ada macet -> indikasi macet
  const macetOnly = computeRouteTimeComparison({
    orderedVisits: plannedVisits,
    gpsPoints: trail,
    trafficSegments: [
      {
        id: 't1',
        startIso: '2026-12-25T01:16:00.000Z',
        endIso: '2026-12-25T01:40:00.000Z',
        durasiMenit: 24,
        jarakMeter: 1500,
        avgSpeedKmh: 3.8,
        startLat: -6.202,
        startLon: 106.802,
        endLat: -6.21,
        endLon: 106.81,
        coordinates: [[-6.202, 106.802], [-6.21, 106.81]],
      },
    ],
    stops: analysis.stops.filter((s) => s.matchStatus !== 'mangkir'),
    totalDistanceKm: computeTrailDistanceKm(trail),
    normalAvgSpeedKmh: 30,
    delayToleranceMinutes: 15,
  });
  assert.equal(macetOnly.legs[0]!.autoIndicator, 'macet');

  // Jika terlambat tanpa macet maupun mangkir -> perlu_penjelasan
  const unexplained = computeRouteTimeComparison({
    orderedVisits: plannedVisits,
    gpsPoints: trail,
    trafficSegments: [],
    stops: analysis.stops.filter((s) => s.matchStatus !== 'mangkir'),
    totalDistanceKm: computeTrailDistanceKm(trail),
    normalAvgSpeedKmh: 30,
    delayToleranceMinutes: 15,
  });
  assert.equal(unexplained.legs[0]!.autoIndicator, 'perlu_penjelasan');
});
