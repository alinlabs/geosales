import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSalesTeamSummaryStats,
  filterSalesTeamProfiles,
  formatSalesIdentityMeta,
  mergeSalesTeamProfiles,
} from '../../src/services/sales-team-logic';
import { mergeAdminUsers } from '../../src/lib/keamanan/audit-and-role-helpers';
import {
  listAdminUsersForSuperAdmin,
  upsertAdminUserFromWorker,
} from '../../src/services/admin-auth';

test('mergeSalesTeamProfiles menggabungkan akun directory role sales dan aktivitas lapangan tanpa menduplikasi', () => {
  const merged = mergeSalesTeamProfiles({
    targetDate: '2026-12-25',
    directoryUsers: [
      {
        id: 'usr-admin',
        email: 'admin@pt-gmg.com',
        nama: 'Admin Utama',
        role: 'super_admin',
        aktif: true,
        createdAtIso: '2026-12-01T00:00:00.000Z',
        source: 'lokal',
      },
      {
        id: 'usr-gmg-sales',
        email: 'sales.gmg.id@gmail.com',
        username: 'gmg@sales',
        nama: 'Budi Santoso',
        kodeMitra: 'GMG',
        mitraId: 'mitra-gmg',
        role: 'sales',
        aktif: true,
        createdAtIso: '2026-12-03T00:00:00.000Z',
        source: 'lokal',
      },
      {
        id: 'usr-inactive-sales',
        email: 'nonaktif@pt-gmg.com',
        username: 'sales.nonaktif',
        nama: 'Andi Nonaktif',
        kodeMitra: 'GMG',
        role: 'sales',
        aktif: false,
        createdAtIso: '2026-12-04T00:00:00.000Z',
        source: 'lokal',
      },
    ],
    presensi: [
      {
        id: 'prs-1',
        userId: 'usr-gmg-sales',
        userNama: 'Budi Santoso',
        userEmail: 'sales.gmg.id@gmail.com',
        tipe: 'masuk',
        statusKerja: 'wfo',
        latitude: -6.2,
        longitude: 106.8,
        alamatRingkas: 'Jakarta Selatan',
        fotoUrl: 'https://example.com/masuk.jpg',
        catatan: '',
        tanggal: '2026-12-25',
        timestampIso: '2026-12-25T01:15:00.000Z',
        createdAtIso: '2026-12-25T01:15:00.000Z',
      },
      {
        id: 'prs-2',
        userId: 'usr-gmg-sales',
        userNama: 'Budi Santoso',
        userEmail: 'sales.gmg.id@gmail.com',
        tipe: 'pulang',
        statusKerja: 'wfo',
        latitude: -6.21,
        longitude: 106.81,
        alamatRingkas: 'Bekasi',
        fotoUrl: 'https://example.com/pulang.jpg',
        catatan: '',
        tanggal: '2026-12-25',
        timestampIso: '2026-12-25T09:30:00.000Z',
        createdAtIso: '2026-12-25T09:30:00.000Z',
      },
      {
        id: 'prs-sandbox',
        userId: 'usr-temp-dev-sales',
        userNama: 'Sales Preview (Dev)',
        userEmail: 'sales@geosales.my.id',
        tipe: 'masuk',
        statusKerja: 'kunjungan',
        latitude: -6.22,
        longitude: 106.82,
        alamatRingkas: 'SCBD',
        fotoUrl: 'https://example.com/sb.jpg',
        catatan: '',
        tanggal: '2026-12-25',
        timestampIso: '2026-12-25T02:00:00.000Z',
        createdAtIso: '2026-12-25T02:00:00.000Z',
      },
    ],
    visits: [
      {
        id: 'vis-1',
        userId: 'usr-gmg-sales',
        userNama: 'Budi Santoso',
        klienNama: 'PT Pelanggan A',
        alamat: 'Jakarta',
        jadwalTanggal: '2026-12-25',
        jamRencana: '09:00',
        urutan: 1,
        status: 'selesai',
        checkInAtIso: '2026-12-25T02:00:00.000Z',
        checkOutAtIso: '2026-12-25T03:00:00.000Z',
        hasilKunjungan: 'Minat',
        createdAtIso: '2026-12-25T00:00:00.000Z',
        updatedAtIso: '2026-12-25T03:00:00.000Z',
      },
      {
        id: 'vis-2',
        userId: 'usr-gmg-sales',
        userNama: 'Budi Santoso',
        klienNama: 'PT Pelanggan B',
        alamat: 'Bekasi',
        jadwalTanggal: '2026-12-25',
        jamRencana: '13:00',
        urutan: 2,
        status: 'direncanakan',
        hasilKunjungan: '',
        createdAtIso: '2026-12-25T00:00:00.000Z',
        updatedAtIso: '2026-12-25T00:00:00.000Z',
      },
    ],
    gpsPoints: [
      {
        id: 'g1',
        userId: 'usr-gmg-sales',
        userNama: 'Budi Santoso',
        latitude: -6.2,
        longitude: 106.8,
        source: 'session',
        tanggal: '2026-12-25',
        timestampIso: '2026-12-25T01:20:00.000Z',
      },
      {
        id: 'g2',
        userId: 'usr-gmg-sales',
        userNama: 'Budi Santoso',
        latitude: -6.25,
        longitude: 106.85,
        source: 'session',
        tanggal: '2026-12-25',
        timestampIso: '2026-12-25T02:20:00.000Z',
      },
    ],
  });

  // Admin role must not appear in Sales Team list
  assert.equal(merged.some((m) => m.id === 'usr-admin'), false);
  assert.equal(merged.length, 3);

  const budi = merged.find((m) => m.id === 'usr-gmg-sales');
  assert.ok(budi);
  assert.equal(budi.hasDirectoryAccount, true);
  assert.equal(budi.presensiCountToday, 2);
  assert.equal(budi.presensiMasukAtIso, '2026-12-25T01:15:00.000Z');
  assert.equal(budi.presensiPulangAtIso, '2026-12-25T09:30:00.000Z');
  assert.equal(budi.latestLokasiRingkas, 'Bekasi');
  assert.equal(budi.visitsTotalToday, 2);
  assert.equal(budi.visitsDoneToday, 1);
  assert.equal(budi.gpsPointCountToday, 2);
  assert.ok(budi.distanceKmToday > 7);

  const sandboxMember = merged.find((m) => m.id === 'usr-temp-dev-sales');
  assert.ok(sandboxMember);
  assert.equal(sandboxMember.hasDirectoryAccount, false);
  assert.equal(sandboxMember.presensiCountToday, 1);

  const stats = computeSalesTeamSummaryStats(merged);
  assert.equal(stats.totalSales, 3);
  assert.equal(stats.aktifSales, 2);
  assert.equal(stats.nonaktifSales, 1);
  assert.equal(stats.hadirHariIni, 2);
  assert.equal(stats.totalKunjunganSelesai, 1);
  assert.equal(stats.totalKunjunganHariIni, 2);

  const filteredHadir = filterSalesTeamProfiles(merged, {
    kehadiran: 'hadir',
    q: 'budi',
  });
  assert.equal(filteredHadir.length, 1);
  assert.equal(filteredHadir[0]!.id, 'usr-gmg-sales');

  const filteredNonaktif = filterSalesTeamProfiles(merged, {
    statusAktif: 'nonaktif',
  });
  assert.equal(filteredNonaktif.length, 1);
  assert.equal(filteredNonaktif[0]!.id, 'usr-inactive-sales');
});

