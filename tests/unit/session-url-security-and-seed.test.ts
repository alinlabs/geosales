import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sanitizeAdminLoginTarget } from '../../src/lib/keamanan/admin-route-guard';
import { normalizePersistableRoute } from '../../src/lib/utilitas/route-persistence';
import {
  createSessionForUser,
  verifyAdminSessionFromRequest,
} from '../../src/services/admin-auth';
import {
  NATIONWIDE_KLIEN_EXTRA,
  NATIONWIDE_SALES_GPS_TRAIL,
  NATIONWIDE_SALES_KUNJUNGAN,
  NATIONWIDE_SALES_PRESENSI,
} from '../../src/lib/dev-sandbox/nationwide-enterprise-seed';
import { analyzeGpsRoute } from '../../src/services/sales-logic';
import { splitWaypointsByIslandOrJump } from '../../src/lib/peta/road-routing';
import type {
  GeoMarketingPin,
  SalesGpsPointRecord,
  SalesVisitRecord,
} from '../../src/types/blueprint';

test('sanitizeAdminLoginTarget menolak %40 dan normalizePersistableRoute menghapus kredensial query', () => {
  assert.equal(sanitizeAdminLoginTarget('/auth?identifier=admin%40geosales.my.id'), null);
  assert.equal(sanitizeAdminLoginTarget('/admin/dashboard?email=a%40b.com'), null);
  assert.equal(sanitizeAdminLoginTarget('/admin/sales?password=secret'), '/admin/sales');
  assert.equal(sanitizeAdminLoginTarget('/admin/rute?tab=aktif'), '/admin/rute?tab=aktif');

  const cleaned = normalizePersistableRoute(
    '/admin/sales',
    '?identifier=admin%40geosales.my.id&password=abc&email=x@y.com&token=t123&tab=rute',
  );
  assert.ok(cleaned);
  assert.equal(cleaned.includes('identifier='), false);
  assert.equal(cleaned.includes('password='), false);
  assert.equal(cleaned.includes('email='), false);
  assert.equal(cleaned.includes('token='), false);
  assert.equal(cleaned.includes('%40'), false);
  assert.match(cleaned, /tab=rute/);
});

test('verifyAdminSessionFromRequest membaca semua duplikat cookie gmg_admin_session (host-only dan .geosales.my.id)', () => {
  const minted = createSessionForUser(
    {
      id: 'usr-temp-dev-admin',
      nama: 'Admin Preview',
      email: 'admin@geosales.my.id',
      role: 'super_admin',
      passwordHash: '',
      aktif: true,
      createdAtIso: '2026-12-25T00:00:00.000Z',
      updatedAtIso: '2026-12-25T00:00:00.000Z',
    },
    new Request('http://localhost:3000/auth'),
  );
  const req = new Request('http://localhost:3000/admin', {
    headers: {
      cookie: `gmg_admin_session=stale_old_token_123; gmg_admin_session=${minted.clientToken}`,
    },
  });
  const verified = verifyAdminSessionFromRequest(req);
  assert.ok(verified, 'Sesi valid kedua di header cookie harus tetap diterima');
  assert.equal(verified.user.id, 'usr-temp-dev-admin');
});

