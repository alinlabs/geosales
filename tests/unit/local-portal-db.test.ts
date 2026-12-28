import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendMilestoneProgressUpdate,
  buildCloudflareMigrationExportPayload,
  clampMilestoneProgress,
  computeBudgetSummary,
  computeFinanceSummary,
  computeMilestoneProgressDelta,
  computeMilestoneSummary,
  computeRencanaRealisasiMap,
  createSimpleBudgetPlanItem,
  createSimpleFinanceEntry,
  deriveMilestoneStatusFromProgress,
  extractUniqueFinanceCategories,
  filterFinanceEntries,
  FINANCE_CATEGORY_OPTIONS,
  formatMilestoneDate,
  formatMilestoneDeadline,
  formatMilestoneProgressDelta,
  getDefaultFinanceCategory,
  hasMilestoneBeenUpdated,
  normalizeMilestoneItem,
  resolveBudgetAmountRp,
  sanitizeFinanceCategoryName,
  sanitizeSafeImageUrl,
  sortDocsLatestFirst,
  sortFinanceLatestFirst,
  sortNotesPinnedFirst,
  toIsoDateInputValue,
} from '../../src/services/local-portal-db';
import type {
  BudgetPlanRow,
  CatatanUmumRecord,
  DokumenFilingRecord,
  LeanFinanceEntry,
  MilestoneChecklistItem,
} from '../../src/types/blueprint';

test('createSimpleBudgetPlanItem validates input and sets simplified anggaranRp field', () => {
  const invalid = createSimpleBudgetPlanItem({
    tipe: 'biaya',
    pos: 'A',
    anggaranRp: 500_000,
  });
  assert.equal(invalid.ok, false);

  const created = createSimpleBudgetPlanItem({
    tipe: 'target_omzet',
    pos: 'Proyek Website & IT Q1',
    anggaranRp: 150_000_000,
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.row.tipe, 'target_omzet');
    assert.equal(created.row.pos, 'Proyek Website & IT Q1');
    assert.equal(created.row.anggaranRp, 150_000_000);
    assert.equal(resolveBudgetAmountRp(created.row), 150_000_000);
  }
});

test('computeBudgetSummary computes pengeluaran, pemasukan target, and selisih accurately', () => {
  const rows: BudgetPlanRow[] = [
    {
      id: 'b1',
      pos: 'Operasional',
      tipe: 'biaya',
      keterangan: '',
      anggaranRp: 40_000_000,
      bulan1Rp: 40_000_000,
      bulan2Rp: 0,
      bulan3Rp: 0,
      custom: true,
    },
    {
      id: 'b2',
      pos: 'Legacy Multi-Bulan',
      tipe: 'biaya',
      keterangan: '',
      bulan1Rp: 5_000_000,
      bulan2Rp: 5_000_000,
      bulan3Rp: 0,
      custom: true,
    },
    {
      id: 'b3',
      pos: 'Target Proyek Klien',
      tipe: 'target_omzet',
      keterangan: '',
      anggaranRp: 120_000_000,
      bulan1Rp: 120_000_000,
      bulan2Rp: 0,
      bulan3Rp: 0,
      custom: true,
    },
  ];

  const summary = computeBudgetSummary(rows);
  assert.equal(summary.totalAnggaranPengeluaranRp, 50_000_000);
  assert.equal(summary.totalTargetPemasukanRp, 120_000_000);
  assert.equal(summary.selisihRencanaRp, 70_000_000);
});

