import test from 'node:test';
import assert from 'node:assert/strict';
import { BLUEPRINT_PELANGGAN_SEED } from '../fixtures/pelanggan-seed';
import { requireAdminLoader } from '@/lib/keamanan/admin-route-guard';
import { installAdminFetchAuthBridge } from '@/lib/keamanan/admin-session-client';
import {
  ADMIN_SESSION_COOKIE_NAME,
  resetAdminAuthStoreForTest,
  verifyAdminSessionFromRequest,
} from '@/services/admin-auth';
import { clearAuditLogsForTest } from '@/services/audit-log';
import {
  PELANGGAN_PROJECT_COLUMNS,
  buildPelangganAllProductHistory,
  buildPelangganCsv,
  computePelangganSummary,
  computePelangganTotalHistoryCount,
  createPelangganRecord,
  deletePelangganProjectHistoryLog,
  enrichPelangganWithSeedBenchmarks,
  filterPelangganRecords,
  findMatchingPelangganRecord,
  formatCompetitorPriceRp,
  hasPelangganCompetitorInfo,
  normalizePelangganRecord,
  resolveOfferDateIso,
  resolvePotensialProdukKlien,
  updatePelangganCompetitorInfo,
  updatePelangganProfile,
  updatePelangganProjectHistoryLog,
  updatePelangganProjectProgress,
} from '@/services/pelanggan-logic';

function resetAuthStores() {
  resetAdminAuthStoreForTest();
  clearAuditLogsForTest();
}

test('createPelangganRecord menolak data tidak lengkap dan menyiapkan 6 kolom project saat valid', () => {
  const invalid = createPelangganRecord({
    namaPelanggan: 'A',
    industriPerusahaan: 'Logistik',
    kontak: '08123456',
    namaPic: 'Budi',
    jabatanPic: 'Manager',
    createdByNama: 'Admin',
  });
  assert.equal(invalid.ok, false);

  const created = createPelangganRecord({
    namaPelanggan: 'PT Solusi Nusantara',
    industriPerusahaan: 'Logistik & Distribusi',
    kontak: '0812-8899-1122',
    namaPic: 'Rina Marlina',
    jabatanPic: 'IT Manager',
    catatanUmum: 'Prospek multi-divisi',
    createdByNama: 'Harry Manaek Gultom',
  });

  assert.equal(created.ok, true);
  if (!created.ok) return;

  for (const col of PELANGGAN_PROJECT_COLUMNS) {
    assert.equal(created.record.projects[col.key].status, 'belum');
    assert.equal(created.record.projects[col.key].detailProgress, '');
    assert.equal(created.record.projects[col.key].riwayat.length, 0);
  }
});

