import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPerformAdminAction,
  isValidAdminRole,
  VALID_ADMIN_ROLES,
} from '../../src/lib/keamanan/admin-permissions';
import {
  resolveDefaultPortalHome,
  resolveSafePostLoginRedirect,
  sanitizeAdminLoginTarget,
} from '../../src/lib/keamanan/admin-route-guard';
import {
  buildRolePermissionMatrix,
  ROLE_METADATA,
} from '../../src/lib/keamanan/audit-and-role-helpers';
import {
  buildGoogleMapsDirectionsUrl,
  computeRouteTotalDistanceKm,
  computeSalesMonitoringStats,
  computeTodayPresensiStatus,
  computeTrailDistanceKm,
  detectRouteStops,
  haversineDistanceKm,
  orderVisitsNearestNeighbor,
  shouldRecordGpsBreadcrumb,
  validatePresensiInput,
} from '../../src/services/sales-logic';
import {
  computeBalanceSheet,
  computeCashFlowSummary,
  computeInvoiceTotals,
  computeProfitAndLoss,
  computeReceivableAging,
  createEmptyBalanceSheetManualBalances,
  generateNextInvoiceNumber,
  resolveEffectiveInvoiceStatus,
  terbilangRupiah,
} from '../../src/services/keuangan-accounting';
import type {
  InvoiceRecord,
  LeanFinanceEntry,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '../../src/types/blueprint';

test('sales role RBAC and portal routing', () => {
  assert.ok(VALID_ADMIN_ROLES.includes('sales'));
  assert.equal(isValidAdminRole('sales'), true);
  assert.equal(canPerformAdminAction('sales', 'sales:access'), true);
  assert.equal(canPerformAdminAction('sales', 'presensi:write'), true);
  assert.equal(canPerformAdminAction('sales', 'rute:write'), true);
  assert.equal(canPerformAdminAction('sales', 'finance:read'), false);
  assert.equal(canPerformAdminAction('sales', 'users:manage'), false);
  assert.equal(canPerformAdminAction('admin', 'presensi:read_all'), true);
  assert.equal(canPerformAdminAction('super_admin', 'presensi:read_all'), true);

  assert.equal(resolveDefaultPortalHome('sales'), '/sales');
  assert.equal(resolveDefaultPortalHome('admin'), '/admin');
  assert.equal(sanitizeAdminLoginTarget('/sales/presensi'), '/sales/presensi');
  assert.equal(sanitizeAdminLoginTarget('//evil.example/sales'), null);
  assert.equal(resolveSafePostLoginRedirect('sales', '/admin/keuangan'), '/sales');
  assert.equal(resolveSafePostLoginRedirect('sales', '/sales/rute'), '/sales/rute');
  assert.equal(resolveSafePostLoginRedirect('admin', '/admin/keuangan'), '/admin/keuangan');

  assert.ok(ROLE_METADATA.some((r) => r.role === 'sales'));
  const matrix = buildRolePermissionMatrix();
  assert.ok(matrix.length > 0);
  assert.ok('sales' in matrix[0]!.rows[0]!.permissions);
});

test('sales presensi validation and daily duration computation', () => {
  assert.equal(
    validatePresensiInput({
      tipe: 'masuk',
      statusKerja: 'kunjungan',
      latitude: -6.2088,
      longitude: 106.8456,
      fotoUrl: 'https://ik.imagekit.io/demo/presensi-sales-1.jpg',
    }).ok,
    true,
  );
  assert.equal(
    validatePresensiInput({
      tipe: 'masuk',
      statusKerja: 'kunjungan',
      latitude: 120,
      longitude: 106.8456,
      fotoUrl: 'https://ik.imagekit.io/demo/presensi.jpg',
    }).ok,
    false,
  );
  assert.equal(
    validatePresensiInput({
      tipe: 'masuk',
      statusKerja: 'kunjungan',
      latitude: -6.2,
      longitude: 106.8,
      fotoUrl: 'javascript:alert(1)',
    }).ok,
    false,
  );

  const records: SalesPresensiRecord[] = [
    {
      id: 'p1',
      userId: 'u-sales-1',
      userNama: 'Budi',
      userEmail: 'budi@pt-gmg.com',
      tipe: 'masuk',
      tanggal: '2026-12-20',
      timestampIso: '2026-12-20T01:00:00.000Z',
      latitude: -6.2,
      longitude: 106.8,
      alamatRingkas: 'Jakarta',
      statusKerja: 'kunjungan',
      fotoUrl: 'https://ik.imagekit.io/demo/in.jpg',
      catatan: '',
      createdAtIso: '2026-12-20T01:00:00.000Z',
    },
    {
      id: 'p2',
      userId: 'u-sales-1',
      userNama: 'Budi',
      userEmail: 'budi@pt-gmg.com',
      tipe: 'pulang',
      tanggal: '2026-12-20',
      timestampIso: '2026-12-20T09:30:00.000Z',
      latitude: -6.2,
      longitude: 106.8,
      alamatRingkas: 'Jakarta',
      statusKerja: 'kunjungan',
      fotoUrl: 'https://ik.imagekit.io/demo/out.jpg',
      catatan: '',
      createdAtIso: '2026-12-20T09:30:00.000Z',
    },
  ];
  const today = computeTodayPresensiStatus(records, 'u-sales-1', '2026-12-20');
  assert.equal(today.sudahMasuk, true);
  assert.equal(today.sudahPulang, true);
  assert.equal(today.durasiMenit, 510);

  const stats = computeSalesMonitoringStats(records, [], '2026-12-20');
  assert.equal(stats.salesHadirHariIni, 1);
  assert.equal(stats.totalPresensiHariIni, 2);
});

test('sales route nearest-neighbor ordering and distance calculation', () => {
  const baseVisit = (
    id: string,
    lat: number,
    lon: number,
    urutan: number,
  ): SalesVisitRecord => ({
    id,
    userId: 'u1',
    userNama: 'Budi',
    klienNama: id,
    alamat: '',
    latitude: lat,
    longitude: lon,
    urutan,
    status: 'direncanakan',
    jadwalTanggal: '2026-12-20',
    jamRencana: '09:00',
    hasilKunjungan: '',
    createdAtIso: '2026-12-20T00:00:00.000Z',
    updatedAtIso: '2026-12-20T00:00:00.000Z',
  });

  const far = baseVisit('far', -6.3, 107.0, 1);
  const near = baseVisit('near', -6.205, 106.84, 2);
  const mid = baseVisit('mid', -6.25, 106.9, 3);

  const ordered = orderVisitsNearestNeighbor([far, near, mid], -6.2, 106.83);
  assert.deepEqual(
    ordered.map((v) => v.id),
    ['near', 'mid', 'far'],
  );
  assert.ok(computeRouteTotalDistanceKm(ordered) > 0);
  assert.ok(haversineDistanceKm(-6.2, 106.8, -6.2, 106.8) === 0);
  assert.ok(
    buildGoogleMapsDirectionsUrl(-6.2, 106.8, -6.1, 106.7).startsWith(
      'https://www.google.com/maps/dir/?',
    ),
  );
});

test('keuangan terbilang, invoice totals, aging, P&L, and balance sheet', () => {
  assert.equal(terbilangRupiah(0), 'Nol rupiah');
  assert.equal(
    terbilangRupiah(1250000),
    'Satu juta dua ratus lima puluh ribu rupiah',
  );

  const invItems = [
    { id: 'i1', deskripsi: 'PC AIO', qty: 2, satuan: 'unit', hargaSatuanRp: 10000000 },
  ];
  const totals = computeInvoiceTotals(invItems, 10, 11);
  assert.equal(totals.subtotalRp, 20000000);
  assert.equal(totals.diskonRp, 2000000);
  assert.equal(totals.dppRp, 18000000);
  assert.equal(totals.ppnRp, 1980000);
  assert.equal(totals.totalRp, 19980000);

  const nextNo = generateNextInvoiceNumber(
    [{ nomorInvoice: 'INV/GMG/202612/0001' }],
    '2026-12-20',
  );
  assert.equal(nextNo, 'INV/GMG/202612/0002');

  const invoices: InvoiceRecord[] = [
    {
      id: 'inv-1',
      nomorInvoice: 'INV/GMG/202611/0001',
      klienNama: 'PT A',
      klienAlamat: '',
      klienKontak: '',
      divisi: 'gmg_technology',
      tanggalTerbit: '2026-11-01',
      jatuhTempo: '2026-11-15',
      status: 'terkirim',
      items: invItems,
      diskonPersen: 0,
      ppnPersen: 0,
      catatan: '',
      syaratPembayaran: '',
      infoRekening: '',
      recordedByNama: 'Admin',
      createdAtIso: '2026-11-01T00:00:00.000Z',
      updatedAtIso: '2026-11-01T00:00:00.000Z',
    },
  ];
  assert.equal(resolveEffectiveInvoiceStatus(invoices[0]!, '2026-12-20'), 'jatuh_tempo');
  const aging = computeReceivableAging(invoices, '2026-12-20');
  assert.equal(aging.totalPiutangRp, 20000000);
  assert.equal(aging.hari31_60Rp, 20000000);

  const entries: LeanFinanceEntry[] = [
    {
      id: 'f1',
      tanggal: '2026-12-01',
      jenis: 'pemasukan',
      kategoriPos: 'Penjualan',
      divisi: 'gmg_technology',
      deskripsi: 'DP Proyek',
      nominalRp: 50000000,
      referensiDokumen: '',
      recordedByNama: 'Admin',
      createdAtIso: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'f2',
      tanggal: '2026-12-05',
      jenis: 'pengeluaran',
      kategoriPos: 'Operasional',
      divisi: 'korporat',
      deskripsi: 'Biaya Kantor',
      nominalRp: 10000000,
      referensiDokumen: '',
      recordedByNama: 'Admin',
      createdAtIso: '2026-12-05T00:00:00.000Z',
    },
  ];

  const pnl = computeProfitAndLoss(entries, invoices);
  assert.equal(pnl.totalPendapatanRp, 50000000);
  assert.equal(pnl.totalBebanRp, 10000000);
  assert.equal(pnl.labaBersihRp, 40000000);
  assert.equal(pnl.marginBersihPersen, 80);

  const cf = computeCashFlowSummary(entries);
  assert.equal(cf.arusKasBersihRp, 40000000);
  assert.equal(cf.perBulan.length, 1);

  // Balanced Balance Sheet check:
  // Kas awal 100jt + arus kas bersih 40jt = 140jt; Piutang usaha = 20jt; Total Aset = 160jt.
  // Modal 100jt + Laba berjalan 40jt + Hutang usaha 20jt (if invoice accrual not yet in cash) -> selisih 0!
  const manual = {
    ...createEmptyBalanceSheetManualBalances(),
    kasBankAwalRp: 100000000,
    modalDisetorRp: 100000000,
    hutangUsahaRp: 20000000,
  };
  const bs = computeBalanceSheet(entries, invoices, manual, '2026-12-20');
  assert.equal(bs.totalAsetRp, 160000000);
  assert.equal(bs.totalLiabilitasDanEkuitasRp, 160000000);
  assert.equal(bs.seimbang, true);
  assert.equal(bs.selisihRp, 0);
});

test('sales route GPS trail distance and dwell-time stop detection', () => {
  const trail = [
    // Stop 1: sesuai rencana kunjungan (PT Maju), 30 menit
    { id: 'g1', timestampIso: '2026-12-20T02:00:00.000Z', latitude: -6.2, longitude: 106.82 },
    { id: 'g2', timestampIso: '2026-12-20T02:15:00.000Z', latitude: -6.2002, longitude: 106.8201 },
    { id: 'g3', timestampIso: '2026-12-20T02:30:00.000Z', latitude: -6.2001, longitude: 106.8202 },
    // Stop 2: titik baru / tidak terjadwal, 15 menit
    { id: 'g4', timestampIso: '2026-12-20T03:00:00.000Z', latitude: -6.25, longitude: 106.88 },
    { id: 'g5', timestampIso: '2026-12-20T03:15:00.000Z', latitude: -6.2501, longitude: 106.8801 },
  ];

  const planned = [
    { id: 'v1', klienNama: 'PT Maju', latitude: -6.2001, longitude: 106.8201 },
  ];

  const stops = detectRouteStops(trail, planned, [], {
    radiusMeters: 150,
    minDwellMinutes: 5,
  });
  assert.equal(stops.length, 2);
  assert.equal(stops[0]!.matchStatus, 'sesuai_rencana');
  assert.equal(stops[0]!.matchedLabel, 'PT Maju');
  assert.equal(stops[0]!.durasiMenit, 30);
  assert.equal(stops[1]!.matchStatus, 'tidak_terjadwal');
  assert.equal(stops[1]!.durasiMenit, 15);

  assert.ok(computeTrailDistanceKm(trail) > 5);
  assert.equal(
    shouldRecordGpsBreadcrumb(
      { timestampIso: '2026-12-20T02:00:00.000Z', latitude: -6.2, longitude: 106.82 },
      { timestampIso: '2026-12-20T02:00:10.000Z', latitude: -6.2, longitude: 106.82 },
    ),
    false,
  );
  assert.equal(
    shouldRecordGpsBreadcrumb(
      { timestampIso: '2026-12-20T02:00:00.000Z', latitude: -6.2, longitude: 106.82 },
      { timestampIso: '2026-12-20T02:01:00.000Z', latitude: -6.2, longitude: 106.82 },
    ),
    false,
  );
  assert.equal(
    shouldRecordGpsBreadcrumb(
      { timestampIso: '2026-12-20T02:00:00.000Z', latitude: -6.2, longitude: 106.82 },
      { timestampIso: '2026-12-20T02:03:00.000Z', latitude: -6.2, longitude: 106.82 },
    ),
    true,
  );
});