test('createSimpleFinanceEntry validates input and computeFinanceSummary sums Rencana, Pengeluaran, and Pemasukan', () => {
  const zeroNominal = createSimpleFinanceEntry({
    jenis: 'pengeluaran',
    deskripsi: 'Kertas A4',
    nominalRp: 0,
    recordedByNama: 'Rizky',
  });
  assert.equal(zeroNominal.ok, false);

  const txPlan = createSimpleFinanceEntry({
    jenis: 'rencana',
    deskripsi: 'Rencana pengadaan laptop',
    nominalRp: 12_000_000,
    recordedByNama: 'Rizky',
  });
  const tx1 = createSimpleFinanceEntry({
    jenis: 'pemasukan',
    deskripsi: 'DP Proyek Klien',
    nominalRp: 25_000_000,
    recordedByNama: 'Rizky',
  });
  const tx2 = createSimpleFinanceEntry({
    jenis: 'pengeluaran',
    deskripsi: 'Beli kertas & printer kantor',
    nominalRp: 750_000,
    recordedByNama: 'Rizky',
  });

  assert.equal(txPlan.ok, true);
  assert.equal(tx1.ok, true);
  assert.equal(tx2.ok, true);
  if (txPlan.ok && tx1.ok && tx2.ok) {
    const entries: LeanFinanceEntry[] = [txPlan.entry, tx1.entry, tx2.entry];
    const summary = computeFinanceSummary(entries);
    assert.equal(summary.totalRencanaRp, 12_000_000);
    assert.equal(summary.totalPengeluaranRp, 750_000);
    assert.equal(summary.totalPemasukanRp, 25_000_000);
    assert.equal('saldoKasRp' in summary, false);
  }
});

test('finance categories start empty, accept custom kategoriPos without overwriting, and extract unique sorted options', () => {
  assert.equal(FINANCE_CATEGORY_OPTIONS.length, 0);
  assert.equal(getDefaultFinanceCategory('pemasukan'), '');
  assert.equal(getDefaultFinanceCategory('pengeluaran'), '');
  assert.equal(getDefaultFinanceCategory('rencana'), '');

  assert.equal(
    sanitizeFinanceCategoryName('   Operasional   Lapangan  '),
    'Operasional Lapangan',
  );
  assert.equal(sanitizeFinanceCategoryName('x'.repeat(100)).length, 80);
  assert.equal(sanitizeFinanceCategoryName(null), '');

  const omitted = createSimpleFinanceEntry({
    tanggal: '2026-12-01',
    jenis: 'pengeluaran',
    deskripsi: 'Catatan tanpa kategori',
    nominalRp: 100_000,
    recordedByNama: 'Rizky',
  });
  const a = createSimpleFinanceEntry({
    tanggal: '2026-12-01',
    jenis: 'rencana',
    kategoriPos: 'Operasional Lapangan',
    deskripsi: 'Rencana survei lokasi',
    nominalRp: 3_000_000,
    recordedByNama: 'Rizky',
  });
  const b = createSimpleFinanceEntry({
    tanggal: '2026-12-02',
    jenis: 'pengeluaran',
    kategoriPos: 'BBM & Tol',
    deskripsi: 'Isi bensin operasional',
    nominalRp: 1_500_000,
    recordedByNama: 'Dina',
  });
  const c = createSimpleFinanceEntry({
    tanggal: '2026-12-03',
    jenis: 'pemasukan',
    kategoriPos: 'Termin Proyek Klien',
    deskripsi: 'Pembayaran termin 1',
    nominalRp: 4_500_000,
    recordedByNama: 'Rizky',
  });
  const d = createSimpleFinanceEntry({
    tanggal: '2026-12-04',
    jenis: 'pengeluaran',
    kategoriPos: '  bbm & tol  ',
    deskripsi: 'Tol bandara',
    nominalRp: 120_000,
    recordedByNama: 'Dina',
  });

  assert.equal(omitted.ok && a.ok && b.ok && c.ok && d.ok, true);
  if (!omitted.ok || !a.ok || !b.ok || !c.ok || !d.ok) return;

  assert.equal(omitted.entry.kategoriPos, '');
  assert.equal(a.entry.kategoriPos, 'Operasional Lapangan');
  assert.equal(b.entry.kategoriPos, 'BBM & Tol');
  assert.equal(c.entry.kategoriPos, 'Termin Proyek Klien');
  assert.equal(d.entry.kategoriPos, 'bbm & tol');

  assert.deepEqual(extractUniqueFinanceCategories([], []), []);
  assert.deepEqual(
    extractUniqueFinanceCategories(
      [omitted.entry, a.entry, b.entry, c.entry, d.entry],
      ['BBM & Tol', 'Pajak Tahunan'],
    ),
    [
      'BBM & Tol',
      'Operasional Lapangan',
      'Pajak Tahunan',
      'Termin Proyek Klien',
    ],
  );

  const list = [a.entry, b.entry, c.entry];
  assert.equal(
    filterFinanceEntries(list, { kategori: 'Operasional Lapangan' }).length,
    1,
  );
  assert.equal(
    filterFinanceEntries(list, { jenis: 'pengeluaran', kategori: 'BBM & Tol' }).length,
    1,
  );
  assert.equal(
    filterFinanceEntries(list, { jenis: 'pemasukan', kategori: 'BBM & Tol' }).length,
    0,
  );
  assert.equal(
    filterFinanceEntries(list, { search: 'termin proyek' }).length,
    1,
  );
  assert.equal(
    filterFinanceEntries(list, { search: '2026-12-02' }).length,
    1,
  );
});