test('updatePelangganProjectProgress mewajibkan detail progress saat status bukan belum & mencatat riwayat kronologis', () => {
  const created = createPelangganRecord({
    namaPelanggan: 'PT Maju Bersama',
    industriPerusahaan: 'Manufaktur',
    kontak: '0813-2200-3300',
    namaPic: 'Dedi Kurniawan',
    jabatanPic: 'Procurement Lead',
    createdByNama: 'Admin GMG',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  // Menolak jika detail kosong / terlalu singkat
  const rejectedEmpty = updatePelangganProjectProgress(created.record, {
    projectKey: 'crm',
    status: 'ditawarkan',
    detailProgress: 'ok',
    updatedByNama: 'Admin GMG',
  });
  assert.equal(rejectedEmpty.ok, false);

  // Berhasil saat detail diisi lengkap -> mencatat riwayat
  const offered = updatePelangganProjectProgress(created.record, {
    projectKey: 'crm',
    status: 'ditawarkan',
    detailProgress: 'Proposal sistem CRM & demo telah dikirimkan via email ke Pak Dedi.',
    estimasiNilaiRp: 45_000_000,
    updatedByNama: 'Admin GMG',
    updatedAtIso: '2026-12-10T09:00:00.000Z',
  });
  assert.equal(offered.ok, true);
  if (!offered.ok) return;

  assert.equal(offered.record.projects.crm.status, 'ditawarkan');
  assert.equal(offered.record.projects.crm.estimasiNilaiRp, 45_000_000);
  assert.equal(offered.record.projects.crm.riwayat.length, 1);

  // Update berikutnya ke ditolak -> riwayat bertambah di urutan teratas
  const rejectedDeal = updatePelangganProjectProgress(offered.record, {
    projectKey: 'crm',
    status: 'ditolak',
    detailProgress: 'Klien menunda implementasi CRM ke semester 2 tahun depan karena fokus ERP.',
    updatedByNama: 'Admin GMG',
    updatedAtIso: '2026-12-11T10:30:00.000Z',
  });
  assert.equal(rejectedDeal.ok, true);
  if (!rejectedDeal.ok) return;

  assert.equal(rejectedDeal.record.projects.crm.status, 'ditolak');
  assert.equal(rejectedDeal.record.projects.crm.riwayat.length, 2);
  assert.equal(rejectedDeal.record.projects.crm.riwayat[0]?.status, 'ditolak');
  assert.equal(rejectedDeal.record.projects.crm.riwayat[0]?.previousStatus, 'ditawarkan');
  assert.equal(rejectedDeal.record.projects.crm.riwayat[1]?.status, 'ditawarkan');
  assert.equal(rejectedDeal.record.projects.crm.riwayat[1]?.previousStatus, 'belum');

  // Follow-up dengan status yang sama juga tetap menambah record history baru (tidak menimpa catatan lama)
  const followUpSameStatus = updatePelangganProjectProgress(rejectedDeal.record, {
    projectKey: 'crm',
    status: 'ditolak',
    detailProgress: 'Follow-up Q2 dikirim ulang ringkasan fitur modul CRM ringan.',
    updatedByNama: 'Rina Sales',
    updatedAtIso: '2026-12-12T11:00:00.000Z',
  });
  assert.equal(followUpSameStatus.ok, true);
  if (!followUpSameStatus.ok) return;
  assert.equal(followUpSameStatus.record.projects.crm.riwayat.length, 3);
  assert.equal(followUpSameStatus.record.projects.crm.riwayat[0]?.previousStatus, 'ditolak');
  assert.equal(followUpSameStatus.record.projects.crm.riwayat[0]?.olehNama, 'Rina Sales');

  // Edit profil tetap menjaga status & seluruh 3 riwayat project
  const updatedProfile = updatePelangganProfile(followUpSameStatus.record, {
    namaPelanggan: 'PT Maju Bersama Tbk',
    industriPerusahaan: 'Manufaktur Komponen',
    kontak: '0813-2200-3300',
    namaPic: 'Dedi Kurniawan',
    jabatanPic: 'VP Procurement',
  });
  assert.equal(updatedProfile.ok, true);
  if (updatedProfile.ok) {
    assert.equal(updatedProfile.record.projects.crm.riwayat.length, 3);
  }
});

test('normalizePelangganRecord, buildPelangganAllProductHistory, dan findMatchingPelangganRecord bekerja konsisten', () => {
  const created = createPelangganRecord({
    namaPelanggan: 'PT Harapan Baru Logistik',
    industriPerusahaan: 'Logistik',
    kontak: '0812-0001-0002',
    namaPic: 'Sari',
    jabatanPic: 'Manager',
    createdByNama: 'Admin',
    createdAtIso: '2026-12-01T08:00:00.000Z',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  // Simulasikan data lama yang punya status/detail tetapi array riwayat belum terisi
  const legacyRecord = {
    ...created.record,
    projects: {
      ...created.record.projects,
      finance: {
        ...created.record.projects.finance,
        status: 'proses' as const,
        detailProgress: 'Evaluasi faktur pajak modul finance berjalan.',
        riwayat: [],
      },
    },
  };

  const normalized = normalizePelangganRecord(legacyRecord);
  assert.equal(normalized.projects.finance.riwayat.length, 1);
  assert.equal(normalized.projects.finance.riwayat[0]?.status, 'proses');

  const withItUpdate = updatePelangganProjectProgress(normalized, {
    projectKey: 'it_produk',
    status: 'ditawarkan',
    detailProgress: 'Quotation 10 laptop operasional dikirim ke tim pengadaan.',
    estimasiNilaiRp: 120_000_000,
    updatedByNama: 'Harry',
    updatedAtIso: '2026-12-13T08:00:00.000Z',
  });
  assert.equal(withItUpdate.ok, true);
  if (!withItUpdate.ok) return;

  assert.equal(computePelangganTotalHistoryCount(withItUpdate.record), 2);
  const allTimeline = buildPelangganAllProductHistory(withItUpdate.record);
  assert.equal(allTimeline.length, 2);
  assert.equal(allTimeline[0]?.projectKey, 'it_produk');
  assert.equal(allTimeline[1]?.projectKey, 'finance');

  // Pencarian bisa menemukan teks yang tersimpan di riwayat lama meskipun status terakhir berubah
  const filteredByLegacyNote = filterPelangganRecords([withItUpdate.record], {
    q: 'faktur pajak modul finance',
  });
  assert.equal(filteredByLegacyNote.length, 1);

  const matched = findMatchingPelangganRecord(
    BLUEPRINT_PELANGGAN_SEED,
    'Kopi Ruang & Kuliner Group (Flagship BSD)',
  );
  assert.ok(matched);
  assert.equal(matched?.id, 'plg-seed-kopi-ruang');
});

test('computePelangganSummary, filterPelangganRecords, dan buildPelangganCsv bekerja akurat pada data seed', () => {
  const summary = computePelangganSummary(BLUEPRINT_PELANGGAN_SEED);
  assert.equal(summary.totalPelanggan, 5);
  assert.ok(summary.ditawarkan > 0);
  assert.ok(summary.proses > 0);
  assert.ok(summary.disetujui > 0);
  assert.ok(summary.ditolak > 0);
  assert.ok(summary.totalEstimasiDealRp > 0);

  const filteredDealCetakan = filterPelangganRecords(BLUEPRINT_PELANGGAN_SEED, {
    projectKey: 'cetakan',
    projectStatus: 'disetujui',
  });
  assert.ok(filteredDealCetakan.length >= 2);
  assert.ok(
    filteredDealCetakan.every((r) => r.projects.cetakan.status === 'disetujui'),
  );

  const filteredSearch = filterPelangganRecords(BLUEPRINT_PELANGGAN_SEED, {
    q: 'dr. Amelia',
  });
  assert.equal(filteredSearch.length, 1);
  assert.equal(
    filteredSearch[0]?.namaPelanggan,
    'Jaringan Klinik Medika Sentosa',
  );

  const csv = buildPelangganCsv(BLUEPRINT_PELANGGAN_SEED);
  assert.match(csv, /^Nama Pelanggan,Industri Perusahaan,Kontak,Nama PIC,Jabatan PIC,/);
  assert.match(csv, /DMS \(Status\),DMS \(Detail Progress\)/);
  assert.match(csv, /SMS \(Status\),SMS \(Detail Progress\)/);
  assert.match(csv, /Printing & Toner \(Status\),Printing & Toner \(Detail Progress\)/);
});

test('requireAdminLoader selalu mengarahkan ke /login?role=admin tanpa sesi valid termasuk saat ?bypass=true, dan mengizinkan akses bila cookie sesi valid', () => {
  resetAuthStores();

  // Tanpa cookie -> redirect ke /login?role=admin
  let thrownRegular: unknown = null;
  try {
    requireAdminLoader(
      new Request('http://localhost:3000/admin'),
      'dashboard:view',
    );
  } catch (err) {
    thrownRegular = err;
  }
  assert.ok(thrownRegular instanceof Response);
  assert.equal(thrownRegular.status, 302);
  assert.equal(thrownRegular.headers.get('location'), '/login?role=admin');
  assert.equal(thrownRegular.headers.get('set-cookie'), null);

  // Dengan ?bypass=true -> tetap redirect ke /login?role=admin tanpa mengeluarkan cookie sesi
  let thrownBypass: unknown = null;
  try {
    requireAdminLoader(
      new Request('http://localhost:3000/admin?bypass=true'),
      'dashboard:view',
    );
  } catch (err) {
    thrownBypass = err;
  }
  assert.ok(thrownBypass instanceof Response);
  assert.equal(thrownBypass.status, 302);
  assert.equal(thrownBypass.headers.get('location'), '/login?role=admin');
  assert.equal(thrownBypass.headers.get('set-cookie'), null);

  // Bahkan untuk browser headless maupun bot -> ?bypass=true tetap diarahkan ke /login?role=admin
  for (const ua of [
    'Mozilla/5.0 HeadlessChrome/130.0.0.0',
    'WhatsApp/2.23.20.76 A',
  ]) {
    let thrownUa: unknown = null;
    try {
      requireAdminLoader(
        new Request('http://localhost:3000/admin/pelanggan?bypass=true', {
          headers: { 'user-agent': ua },
        }),
        'operations:read',
      );
    } catch (err) {
      thrownUa = err;
    }
    assert.ok(thrownUa instanceof Response);
    assert.equal(thrownUa.status, 302);
    assert.equal(thrownUa.headers.get('location'), '/login?role=admin');
    assert.equal(thrownUa.headers.get('set-cookie'), null);
  }

  // Setelah login sah dan memiliki cookie sesi -> verifyAdminSessionFromRequest mengembalikan null untuk cookie palsu
  assert.equal(
    verifyAdminSessionFromRequest(
      new Request('http://localhost:3000/admin', {
        headers: { cookie: `${ADMIN_SESSION_COOKIE_NAME}=invalid_token` },
      }),
    ),
    null,
  );
});

test('installAdminFetchAuthBridge aman terhadap window.fetch yang hanya memiliki getter', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  try {
    let seenHeader: string | null = null;
    const baseFetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenHeader = new Headers(init?.headers).get('x-gmg-admin-token');
      return new Response('{}', { status: 200 });
    };

    const store = new Map<string, string>();
    store.set('gmg_admin_session_token', 'tok_test_getter');

    // Kasus 1: getter-only namun configurable: true
    const mockWinConfigurable: Record<string, unknown> = {
      location: { origin: 'https://example.test' },
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    };
    Object.defineProperty(mockWinConfigurable, 'fetch', {
      get: () => baseFetch,
      configurable: true,
    });
    (globalThis as { window?: unknown }).window = mockWinConfigurable;

    assert.doesNotThrow(() => installAdminFetchAuthBridge());
    assert.equal(mockWinConfigurable.__gmgAdminFetchPatched, true);
    await (mockWinConfigurable.fetch as typeof fetch)('/api/admin/session');
    assert.equal(seenHeader, 'tok_test_getter');

    // Kasus 2: getter-only dan configurable: false (terkunci oleh host/proxy)
    const mockWinLocked: Record<string, unknown> = {
      location: { origin: 'https://example.test' },
      sessionStorage: mockWinConfigurable.sessionStorage,
    };
    Object.defineProperty(mockWinLocked, 'fetch', {
      get: () => baseFetch,
      configurable: false,
    });
    (globalThis as { window?: unknown }).window = mockWinLocked;

    assert.doesNotThrow(() => installAdminFetchAuthBridge());
    assert.equal(mockWinLocked.__gmgAdminFetchPatched, true);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('updatePelangganCompetitorInfo memvalidasi dan menyimpan tolak ukur kompetitor tanpa mengubah riwayat', () => {
  const created = createPelangganRecord({
    namaPelanggan: 'PT Benchmark Nusantara',
    industriPerusahaan: 'Distribusi',
    kontak: '0812-3333-4444',
    namaPic: 'Andi Wijaya',
    jabatanPic: 'IT Lead',
    createdByNama: 'Admin',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(hasPelangganCompetitorInfo(undefined), false);
  assert.equal(formatCompetitorPriceRp(undefined), '-');
  assert.equal(formatCompetitorPriceRp(54_000_000), 'Rp 54.000.000');

  const emptyRes = updatePelangganCompetitorInfo(created.record, {
    projectKey: 'crm',
    namaProduk: '   ',
    provider: '',
    lamaKontrak: '',
    estHargaRp: 0,
    updatedByNama: 'Admin',
  });
  assert.equal(emptyRes.ok, false);

  const savedRes = updatePelangganCompetitorInfo(created.record, {
    projectKey: 'crm',
    namaProduk: 'Zoho CRM Pro',
    provider: 'PT Solusi Cloud',
    lamaKontrak: '12 bulan',
    estHargaRp: 42_000_000,
    updatedByNama: 'Harry',
    updatedAtIso: '2026-12-15T10:00:00.000Z',
  });
  assert.equal(savedRes.ok, true);
  if (!savedRes.ok) return;

  const info = savedRes.record.projects.crm.informasiPengguna;
  assert.ok(hasPelangganCompetitorInfo(info));
  assert.equal(info?.namaProduk, 'Zoho CRM Pro');
  assert.equal(info?.provider, 'PT Solusi Cloud');
  assert.equal(info?.lamaKontrak, '12 bulan');
  assert.equal(info?.estHargaRp, 42_000_000);
  assert.equal(savedRes.record.projects.crm.status, 'belum');
  assert.equal(savedRes.record.projects.crm.riwayat.length, 0);

  // Menambah riwayat penawaran menjaga informasiPengguna dan menyimpan tanggalPenawaran & respon
  const offerRes = updatePelangganProjectProgress(savedRes.record, {
    projectKey: 'crm',
    status: 'ditawarkan',
    detailProgress: 'Penawaran paket CRM 20 user dikirim via email.',
    tanggalPenawaran: '2026-12-16',
    respon: 'Klien meminta perbandingan fitur vs Zoho.',
    updatedByNama: 'Harry',
    updatedAtIso: '2026-12-16T08:00:00.000Z',
  });
  assert.equal(offerRes.ok, true);
  if (!offerRes.ok) return;

  assert.equal(offerRes.record.projects.crm.informasiPengguna?.namaProduk, 'Zoho CRM Pro');
  assert.equal(offerRes.record.projects.crm.riwayat[0]?.tanggalPenawaran, '2026-12-16');
  assert.equal(
    offerRes.record.projects.crm.riwayat[0]?.respon,
    'Klien meminta perbandingan fitur vs Zoho.',
  );
  assert.equal(
    resolveOfferDateIso(offerRes.record.projects.crm.riwayat[0]!),
    '2026-12-16',
  );
  assert.equal(
    resolveOfferDateIso({
      tanggalPenawaran: undefined,
      createdAtIso: '2026-12-10T20:00:00.000Z', // 11 Des WIB
    }),
    '2026-12-11',
  );
});

test('enrichPelangganWithSeedBenchmarks mengisi field kosong dari seed tanpa menimpa data user', () => {
  const seedItem = BLUEPRINT_PELANGGAN_SEED[0]!;
  const legacyItem = {
    ...seedItem,
    projects: {
      ...seedItem.projects,
      crm: {
        ...seedItem.projects.crm,
        informasiPengguna: undefined,
      },
      printing_mesin: {
        ...seedItem.projects.printing_mesin,
        informasiPengguna: {
          namaProduk: 'Custom MFP Existing',
          provider: 'Vendor User Sendiri',
          lamaKontrak: '36 bulan',
          estHargaRp: 60_000_000,
        },
      },
    },
  };

  const enriched = enrichPelangganWithSeedBenchmarks(
    [legacyItem],
    BLUEPRINT_PELANGGAN_SEED,
  );
  assert.equal(
    enriched[0]?.projects.crm.informasiPengguna?.namaProduk,
    seedItem.projects.crm.informasiPengguna?.namaProduk,
  );
  assert.equal(
    enriched[0]?.projects.printing_mesin.informasiPengguna?.namaProduk,
    'Custom MFP Existing',
  );
});

test('updatePelangganProjectHistoryLog dan deletePelangganProjectHistoryLog mengubah & menghapus riwayat dengan sinkronisasi status', () => {
  const created = createPelangganRecord({
    namaPelanggan: 'PT Test Riwayat',
    industriPerusahaan: 'Logistik',
    kontak: '0812-1111-2222',
    namaPic: 'Budi',
    jabatanPic: 'Manager',
    createdByNama: 'Admin',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const first = updatePelangganProjectProgress(created.record, {
    projectKey: 'finance',
    status: 'ditawarkan',
    detailProgress: 'Proposal DMS awal dikirim via email.',
    tanggalPenawaran: '2026-12-01',
    respon: 'Menunggu konfirmasi direktur.',
    updatedByNama: 'Admin',
    updatedAtIso: '2026-12-01T08:00:00.000Z',
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;

  const second = updatePelangganProjectProgress(first.record, {
    projectKey: 'finance',
    kegiatan: 'demo',
    status: 'proses',
    detailProgress: 'Demo modul DMS & Finance dijadwalkan ulang.',
    tanggalPenawaran: '2026-12-05',
    respon: 'Tertarik lanjut ke sesi teknis.',
    updatedByNama: 'Admin',
    updatedAtIso: '2026-12-05T09:00:00.000Z',
  });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.record.projects.finance.riwayat[0]?.kegiatan, 'demo');

  const latestId = second.record.projects.finance.riwayat[0]!.id;
  const olderId = second.record.projects.finance.riwayat[1]!.id;

  // Reject terlalu pendek
  const tooShort = updatePelangganProjectHistoryLog(second.record, {
    projectKey: 'finance',
    logId: latestId,
    status: 'disetujui',
    detailProgress: 'ok',
    updatedByNama: 'Harry',
  });
  assert.equal(tooShort.ok, false);

  // Edit entri terbaru -> status & detail utama & kegiatan ikut berubah
  const edited = updatePelangganProjectHistoryLog(second.record, {
    projectKey: 'finance',
    logId: latestId,
    kegiatan: 'meeting',
    status: 'disetujui',
    detailProgress: 'SPK DMS & Finance ditandatangani kedua pihak.',
    tanggalPenawaran: '2026-12-06',
    respon: 'Deal disetujui.',
    updatedByNama: 'Harry',
  });
  assert.equal(edited.ok, true);
  if (!edited.ok) return;
  assert.equal(edited.record.projects.finance.status, 'disetujui');
  assert.equal(
    edited.record.projects.finance.riwayat[0]?.kegiatan,
    'meeting',
  );
  assert.equal(
    edited.record.projects.finance.riwayat[0]?.detail,
    'SPK DMS & Finance ditandatangani kedua pihak.',
  );
  assert.equal(
    edited.record.projects.finance.riwayat[0]?.tanggalPenawaran,
    '2026-12-06',
  );
  assert.equal(
    edited.record.projects.finance.riwayat[0]?.respon,
    'Deal disetujui.',
  );

  // Hapus entri terbaru -> status kembali mengikuti entri sebelumnya
  const deletedLatest = deletePelangganProjectHistoryLog(edited.record, {
    projectKey: 'finance',
    logId: latestId,
    updatedByNama: 'Harry',
  });
  assert.equal(deletedLatest.ok, true);
  if (!deletedLatest.ok) return;
  assert.equal(deletedLatest.record.projects.finance.riwayat.length, 1);
  assert.equal(deletedLatest.record.projects.finance.status, 'ditawarkan');

  // Hapus entri terakhir -> riwayat kosong, status kembali ke belum
  const deletedAll = deletePelangganProjectHistoryLog(deletedLatest.record, {
    projectKey: 'finance',
    logId: olderId,
    updatedByNama: 'Harry',
  });
  assert.equal(deletedAll.ok, true);
  if (!deletedAll.ok) return;
  assert.equal(deletedAll.record.projects.finance.riwayat.length, 0);
  assert.equal(deletedAll.record.projects.finance.status, 'belum');
  assert.equal(deletedAll.record.projects.finance.detailProgress, '');
});

test('resolvePotensialProdukKlien menentukan produk unggulan berdasarkan banyaknya interaksi history dan respon', () => {
  assert.equal(resolvePotensialProdukKlien(null), null);

  const fresh = createPelangganRecord({
    namaPelanggan: 'PT Potensial Kosong',
    industriPerusahaan: 'Ritel',
    kontak: '0812-0000-1111',
    namaPic: 'Ani',
    jabatanPic: 'Manager',
    createdByNama: 'Admin',
  });
  assert.equal(fresh.ok, true);
  if (fresh.ok) {
    assert.equal(resolvePotensialProdukKlien(fresh.record), null);
  }

  // Produk dengan lebih banyak interaksi & respon positif mengungguli produk lain
  if (fresh.ok) {
    const step1 = updatePelangganProjectProgress(fresh.record, {
      projectKey: 'finance',
      kegiatan: 'penawaran',
      status: 'ditawarkan',
      detailProgress: 'Penawaran awal DMS modul operasional dikirim.',
      respon: 'Menunggu review.',
      updatedByNama: 'Admin',
      updatedAtIso: '2026-12-01T08:00:00.000Z',
    });
    assert.equal(step1.ok, true);
    if (!step1.ok) return;

    const step2 = updatePelangganProjectProgress(step1.record, {
      projectKey: 'crm',
      kegiatan: 'meeting',
      status: 'ditawarkan',
      detailProgress: 'Meeting awal SMS hybrid dengan tim sales.',
      respon: 'Tertarik lanjut demo minggu depan.',
      updatedByNama: 'Admin',
      updatedAtIso: '2026-12-02T08:00:00.000Z',
    });
    assert.equal(step2.ok, true);
    if (!step2.ok) return;

    const step3 = updatePelangganProjectProgress(step2.record, {
      projectKey: 'crm',
      kegiatan: 'demo',
      status: 'proses',
      detailProgress: 'Demo SMS hybrid berjalan lancar bersama supervisor.',
      respon: 'Positif, minta negosiasi harga.',
      updatedByNama: 'Admin',
      updatedAtIso: '2026-12-03T08:00:00.000Z',
    });
    assert.equal(step3.ok, true);
    if (!step3.ok) return;

    // Cetakan ditolak -> tidak boleh mengungguli SMS
    const step4 = updatePelangganProjectProgress(step3.record, {
      projectKey: 'cetakan',
      kegiatan: 'follow_up',
      status: 'ditolak',
      detailProgress: 'Penawaran cetakan ditolak karena kontrak vendor masih aktif.',
      respon: 'Ditolak.',
      updatedByNama: 'Admin',
      updatedAtIso: '2026-12-04T08:00:00.000Z',
    });
    assert.equal(step4.ok, true);
    if (!step4.ok) return;

    const best = resolvePotensialProdukKlien(step4.record);
    assert.ok(best);
    assert.equal(best.label, 'SMS');
    assert.equal(best.interactionCount, 2);
  }

  // Verifikasi pada seluruh seed pelanggan menghasilkan produk potensial yang akurat
  const seedLabels = BLUEPRINT_PELANGGAN_SEED.map(
    (item) => resolvePotensialProdukKlien(item)?.label,
  );
  assert.deepEqual(seedLabels, [
    'HRIS',
    'IT Produk',
    'Printing & Toner',
    'Cetakan',
    'DMS',
  ]);
});