test('dataset sandbox nasional mencakup kasus mangkir, macet, diam singkat, offline, belum absen, dan lintas pulau', () => {
  const sampleTrail = JSON.parse(
    fs.readFileSync('public/code/test/sales-gps-trail.json', 'utf8'),
  ).sales_gps_trail as Record<string, unknown>[];
  const sampleVisits = JSON.parse(
    fs.readFileSync('public/code/test/sales-kunjungan.json', 'utf8'),
  ).sales_kunjungan as Record<string, unknown>[];

  const toGps = (row: Record<string, unknown>): SalesGpsPointRecord => ({
    id: String(row.id),
    userId: String(row.user_id),
    userNama: String(row.user_nama),
    tanggal: String(row.tanggal),
    timestampIso: String(row.timestamp_iso),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    accuracyMeters: Number(row.accuracy_meters ?? 15),
    source: (row.source as SalesGpsPointRecord['source']) ?? 'session',
    isOfflineQueued: Boolean(row.is_offline_queued),
    syncedAtIso: row.synced_at_iso ? String(row.synced_at_iso) : undefined,
  });

  const toVisit = (row: Record<string, unknown>): SalesVisitRecord => ({
    id: String(row.id),
    userId: String(row.user_id),
    userNama: String(row.user_nama),
    klienId: row.klien_id ? String(row.klien_id) : undefined,
    klienNama: String(row.klien_nama),
    alamat: String(row.alamat ?? ''),
    latitude: row.latitude !== undefined ? Number(row.latitude) : undefined,
    longitude: row.longitude !== undefined ? Number(row.longitude) : undefined,
    urutan: Number(row.urutan ?? 1),
    status: (row.status as SalesVisitRecord['status']) ?? 'direncanakan',
    jadwalTanggal: String(row.jadwal_tanggal),
    jamRencana: String(row.jam_rencana ?? '09:00'),
    hasilKunjungan: String(row.hasil_kunjungan ?? ''),
    createdAtIso: String(row.created_at_iso ?? ''),
    updatedAtIso: String(row.updated_at_iso ?? ''),
  });

  const allGps = [...sampleTrail, ...NATIONWIDE_SALES_GPS_TRAIL].map(toGps);
  const allVisits = [...sampleVisits, ...NATIONWIDE_SALES_KUNJUNGAN].map(toVisit);
  const allPins = NATIONWIDE_KLIEN_EXTRA.map((row) => ({
    id: String(row.id),
    namaLokasi: String(row.nama_lokasi),
    latitude: Number(row.garis_lintang),
    longitude: Number(row.garis_bujur),
  })) as GeoMarketingPin[];

  // 1. Sales Preview (Dev) hari ini: diam singkat + macet + mangkir + offline queue
  const devGps = allGps.filter(
    (g) => g.userId === 'usr-temp-dev-sales' && g.tanggal === '2026-12-25',
  );
  const devVisits = allVisits.filter(
    (v) => v.userId === 'usr-temp-dev-sales' && v.jadwalTanggal === '2026-12-25',
  );
  const devAnalysis = analyzeGpsRoute(devGps, devVisits, allPins);
  assert.ok(devAnalysis.mangkirCount >= 1, 'Sales Preview harus punya indikasi mangkir');
  assert.ok(devAnalysis.trafficSegments.length >= 1, 'Sales Preview harus punya segmen macet');
  assert.ok(devAnalysis.offlinePointCount >= 1, 'Sales Preview harus punya titik offline');
  assert.ok(
    devAnalysis.stops.some((s) => s.matchStatus === 'tidak_terjadwal'),
    'Sales Preview harus punya titik diam singkat',
  );

  // 2. Sales Preview H-1: lintas pulau Jawa -> Bali
  const devH1 = allGps.filter(
    (g) => g.userId === 'usr-temp-dev-sales' && g.tanggal === '2026-12-24',
  );
  assert.equal(splitWaypointsByIslandOrJump(devH1).length, 2);

  // 3. Regional Admin test cases
  const jabarAnalysis = analyzeGpsRoute(
    allGps.filter((g) => g.userId === 'usr-sales-jabar' && g.tanggal === '2026-12-25'),
    allVisits.filter((v) => v.userId === 'usr-sales-jabar' && v.jadwalTanggal === '2026-12-25'),
    allPins,
  );
  assert.ok(jabarAnalysis.mangkirCount >= 1, 'Rizky (Jabar) harus terdeteksi mangkir');

  const jatengAnalysis = analyzeGpsRoute(
    allGps.filter((g) => g.userId === 'usr-sales-jateng' && g.tanggal === '2026-12-25'),
    allVisits.filter((v) => v.userId === 'usr-sales-jateng' && v.jadwalTanggal === '2026-12-25'),
    allPins,
  );
  assert.ok(jatengAnalysis.mangkirCount >= 1, 'Bagus (Jateng) harus terdeteksi mangkir');
  assert.ok(jatengAnalysis.offlinePointCount >= 1, 'Bagus (Jateng) harus punya offline point');
  assert.ok(jatengAnalysis.maxGapMinutes >= 30, 'Bagus (Jateng) harus punya jeda sinyal >= 30 mnt');

  const bantenAnalysis = analyzeGpsRoute(
    allGps.filter((g) => g.userId === 'usr-sales-jabodetabek' && g.tanggal === '2026-12-25'),
    allVisits.filter((v) => v.userId === 'usr-sales-jabodetabek' && v.jadwalTanggal === '2026-12-25'),
    allPins,
  );
  assert.ok(bantenAnalysis.trafficSegments.length >= 1, 'Nadia (Banten) harus punya segmen macet');

  const sumselHasPresensi = NATIONWIDE_SALES_PRESENSI.some(
    (p) => p.user_id === 'usr-sales-sumsel' && p.tanggal === '2026-12-25',
  );
  assert.equal(sumselHasPresensi, false, 'Dian (Sumsel) sengaja belum absen untuk uji mangkir');

  const jatimGps = allGps.filter(
    (g) => g.userId === 'usr-sales-jatim' && g.tanggal === '2026-12-25',
  );
  assert.equal(splitWaypointsByIslandOrJump(jatimGps).length, 2, 'Bambang harus lintas pulau Jawa -> Bali');

  const kaltimGps = allGps.filter(
    (g) => g.userId === 'usr-sales-kalimantan' && g.tanggal === '2026-12-25',
  );
  assert.equal(splitWaypointsByIslandOrJump(kaltimGps).length, 2, 'Hendra harus lintas pulau Kalimantan -> Sulawesi');
  const kaltimAnalysis = analyzeGpsRoute(
    kaltimGps,
    allVisits.filter((v) => v.userId === 'usr-sales-kalimantan' && v.jadwalTanggal === '2026-12-25'),
    allPins,
  );
  assert.ok(kaltimAnalysis.mangkirCount >= 1, 'Hendra harus terdeteksi mangkir di Makassar');
});