test('computeRencanaRealisasiMap deducts linked pengeluaran from rencana totals and sanitizeSafeImageUrl blocks unsafe schemes', () => {
  assert.equal(sanitizeSafeImageUrl('https://ik.imagekit.io/demo/nota.jpg'), 'https://ik.imagekit.io/demo/nota.jpg');
  assert.equal(sanitizeSafeImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeImageUrl('data:image/png;base64,abc'), '');
  assert.equal(sanitizeSafeImageUrl('not-a-url'), '');

  const badUrl = createSimpleFinanceEntry({
    jenis: 'pengeluaran',
    deskripsi: 'Beli tinta',
    nominalRp: 250_000,
    buktiUrl: 'javascript:alert(1)',
    recordedByNama: 'Rizky',
  });
  assert.equal(badUrl.ok, false);

  const plan = createSimpleFinanceEntry({
    id: 'plan-1',
    tanggal: '2026-12-01',
    jenis: 'rencana',
    kategoriPos: 'Biaya Kantor & Digital',
    deskripsi: 'Rencana pengadaan perangkat',
    nominalRp: 10_000_000,
    recordedByNama: 'Rizky',
  });
  const exp1 = createSimpleFinanceEntry({
    id: 'exp-1',
    tanggal: '2026-12-05',
    jenis: 'pengeluaran',
    kategoriPos: 'Biaya Kantor & Digital',
    deskripsi: 'Beli monitor kerja',
    nominalRp: 3_500_000,
    rencanaId: 'plan-1',
    buktiUrl: 'https://ik.imagekit.io/gmg/nota-monitor.png',
    buktiFileName: 'nota-monitor.png',
    recordedByNama: 'Rizky',
    createdAtIso: '2026-12-05T10:00:00.000Z',
  });
  const exp2 = createSimpleFinanceEntry({
    id: 'exp-2',
    tanggal: '2026-12-06',
    jenis: 'pengeluaran',
    kategoriPos: 'Biaya Kantor & Digital',
    deskripsi: 'Beli keyboard',
    nominalRp: 500_000,
    rencanaId: 'plan-1',
    recordedByNama: 'Dina',
    createdAtIso: '2026-12-06T10:00:00.000Z',
  });
  const planIncomeWithProof = createSimpleFinanceEntry({
    id: 'inc-1',
    tanggal: '2026-12-07',
    jenis: 'pemasukan',
    deskripsi: 'DP proyek',
    nominalRp: 5_000_000,
    rencanaId: 'plan-1',
    buktiUrl: 'https://ik.imagekit.io/gmg/bukti-dp.png',
    recordedByNama: 'Dina',
  });
  const planWithProofIgnored = createSimpleFinanceEntry({
    id: 'plan-drop-proof',
    tanggal: '2026-12-07',
    jenis: 'rencana',
    deskripsi: 'Rencana tanpa bukti',
    nominalRp: 1_000_000,
    rencanaId: 'plan-1',
    buktiUrl: 'https://ik.imagekit.io/gmg/should-be-dropped.png',
    recordedByNama: 'Dina',
  });

  assert.equal(
    plan.ok &&
      exp1.ok &&
      exp2.ok &&
      planIncomeWithProof.ok &&
      planWithProofIgnored.ok,
    true,
  );
  if (
    !plan.ok ||
    !exp1.ok ||
    !exp2.ok ||
    !planIncomeWithProof.ok ||
    !planWithProofIgnored.ok
  ) {
    return;
  }

  assert.equal(planIncomeWithProof.entry.rencanaId, undefined);
  assert.equal(
    planIncomeWithProof.entry.buktiUrl,
    'https://ik.imagekit.io/gmg/bukti-dp.png',
  );
  assert.equal(planWithProofIgnored.entry.rencanaId, undefined);
  assert.equal(planWithProofIgnored.entry.buktiUrl, undefined);

  const entries = [plan.entry, exp1.entry, exp2.entry, planIncomeWithProof.entry];
  const map = computeRencanaRealisasiMap(entries);
  assert.equal(map['plan-1']?.anggaranAwalRp, 10_000_000);
  assert.equal(map['plan-1']?.totalRealisasiRp, 4_000_000);
  assert.equal(map['plan-1']?.sisaRp, 6_000_000);
  assert.equal(map['plan-1']?.items.length, 2);
  assert.equal(map['plan-1']?.items[0]?.id, 'exp-2');

  const summary = computeFinanceSummary(entries);
  assert.equal(summary.totalRencanaRp, 6_000_000);
  assert.equal(summary.totalPengeluaranRp, 4_000_000);
  assert.equal(summary.totalPemasukanRp, 5_000_000);
});