test('formatSalesIdentityMeta memformat username, email, dan mitra dengan pemisah titik tengah', () => {
  assert.equal(
    formatSalesIdentityMeta({
      username: 'gmg@sales',
      email: 'sales.gmg.id@gmail.com',
      kodeMitra: 'GMG',
    }),
    '@gmg@sales · sales.gmg.id@gmail.com · GMG',
  );
  assert.equal(formatSalesIdentityMeta({}), 'Akun Lapangan');
});

test('upsertAdminUserFromWorker dan mergeAdminUsers tidak menimpa peran akun sales lokal saat ID bertabrakan dengan email D1 lama', () => {
  upsertAdminUserFromWorker({
    id: 'usr-gmg-sales',
    email: 'sales@pt-gmg.com',
    nama: 'Tim Sales & Kemitraan B2B',
    role: 'editor',
    aktif: true,
  });

  const localUsers = listAdminUsersForSuperAdmin();
  const canonicalSales = localUsers.find(
    (u) => u.email === 'sales.gmg.id@gmail.com',
  );
  assert.ok(canonicalSales, 'Akun lokal sales.gmg.id@gmail.com wajib tetap ada');
  assert.equal(canonicalSales.role, 'sales', 'Peran sales tidak boleh tertimpa menjadi editor');

  const merged = mergeAdminUsers(
    [
      {
        id: 'usr-gmg-sales',
        email: 'sales@pt-gmg.com',
        nama: 'Tim Sales & Kemitraan B2B',
        role: 'editor',
        aktif: true,
        createdAtIso: '2026-12-03T08:00:00.000Z',
        source: 'worker_d1',
      },
    ],
    [
      {
        ...canonicalSales,
        source: 'lokal',
      },
    ],
  );

  const ids = merged.map((u) => u.id);
  assert.equal(new Set(ids).size, ids.length, 'Semua hasil mergeAdminUsers wajib memiliki ID unik');
  const salesEntry = merged.find((u) => u.email === 'sales.gmg.id@gmail.com');
  assert.ok(salesEntry);
  assert.equal(salesEntry.role, 'sales');
});

