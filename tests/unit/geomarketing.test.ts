import test from 'node:test';
import assert from 'node:assert/strict';
import { BLUEPRINT_GEOMARKETING_SEED } from '../fixtures/geomarketing-seed';
import {
  resetAdminAuthStoreForTest,
  type VerifiedAdminSession,
} from '@/services/admin-auth';
import { clearAuditLogsForTest } from '@/services/audit-log';
import {
  listCrmForAdmin,
  resetBlueprintPortalStoreForTest,
  upsertCrmRecordFromAdmin,
} from '@/services/blueprint-portal-store';
import {
  computeGeoMarketingMapStats,
  createGeoMarketingPin,
  filterGeoMarketingPins,
  formatCoordinateString,
  isValidLatitudeLongitude,
  mergeGeoMarketingPins,
  parseCoordinatePair,
  resolveCityDefaultCoords,
} from '@/services/geomarketing-logic';
import type { CrmRecord } from '@/types/blueprint';

test('validasi & parsing koordinat GeoMarketing menerima koma/titik desimal dan menolak koordinat di luar batas', () => {
  const valid = parseCoordinatePair('-6,2614934', '106,8106008');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.latitude, -6.261493);
    assert.equal(valid.longitude, 106.810601);
    assert.equal(
      formatCoordinateString(valid.latitude, valid.longitude),
      '-6.26149, 106.81060',
    );
  }

  assert.equal(isValidLatitudeLongitude(-6.2, 106.8), true);
  assert.equal(isValidLatitudeLongitude(95, 106.8), false);
  assert.equal(isValidLatitudeLongitude(-6.2, 185), false);
  assert.equal(isValidLatitudeLongitude(NaN, 106.8), false);

  const badLat = parseCoordinatePair('-95', '106.8');
  assert.equal(badLat.ok, false);

  const empty = parseCoordinatePair('', '106.8');
  assert.equal(empty.ok, false);
});

test('preset koordinat kota Indonesia memetakan kota bisnis utama secara akurat', () => {
  const jaksel = resolveCityDefaultCoords('Jakarta Selatan');
  assert.ok(jaksel);
  assert.equal(jaksel.matchedCity, 'Jakarta Selatan');

  const cikarang = resolveCityDefaultCoords('Kawasan Jababeka Cikarang');
  assert.ok(cikarang);
  assert.equal(cikarang.matchedCity, 'Kab. Bekasi');

  const surabaya = resolveCityDefaultCoords('Surabaya');
  assert.ok(surabaya);
  assert.equal(surabaya.matchedCity, 'Surabaya');

  const unknown = resolveCityDefaultCoords('Kota Fiktif Antartika');
  assert.equal(unknown, null);
});

test('createGeoMarketingPin memvalidasi input dan menghasilkan objek titik koordinat lengkap', () => {
  const invalidNama = createGeoMarketingPin({
    namaLokasi: 'A',
    kategori: 'calon_pelanggan',
    industri: 'Manufaktur',
    kotaProvinsi: 'Karawang',
    latitude: -6.32273,
    longitude: 107.337579,
    createdByNama: 'Admin',
  });
  assert.equal(invalidNama.ok, false);

  const validPin = createGeoMarketingPin({
    namaLokasi: 'PT Delta Presisi Karawang',
    kategori: 'calon_pelanggan',
    industri: 'Manufaktur Otomotif',
    kotaProvinsi: 'Karawang',
    alamatSingkat: 'Kawasan KIIC Lot B-12',
    kontakPic: 'Pak Arif (Procurement)',
    divisiMinat: 'gmg_technology',
    estimasiNilaiJutaRp: 145,
    latitude: -6.32273,
    longitude: 107.337579,
    catatanLapangan: 'Survei jaringan CCTV dan server lokal.',
    createdByNama: 'Harry Manaek Gultom',
    nowIso: '2026-12-12T10:00:00.000Z',
  });

  assert.equal(validPin.ok, true);
  if (validPin.ok) {
    assert.equal(validPin.pin.namaLokasi, 'PT Delta Presisi Karawang');
    assert.equal(validPin.pin.latitude, -6.32273);
    assert.equal(validPin.pin.longitude, 107.337579);
    assert.equal(validPin.pin.estimasiNilaiJutaRp, 145);
  }
});