test('computeMilestoneSummary calculates tercapai, proses, belum, and rataRataPersen', () => {
  const list: MilestoneChecklistItem[] = [
    {
      id: 'm1',
      fase: 'Legalitas & Pajak',
      judul: 'Cek NIB',
      deskripsi: 'Cek OSS',
      pic: 'Direktur',
      targetWaktu: 'Minggu 1',
      status: 'tercapai',
      progresPersen: 100,
      buktiPencapaian: 'OK',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
      updatedByNama: 'Admin',
    },
    {
      id: 'm2',
      fase: 'Komersial & 90 Hari',
      judul: 'Pipeline Klien',
      deskripsi: 'Kirim proposal',
      pic: 'Sales',
      targetWaktu: 'Minggu 3',
      status: 'proses',
      progresPersen: 50,
      buktiPencapaian: '',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
      updatedByNama: 'Admin',
    },
  ];

  const summary = computeMilestoneSummary(list);
  assert.equal(summary.total, 2);
  assert.equal(summary.tercapai, 1);
  assert.equal(summary.proses, 1);
  assert.equal(summary.belum, 0);
  assert.equal(summary.rataRataPersen, 75);
});

test('deriveMilestoneStatusFromProgress and normalizeMilestoneItem classify automatically', () => {
  assert.equal(clampMilestoneProgress(-15), 0);
  assert.equal(clampMilestoneProgress(150), 100);
  assert.equal(clampMilestoneProgress('not-a-number'), 0);
  assert.equal(clampMilestoneProgress(44.6), 45);

  assert.equal(deriveMilestoneStatusFromProgress(0), 'belum');
  assert.equal(deriveMilestoneStatusFromProgress(1), 'proses');
  assert.equal(deriveMilestoneStatusFromProgress(50), 'proses');
  assert.equal(deriveMilestoneStatusFromProgress(99), 'proses');
  assert.equal(deriveMilestoneStatusFromProgress(100), 'tercapai');

  assert.equal(computeMilestoneProgressDelta(80, 70), 10);
  assert.equal(formatMilestoneProgressDelta(80, 70), '+10%');
  assert.equal(computeMilestoneProgressDelta(40, undefined), 40);
  assert.equal(formatMilestoneProgressDelta(40, undefined), '+40%');
  assert.equal(computeMilestoneProgressDelta(70, 80), -10);
  assert.equal(formatMilestoneProgressDelta(70, 80), '-10%');
  assert.equal(computeMilestoneProgressDelta(50, 50), 0);
  assert.equal(formatMilestoneProgressDelta(50, 50), '0%');
  assert.equal(computeMilestoneProgressDelta(120, 70), 30);
  assert.equal(formatMilestoneProgressDelta(120, 70), '+30%');

  const mismatched: MilestoneChecklistItem[] = [
    normalizeMilestoneItem({
      id: 'm-auto-1',
      fase: 'Target Internal',
      judul: 'Target A',
      deskripsi: 'Desc A',
      pic: 'Tim A',
      targetWaktu: '2027-01-20',
      status: 'tercapai',
      progresPersen: 0,
      buktiPencapaian: '',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
      updatedByNama: 'Admin',
    }),
    normalizeMilestoneItem({
      id: 'm-auto-2',
      fase: 'Target Internal',
      judul: 'Target B',
      deskripsi: 'Desc B',
      pic: 'Tim B',
      targetWaktu: '2027-02-10',
      status: 'belum',
      progresPersen: 35,
      buktiPencapaian: '',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
      updatedByNama: 'Admin',
    }),
    {
      id: 'm-auto-3',
      fase: 'Target Internal',
      judul: 'Target C',
      deskripsi: 'Desc C',
      pic: 'Tim C',
      targetWaktu: '2027-03-01',
      status: 'belum',
      progresPersen: 100,
      buktiPencapaian: 'Selesai',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
      updatedByNama: 'Admin',
    },
  ];

  assert.equal(mismatched[0]?.status, 'belum');
  assert.equal(mismatched[1]?.status, 'proses');

  const summary = computeMilestoneSummary(mismatched);
  assert.equal(summary.total, 3);
  assert.equal(summary.tercapai, 1);
  assert.equal(summary.proses, 1);
  assert.equal(summary.belum, 1);
  assert.equal(summary.rataRataPersen, 45);
});

test('toIsoDateInputValue, formatMilestoneDate, and formatMilestoneDeadline format DD MMM YYYY without time', () => {
  assert.equal(toIsoDateInputValue('2027-01-20'), '2027-01-20');
  assert.equal(toIsoDateInputValue('Minggu 1–2'), '');
  assert.equal(toIsoDateInputValue('2027-02-31'), '');
  assert.equal(formatMilestoneDate('2027-01-01'), '01 Jan 2027');
  assert.equal(formatMilestoneDate('2026-12-19T03:40:00.000Z'), '19 Des 2026');
  assert.equal(formatMilestoneDeadline('2027-01-01'), '01 Jan 2027');
  assert.equal(formatMilestoneDeadline('Minggu 1–2'), '01 Jan 2027');
  assert.equal(formatMilestoneDeadline('Pra Re-Launch'), '20 Des 2026');
  assert.equal(formatMilestoneDeadline('Bulan 1 (Jan 2027)'), '31 Jan 2027');
  assert.equal(formatMilestoneDeadline(''), '-');
  const migrated = normalizeMilestoneItem({
    id: 'm-leg',
    fase: 'Legalitas & Pajak',
    judul: 'Legacy',
    deskripsi: '',
    pic: 'Tim',
    targetWaktu: 'Minggu 1–2',
    status: 'belum',
    progresPersen: 0,
    buktiPencapaian: '',
    updatedAtIso: '2026-12-19T03:40:00.000Z',
    updatedByNama: 'Admin',
  });
  assert.equal(migrated.targetWaktu, '2027-01-01');
});