test('seed GeoMarketing, mergeGeoMarketingPins, filter, dan statistik peta bekerja konsisten', () => {
  assert.equal(BLUEPRINT_GEOMARKETING_SEED.length, 6);
  for (const seedPin of BLUEPRINT_GEOMARKETING_SEED) {
    assert.equal(
      isValidLatitudeLongitude(seedPin.latitude, seedPin.longitude),
      true,
    );
  }

  const crmRecords: CrmRecord[] = [
    {
      // Duplikat nama dengan seed (harus di-skip agar tidak ganda di peta)
      id: 'crm-dup',
      kategori: 'calon_pelanggan',
      namaEntitas: BLUEPRINT_GEOMARKETING_SEED[1]!.namaLokasi,
      industri: 'Manufaktur',
      kotaProvinsi: 'Kab. Bekasi',
      kontakPic: 'Hendra',
      divisiMinat: 'gmg_technology',
      skemaMinat: 'jual_putus_tender',
      statusPipeline: 'negosiasi',
      estimasiNilaiJutaRp: 175,
      historyKerjasama: '',
      isPerusahaanBesar: false,
      apnNote: '',
      dukunganMitra: '',
      createdByUserId: 'u1',
      createdByNama: 'Sales 1',
      createdAtIso: '2026-12-10T00:00:00.000Z',
      updatedAtIso: '2026-12-10T00:00:00.000Z',
    },
    {
      // CRM baru dengan koordinat eksplisit
      id: 'crm-explicit',
      kategori: 'pelanggan',
      namaEntitas: 'PT Semarang Distribusi',
      industri: 'Logistik',
      kotaProvinsi: 'Semarang',
      kontakPic: 'Ibu Rina',
      divisiMinat: 'ruangkarya',
      skemaMinat: 'jual_putus_tender',
      statusPipeline: 'aktif_kerjasama',
      estimasiNilaiJutaRp: 90,
      historyKerjasama: 'Renovasi lobby & signage',
      isPerusahaanBesar: false,
      apnNote: '',
      dukunganMitra: '',
      latitude: -6.966667,
      longitude: 110.416664,
      createdByUserId: 'u1',
      createdByNama: 'Sales 1',
      createdAtIso: '2026-12-11T00:00:00.000Z',
      updatedAtIso: '2026-12-11T00:00:00.000Z',
    },
    {
      // CRM baru tanpa koordinat eksplisit tapi punya nama kota dikenal
      id: 'crm-city-derived',
      kategori: 'calon_pelanggan',
      namaEntitas: 'CV Makassar Mandiri',
      industri: 'Ritel',
      kotaProvinsi: 'Makassar',
      kontakPic: 'Pak Yusuf',
      divisiMinat: 'gmg_technology',
      skemaMinat: 'sewa_rental',
      statusPipeline: 'prospek_baru',
      estimasiNilaiJutaRp: 55,
      historyKerjasama: '',
      isPerusahaanBesar: false,
      apnNote: '',
      dukunganMitra: '',
      createdByUserId: 'u1',
      createdByNama: 'Sales 1',
      createdAtIso: '2026-12-12T00:00:00.000Z',
      updatedAtIso: '2026-12-12T00:00:00.000Z',
    },
  ];

  const merged = mergeGeoMarketingPins({
    savedPins: BLUEPRINT_GEOMARKETING_SEED,
    crmRecords,
  });

  // 6 seed + 2 unik CRM (1 duplikat diabaikan) = 8 titik peta
  assert.equal(merged.length, 8);

  const explicit = merged.find((p) => p.namaLokasi === 'PT Semarang Distribusi');
  assert.ok(explicit);
  assert.equal(explicit.source, 'crm');
  assert.equal(explicit.derivedCoords, false);
  assert.equal(explicit.latitude, -6.966667);

  const derived = merged.find((p) => p.namaLokasi === 'CV Makassar Mandiri');
  assert.ok(derived);
  assert.equal(derived.source, 'crm');
  assert.equal(derived.derivedCoords, true);
  assert.equal(isValidLatitudeLongitude(derived.latitude, derived.longitude), true);

  const onlyRuangKarya = filterGeoMarketingPins(merged, {
    divisi: 'ruangkarya',
  });
  assert.equal(onlyRuangKarya.length, 2);

  const searchMakassar = filterGeoMarketingPins(merged, { q: 'makassar' });
  assert.equal(searchMakassar.length, 1);

  const stats = computeGeoMarketingMapStats(merged);
  assert.equal(stats.totalTitik, 8);
  assert.equal(stats.klien, 3);
  assert.equal(stats.qualified, 1);
  assert.equal(stats.prospek, 2);
  assert.equal(stats.lead, 1);
  assert.equal(stats.dormant, 0);
  assert.equal(stats.pelangganAktif, 3);
  assert.equal(stats.calonPelanggan, 4);
  assert.equal(stats.mitraStrategis, 1);
  assert.equal(stats.totalPipelineJutaRp, 245 + 175 + 210 + 171 + 112 + 320 + 90 + 55);
});

test('upsertCrmRecordFromAdmin menyimpan koordinat opsional pada Database CRM', () => {
  resetAdminAuthStoreForTest();
  resetBlueprintPortalStoreForTest();
  clearAuditLogsForTest();

  const session: VerifiedAdminSession = {
    sessionId: 'sess-geo-test',
    user: {
      id: 'usr_geo_test',
      email: 'admin-test@pt-gmg.com',
      nama: 'Admin Test',
      role: 'super_admin',
      aktif: true,
      createdAtIso: new Date().toISOString(),
    },
  };

  const saved = upsertCrmRecordFromAdmin(session, {
    kategori: 'calon_pelanggan',
    namaEntitas: 'PT Bogor Sentul Medika',
    industri: 'Kesehatan',
    kotaProvinsi: 'Bogor',
    kontakPic: 'dr. Hendra',
    divisiMinat: 'gmg_technology',
    skemaMinat: 'jual_putus_tender',
    statusPipeline: 'prospek_baru',
    estimasiNilaiJutaRp: 180,
    latitude: -6.597147,
    longitude: 106.806039,
  });

  assert.equal(saved.ok, true);
  if (saved.ok) {
    assert.equal(saved.record.latitude, -6.597147);
    assert.equal(saved.record.longitude, 106.806039);
  }

  const list = listCrmForAdmin(session);
  assert.equal(list.ok, true);
  if (list.ok) {
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0]?.latitude, -6.597147);
    assert.equal(list.items[0]?.longitude, 106.806039);
  }
});