test('appendMilestoneProgressUpdate records derived history newest-first and preserves previous note when empty', () => {
  const base: MilestoneChecklistItem = {
    id: 'm-hist-1',
    fase: 'Legalitas & Pajak',
    judul: 'Aktivasi OSS',
    deskripsi: 'Verifikasi NIB dan KBLI',
    pic: 'Direktur',
    targetWaktu: '2027-01-20',
    status: 'belum',
    progresPersen: 0,
    buktiPencapaian: '',
    updatedAtIso: '2026-12-01T00:00:00.000Z',
    updatedByNama: 'Admin Awal',
  };

  const step1 = appendMilestoneProgressUpdate(base, {
    progresPersen: 40,
    catatanPencapaian: 'Verifikasi berkas awal selesai',
    olehNama: 'Rizky',
    nowIso: '2026-12-10T08:00:00.000Z',
  });

  assert.equal(step1.progresPersen, 40);
  assert.equal(step1.status, 'proses');
  assert.equal(step1.buktiPencapaian, 'Verifikasi berkas awal selesai');
  assert.equal(step1.riwayat?.length, 1);
  assert.equal(step1.riwayat?.[0]?.previousProgresPersen, 0);
  assert.equal(step1.riwayat?.[0]?.progresPersen, 40);
  assert.equal(step1.riwayat?.[0]?.previousStatus, 'belum');
  assert.equal(step1.riwayat?.[0]?.status, 'proses');
  assert.equal(step1.riwayat?.[0]?.catatanPencapaian, 'Verifikasi berkas awal selesai');
  assert.equal(step1.riwayat?.[0]?.olehNama, 'Rizky');

  const step2 = appendMilestoneProgressUpdate(step1, {
    progresPersen: 100,
    catatanPencapaian: '   ',
    olehNama: 'Dina',
    nowIso: '2026-12-12T09:30:00.000Z',
  });

  assert.equal(step2.progresPersen, 100);
  assert.equal(step2.status, 'tercapai');
  assert.equal(step2.buktiPencapaian, 'Verifikasi berkas awal selesai');
  assert.equal(step2.riwayat?.length, 2);
  assert.equal(step2.riwayat?.[0]?.progresPersen, 100);
  assert.equal(step2.riwayat?.[0]?.previousProgresPersen, 40);
  assert.equal(step2.riwayat?.[0]?.status, 'tercapai');
  assert.equal(step2.riwayat?.[0]?.catatanPencapaian, '');
  assert.equal(step2.riwayat?.[1]?.progresPersen, 40);
  assert.equal(step1.hasBeenUpdated, true);
  assert.equal(step1.createdAtIso, '2026-12-01T00:00:00.000Z');
  assert.equal(step2.createdAtIso, '2026-12-01T00:00:00.000Z');
  assert.equal(hasMilestoneBeenUpdated(base), false);
  assert.equal(hasMilestoneBeenUpdated(step1), true);
  assert.equal(
    hasMilestoneBeenUpdated({
      ...base,
      createdAtIso: '2026-12-01T00:00:00.000Z',
      updatedAtIso: '2026-12-01T00:00:00.000Z',
      hasBeenUpdated: false,
      riwayat: [],
    }),
    false,
  );
  assert.equal(
    hasMilestoneBeenUpdated({
      ...base,
      createdAtIso: '2026-12-01T00:00:00.000Z',
      updatedAtIso: '2026-12-02T00:00:00.000Z',
      hasBeenUpdated: false,
      riwayat: [],
    }),
    true,
  );
});

test('normalizeMilestoneItem sorts unsorted riwayat newest-first and defaults missing riwayat to []', () => {
  const withoutHistory = normalizeMilestoneItem({
    id: 'm-no-hist',
    fase: 'Target Internal',
    judul: 'Tanpa riwayat',
    deskripsi: '',
    pic: 'Tim',
    targetWaktu: '2027-02-01',
    status: 'belum',
    progresPersen: 0,
    buktiPencapaian: '',
    updatedAtIso: '2026-12-01T00:00:00.000Z',
    updatedByNama: 'Admin',
  });
  assert.deepEqual(withoutHistory.riwayat, []);

  const unsorted = normalizeMilestoneItem({
    ...withoutHistory,
    progresPersen: 75,
    status: 'proses',
    riwayat: [
      {
        id: 'h-old',
        progresPersen: 20,
        status: 'belum',
        catatanPencapaian: ' Awal ',
        olehNama: 'A',
        createdAtIso: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'h-new',
        progresPersen: 75,
        status: 'belum',
        catatanPencapaian: 'Lanjut',
        olehNama: 'B',
        createdAtIso: '2026-12-05T10:00:00.000Z',
      },
    ],
  });

  assert.equal(unsorted.riwayat?.[0]?.id, 'h-new');
  assert.equal(unsorted.riwayat?.[0]?.status, 'proses');
  assert.equal(unsorted.riwayat?.[1]?.id, 'h-old');
  assert.equal(unsorted.riwayat?.[1]?.status, 'proses');
  assert.equal(unsorted.riwayat?.[1]?.catatanPencapaian, 'Awal');
});

test('sorting helpers and buildCloudflareMigrationExportPayload structure snapshot cleanly', () => {
  const notes: CatatanUmumRecord[] = [
    {
      id: 'n1',
      judul: 'Biasa Terbaru',
      kategori: 'Umum',
      isi: 'Isi 1',
      disematkan: false,
      status: 'terbuka',
      ditulisOlehUserId: 'u1',
      ditulisOlehNama: 'Tim',
      createdAtIso: '2026-01-02T00:00:00.000Z',
      updatedAtIso: '2026-01-05T00:00:00.000Z',
    },
    {
      id: 'n2',
      judul: 'Disematkan',
      kategori: 'Keputusan Manajemen',
      isi: 'Isi 2',
      disematkan: true,
      status: 'terbuka',
      ditulisOlehUserId: 'u1',
      ditulisOlehNama: 'Tim',
      createdAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    },
  ];

  const sortedNotes = sortNotesPinnedFirst(notes);
  assert.equal(sortedNotes[0]?.id, 'n2');

  const docs: DokumenFilingRecord[] = [
    {
      id: 'd1',
      judul: 'Lama',
      kategoriRak: 'Umum',
      nomorDokumen: '1',
      tanggalDokumen: '2026-01-01',
      divisi: 'korporat',
      ringkasan: '',
      namaFile: null,
      ukuranByte: null,
      mimeType: null,
      mediaId: null,
      urlBerkas: null,
      statusFiling: 'aktif',
      diarsipOlehNama: 'Admin',
      createdAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'd2',
      judul: 'Baru',
      kategoriRak: 'Umum',
      nomorDokumen: '2',
      tanggalDokumen: '2026-01-03',
      divisi: 'korporat',
      ringkasan: '',
      namaFile: null,
      ukuranByte: null,
      mimeType: null,
      mediaId: null,
      urlBerkas: null,
      statusFiling: 'aktif',
      diarsipOlehNama: 'Admin',
      createdAtIso: '2026-01-03T00:00:00.000Z',
      updatedAtIso: '2026-01-03T00:00:00.000Z',
    },
  ];
  assert.equal(sortDocsLatestFirst(docs)[0]?.id, 'd2');

  const finance: LeanFinanceEntry[] = [
    {
      id: 'f1',
      tanggal: '2026-01-01',
      jenis: 'pengeluaran',
      kategoriPos: 'Biaya Kantor & Digital',
      divisi: 'korporat',
      deskripsi: 'A',
      nominalRp: 1000,
      referensiDokumen: '',
      recordedByNama: 'Admin',
      createdAtIso: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'f2',
      tanggal: '2026-01-02',
      jenis: 'pemasukan',
      kategoriPos: 'Proyek / PO Klien',
      divisi: 'korporat',
      deskripsi: 'B',
      nominalRp: 2000,
      referensiDokumen: '',
      recordedByNama: 'Admin',
      createdAtIso: '2026-01-02T00:00:00.000Z',
    },
  ];
  assert.equal(sortFinanceLatestFirst(finance)[0]?.id, 'f2');

  const snapshot = buildCloudflareMigrationExportPayload({
    milestones: [],
    financeEntries: finance,
    budgetPlans: [],
    catatanUmum: sortedNotes,
    dokumenFiling: docs,
    legalChecklist: [],
  });
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.targetPlatform, 'cloudflare-d1-r2');
  assert.equal(snapshot.data.financeEntries.length, 2);
  assert.equal(snapshot.data.catatanUmum.length, 2);
  assert.equal(snapshot.data.dokumenFiling.length, 2);
});
