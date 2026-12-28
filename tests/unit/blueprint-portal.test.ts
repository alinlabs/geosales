import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_COMPANY_PROFILE,
  BLUEPRINT_DIVISIONS,
  BLUEPRINT_KBLI_LIST,
  BLUEPRINT_SINERGI_CROSS_SELLING,
  BLUEPRINT_SKEMA_KOMERSIAL,
} from '@/data/blueprint-catalog';
import { loadLayananJson } from '@/data/loader';
import { buildSitemapEntries } from '@/lib/seo/sitemap';
import {
  bootstrapFirstSuperAdmin,
  createAdminUserBySuperAdmin,
  resetAdminAuthStoreForTest,
  type VerifiedAdminSession,
} from '@/services/admin-auth';
import { clearAuditLogsForTest } from '@/services/audit-log';
import {
  addBudgetPlanRowFromAdmin,
  addLeanFinanceEntryFromAdmin,
  buildBusinessDocumentPreview,
  createDokumenFilingFromAdmin,
  createMilestoneFromAdmin,
  createPricingRequestFromAdmin,
  deleteBudgetPlanRowFromAdmin,
  deleteCatatanUmumFromAdmin,
  deleteDokumenFilingFromAdmin,
  deleteMilestoneFromAdmin,
  getFinanceSnapshotForAdmin,
  listCatatanUmumForAdmin,
  listCrmForAdmin,
  listDokumenFilingForAdmin,
  listGtmPlansForAdmin,
  listLegalChecklistForAdmin,
  listMilestonesForAdmin,
  listPricingRequestsForAdmin,
  resetBlueprintPortalStoreForTest,
  resolveFilingBinaryForAdmin,
  reviewPricingRequestFromAdmin,
  updateBudgetPlanRowFromAdmin,
  updateDokumenFilingStatusFromAdmin,
  updateGtmPlanFromAdmin,
  updateLegalChecklistItemFromAdmin,
  updateMilestoneFromAdmin,
  upsertCatatanUmumFromAdmin,
  upsertCrmRecordFromAdmin,
} from '@/services/blueprint-portal-store';

function resetAll() {
  resetAdminAuthStoreForTest();
  resetBlueprintPortalStoreForTest();
  clearAuditLogsForTest();
}

test('katalog Blueprint memuat identitas 1 PT 2 Divisi, produk IT & RuangKarya, KBLI OSS RBA, serta sinergi cross-selling', () => {
  assert.equal(BLUEPRINT_COMPANY_PROFILE.namaResmi, 'PT Galaksi Mitra Gemilang');
  assert.equal(BLUEPRINT_COMPANY_PROFILE.tahunBerdiri, 2021);
  assert.equal(BLUEPRINT_COMPANY_PROFILE.targetReLaunching, '1 Januari 2027');
  assert.equal(
    BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama,
    'Harry Manaek Gultom',
  );

  assert.equal(BLUEPRINT_DIVISIONS.length, 2);
  const itDiv = BLUEPRINT_DIVISIONS.find((d) => d.id === 'gmg_technology');
  const rkDiv = BLUEPRINT_DIVISIONS.find((d) => d.id === 'ruangkarya');
  assert.ok(itDiv);
  assert.ok(rkDiv);

  const hwGroups = itDiv.kelompok.filter((k) => k.kategori === 'hardware');
  const swGroups = itDiv.kelompok.filter((k) => k.kategori === 'software');
  assert.equal(hwGroups.length, 4);
  assert.equal(swGroups.length, 4);
  assert.equal(rkDiv.kelompok.length, 5);

  const internalProducts = swGroups
    .flatMap((g) => g.items)
    .filter((item) => item.unggulanProdukGmg)
    .map((item) => item.nama);
  assert.equal(
    internalProducts.some((n) => n.includes('DMS')),
    true,
  );
  assert.equal(
    internalProducts.some((n) => n.includes('SMS')),
    true,
  );
  assert.equal(
    internalProducts.some((n) => n.includes('HRIS')),
    true,
  );

  assert.equal(BLUEPRINT_SKEMA_KOMERSIAL.length, 4);
  assert.equal(BLUEPRINT_SINERGI_CROSS_SELLING.length, 2);
  assert.equal(
    BLUEPRINT_KBLI_LIST.some((k) => k.kode === '46511'),
    true,
  );
  assert.equal(
    BLUEPRINT_KBLI_LIST.some((k) => k.kode === '43304'),
    true,
  );

  // Sitemap memasukkan /katalog-solusi namun tidak mengekspos /admin/*
  const entries = buildSitemapEntries({
    siteUrl: 'https://pt-gmg.com',
    layanan: loadLayananJson(),
    portofolio: [],
    berita: [],
  });
  assert.equal(
    entries.some((e) => e.loc === 'https://pt-gmg.com/katalog-solusi'),
    true,
  );
  assert.equal(
    entries.some((e) => e.loc.includes('/admin')),
    false,
  );
});

test('CRM & GeoMarketing membatasi Sales (editor) hanya pada datanya sendiri sementara Manajemen (super_admin) melihat semua', async () => {
  resetAll();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Harry Manaek Gultom',
    email: 'direktur@pt-gmg.com',
    password: 'SandiDirektur!2027GMG',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const ownerSess: VerifiedAdminSession = {
    sessionId: 'ses_owner',
    user: {
      id: boot.user.id,
      email: boot.user.email,
      nama: boot.user.nama,
      role: 'super_admin',
      aktif: true,
      createdAtIso: boot.user.createdAtIso,
    },
  };

  const salesA = createAdminUserBySuperAdmin({
    actor: ownerSess.user,
    nama: 'Sales Alpha',
    email: 'sales.a@pt-gmg.com',
    password: 'SandiSalesAlpha!2027',
    role: 'editor',
  });
  const salesB = createAdminUserBySuperAdmin({
    actor: ownerSess.user,
    nama: 'Sales Beta',
    email: 'sales.b@pt-gmg.com',
    password: 'SandiSalesBeta!2027',
    role: 'editor',
  });
  assert.equal(salesA.ok && salesB.ok, true);
  if (!salesA.ok || !salesB.ok) return;

  const sessA: VerifiedAdminSession = { sessionId: 'sA', user: salesA.user };
  const sessB: VerifiedAdminSession = { sessionId: 'sB', user: salesB.user };

  const recA = upsertCrmRecordFromAdmin(sessA, {
    kategori: 'pelanggan',
    namaEntitas: 'PT Maju Jakarta',
    industri: 'Manufaktur',
    kotaProvinsi: 'Jakarta Selatan',
    kontakPic: 'Ibu Sari',
    divisiMinat: 'gmg_technology',
    skemaMinat: 'jual_putus_tender',
    statusPipeline: 'aktif_kerjasama',
    estimasiNilaiJutaRp: 450,
    isPerusahaanBesar: true,
    apnNote: 'Perlu ekspansi 40 unit laptop dan server rack pada Q2.',
  });
  const recB = upsertCrmRecordFromAdmin(sessB, {
    kategori: 'calon_pelanggan',
    namaEntitas: 'Kopi Ruang Surabaya',
    industri: 'F&B Ritel',
    kotaProvinsi: 'Surabaya',
    kontakPic: 'Pak Budi',
    divisiMinat: 'ruangkarya',
    skemaMinat: 'kemitraan_subkon',
    statusPipeline: 'presentasi_penawaran',
    estimasiNilaiJutaRp: 120,
  });
  assert.equal(recA.ok && recB.ok, true);
  if (!recA.ok || !recB.ok) return;

  // Sales A hanya melihat Jakarta Selatan, Sales B hanya Surabaya
  const viewA = listCrmForAdmin(sessA);
  const viewB = listCrmForAdmin(sessB);
  const viewOwner = listCrmForAdmin(ownerSess);
  assert.equal(viewA.ok && viewB.ok && viewOwner.ok, true);
  if (!viewA.ok || !viewB.ok || !viewOwner.ok) return;

  assert.equal(viewA.scope, 'own');
  assert.equal(viewA.items.length, 1);
  assert.equal(viewA.items[0]?.namaEntitas, 'PT Maju Jakarta');
  assert.equal(viewA.geoBuckets.length, 1);

  assert.equal(viewB.scope, 'own');
  assert.equal(viewB.items.length, 1);
  assert.equal(viewB.items[0]?.namaEntitas, 'Kopi Ruang Surabaya');

  // Sales B tidak boleh mengubah record milik Sales A
  const forbiddenEdit = upsertCrmRecordFromAdmin(sessB, {
    id: recA.record.id,
    kategori: 'pelanggan',
    namaEntitas: 'Diambil Alih',
    industri: 'Manufaktur',
    kotaProvinsi: 'Jakarta Selatan',
    kontakPic: 'X',
    divisiMinat: 'gmg_technology',
    skemaMinat: 'jual_putus_tender',
    statusPipeline: 'aktif_kerjasama',
    estimasiNilaiJutaRp: 1,
  });
  assert.equal(forbiddenEdit.ok, false);
  if (!forbiddenEdit.ok) assert.equal(forbiddenEdit.status, 403);

  // Manajemen melihat semua entitas dan 2 kota GeoMarketing
  assert.equal(viewOwner.scope, 'all');
  assert.equal(viewOwner.items.length, 2);
  assert.equal(viewOwner.geoBuckets.length, 2);
});

test('alur Pengajuan Harga (Pricing), Approval RBAC, Template Dokumen, Legalitas, Keuangan Ramping, dan 90 Hari GTM berjalan end-to-end', async () => {
  resetAll();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Harry Manaek Gultom',
    email: 'direktur@pt-gmg.com',
    password: 'SandiDirektur!2027GMG',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const ownerSess: VerifiedAdminSession = {
    sessionId: 'ses_owner',
    user: {
      id: boot.user.id,
      email: boot.user.email,
      nama: boot.user.nama,
      role: 'super_admin',
      aktif: true,
      createdAtIso: boot.user.createdAtIso,
    },
  };
  const salesRes = createAdminUserBySuperAdmin({
    actor: ownerSess.user,
    nama: 'Tim Sales',
    email: 'sales@pt-gmg.com',
    password: 'SandiSalesTim!2027',
    role: 'editor',
  });
  assert.equal(salesRes.ok, true);
  if (!salesRes.ok) return;
  const salesSess: VerifiedAdminSession = { sessionId: 'ses_s', user: salesRes.user };

  // Sales mengajukan pricing
  const reqRes = createPricingRequestFromAdmin(salesSess, {
    judulProyek: 'Pengadaan Smart Class IFP',
    namaKlien: 'Yayasan Pendidikan Nusantara',
    divisi: 'gmg_technology',
    skema: 'jual_putus_tender',
    rincianItem: '4 Unit IFP 75 inci + Aplikasi Pendidikan GMG',
    estimasiHppRp: 160_000_000,
    hargaPenawaranRp: 200_000_000,
  });
  assert.equal(reqRes.ok, true);
  if (!reqRes.ok) return;
  assert.equal(reqRes.requestRecord.marginPersen, 20);
  assert.equal(reqRes.requestRecord.status, 'pending_approval');

  // Sales tidak boleh approve sendiri -> 403
  const selfApprove = reviewPricingRequestFromAdmin(salesSess, {
    id: reqRes.requestRecord.id,
    keputusan: 'approved',
  });
  assert.equal(selfApprove.ok, false);
  if (!selfApprove.ok) assert.equal(selfApprove.status, 403);

  // Direktur menyetujui penawaran
  const approved = reviewPricingRequestFromAdmin(ownerSess, {
    id: reqRes.requestRecord.id,
    keputusan: 'approved',
    catatanApproval: 'Margin sehat 20%, lanjutkan kirim quotation.',
  });
  assert.equal(approved.ok, true);
  if (!approved.ok) return;
  assert.equal(approved.requestRecord.status, 'approved');
  assert.equal(approved.requestRecord.approvedByNama, 'Harry Manaek Gultom');

  const listPr = listPricingRequestsForAdmin(ownerSess);
  assert.equal(listPr.ok, true);

  // Preview dokumen Invoice PKP menghitung PPN 11%, sedangkan Delivery Order Rp 0 PPN
  const invDoc = buildBusinessDocumentPreview({
    jenis: 'invoice',
    divisi: 'ruangkarya',
    klienTujuan: 'PT Klien Ritel',
    judulProyek: 'Huruf Timbul & Interior Lobby',
    rincianItem: 'Paket Renovasi & 3D Signage LED',
    subtotalRp: 100_000_000,
  });
  assert.equal(invDoc.ppn11Rp, 11_000_000);
  assert.equal(invDoc.totalRp, 111_000_000);
  assert.match(invDoc.kopSubDivisi, /RuangKarya by GMG/);

  const doDoc = buildBusinessDocumentPreview({
    jenis: 'delivery_order',
    divisi: 'gmg_technology',
    klienTujuan: 'PT Klien Ritel',
    judulProyek: 'Pengiriman Server',
    rincianItem: '2x Rack Server',
    subtotalRp: 100_000_000,
  });
  assert.equal(doDoc.ppn11Rp, 0);

  // Legal checklist awal kosong (tanpa seed lokal)
  const legalList = listLegalChecklistForAdmin(ownerSess);
  assert.equal(legalList.ok, true);
  if (!legalList.ok) return;
  assert.equal(legalList.items.length, 0);
  const legUpd = updateLegalChecklistItemFromAdmin(ownerSess, {
    id: 'leg-pkp-efaktur',
    kondisiSaatIni: 'Sertifikat Elektronik Aktif',
    status: 'selesai',
    catatan: 'Terverifikasi Coretax',
  });
  assert.equal(legUpd.ok, false);

  // Keuangan ramping & anggaran 3 bulan
  const finForbidden = getFinanceSnapshotForAdmin(salesSess);
  assert.equal(finForbidden.ok, false);
  if (!finForbidden.ok) assert.equal(finForbidden.status, 403);

  addLeanFinanceEntryFromAdmin(ownerSess, {
    tanggal: '2026-12-11',
    jenis: 'pemasukan',
    kategoriPos: 'Proyek / PO Klien',
    divisi: 'gmg_technology',
    deskripsi: 'DP Pengadaan IFP',
    nominalRp: 50_000_000,
  });
  addLeanFinanceEntryFromAdmin(ownerSess, {
    tanggal: '2026-12-11',
    jenis: 'pengeluaran',
    kategoriPos: 'Biaya Legal & Pajak',
    divisi: 'korporat',
    deskripsi: 'Pembaruan Akta & e-Faktur',
    nominalRp: 5_000_000,
  });
  updateBudgetPlanRowFromAdmin(ownerSess, {
    id: 'bud-legal',
    bulan1Rp: 7_500_000,
    bulan2Rp: 2_000_000,
    bulan3Rp: 1_500_000,
  });
  updateBudgetPlanRowFromAdmin(ownerSess, {
    id: 'bud-omzet',
    bulan1Rp: 150_000_000,
    bulan2Rp: 250_000_000,
    bulan3Rp: 350_000_000,
  });

  const finSnap = getFinanceSnapshotForAdmin(ownerSess);
  assert.equal(finSnap.ok, true);
  if (!finSnap.ok) return;
  assert.equal(finSnap.summary.saldoKasRp, 45_000_000);
  assert.equal(finSnap.summary.totalBiayaBulan1Rp, 0);
  assert.equal(finSnap.summary.targetOmzetBulan1Rp, 0);

  // 90-day GTM awal kosong (tanpa seed lokal)
  const gtmList = listGtmPlansForAdmin(ownerSess);
  assert.equal(gtmList.ok, true);
  if (!gtmList.ok) return;
  assert.equal(gtmList.plans.length, 0);
  const gtmUpd = updateGtmPlanFromAdmin(ownerSess, {
    id: 'bulan_1',
    status: 'berjalan',
    progresPersen: 60,
    catatanLapangan: '18 dari 30 kontak jaringan lama telah dihubungi.',
  });
  assert.equal(gtmUpd.ok, false);
});

test('modul internal Milestone Checklist, Rencana Keuangan kustom, Catatan Umum, dan Dokumen Filing bekerja lengkap', async () => {
  resetAll();
  const boot = await bootstrapFirstSuperAdmin({
    nama: 'Harry Manaek Gultom',
    email: 'direktur@pt-gmg.com',
    password: 'SandiDirektur!2027GMG',
  });
  assert.equal(boot.ok, true);
  if (!boot.ok) return;

  const ownerSess: VerifiedAdminSession = {
    sessionId: 'ses_owner_2',
    user: {
      id: boot.user.id,
      email: boot.user.email,
      nama: boot.user.nama,
      role: 'super_admin',
      aktif: true,
      createdAtIso: boot.user.createdAtIso,
    },
  };

  // 1. Milestone Checklist awal kosong (tanpa seed lokal)
  const msInitial = listMilestonesForAdmin(ownerSess);
  assert.equal(msInitial.ok, true);
  if (!msInitial.ok) return;
  assert.equal(msInitial.items.length, 0);

  const msAdd = createMilestoneFromAdmin(ownerSess, {
    fase: 'Target Internal',
    judul: 'Aktivasi Email Korporat 3 Departemen',
    deskripsi: 'Setup direktur@, sales@, finance@pt-gmg.com',
    pic: 'Tim IT',
    targetWaktu: 'Desember 2026',
  });
  assert.equal(msAdd.ok, true);
  if (!msAdd.ok) return;

  const msDone = updateMilestoneFromAdmin(ownerSess, {
    id: msAdd.item.id,
    status: 'tercapai',
    progresPersen: 100,
    buktiPencapaian: 'DNS MX & SPF aktif',
  });
  assert.equal(msDone.ok, true);
  if (msDone.ok) {
    assert.equal(msDone.item.status, 'tercapai');
    assert.equal(msDone.item.progresPersen, 100);
  }

  // Milestone inti tidak boleh dihapus; kustom boleh dihapus
  const blockedDeleteCore = deleteMilestoneFromAdmin(ownerSess, 'ms-akta-oss');
  assert.equal(blockedDeleteCore.ok, false);
  const deletedCustomMs = deleteMilestoneFromAdmin(ownerSess, msAdd.item.id);
  assert.equal(deletedCustomMs.ok, true);

  // 2. Rencana Keuangan pos kustom
  const budAdd = addBudgetPlanRowFromAdmin(ownerSess, {
    pos: 'Cadangan Dana Proyek Awal',
    tipe: 'biaya',
    keterangan: 'Buffer modal kerja proyek PO pertama',
    bulan1Rp: 10_000_000,
    bulan2Rp: 15_000_000,
    bulan3Rp: 5_000_000,
  });
  assert.equal(budAdd.ok, true);
  if (!budAdd.ok) return;

  const snapAfterAdd = getFinanceSnapshotForAdmin(ownerSess);
  assert.equal(snapAfterAdd.ok, true);
  if (snapAfterAdd.ok) {
    assert.equal(snapAfterAdd.summary.totalBiayaBulan1Rp, 10_000_000);
  }
  const budDel = deleteBudgetPlanRowFromAdmin(ownerSess, budAdd.row.id);
  assert.equal(budDel.ok, true);

  // 3. Catatan Umum & pinning
  const cat1 = upsertCatatanUmumFromAdmin(ownerSess, {
    judul: 'Notulen Rapat Mingguan',
    kategori: 'Rapat & Koordinasi',
    isi: 'Fokus reaktivasi PKP dan bank pada minggu pertama.',
    disematkan: false,
    status: 'terbuka',
  });
  const cat2 = upsertCatatanUmumFromAdmin(ownerSess, {
    judul: 'Keputusan Batas Margin Minimal',
    kategori: 'Keputusan Manajemen',
    isi: 'Penawaran minimal margin 15% kecuali tender strategis dengan persetujuan direktur.',
    disematkan: true,
    status: 'terbuka',
  });
  assert.equal(cat1.ok && cat2.ok, true);
  if (!cat1.ok || !cat2.ok) return;

  const listedNotes = listCatatanUmumForAdmin(ownerSess);
  assert.equal(listedNotes.ok, true);
  if (listedNotes.ok) {
    assert.equal(listedNotes.items.length, 2);
    // Yang disematkan berada paling atas
    assert.equal(listedNotes.items[0]?.id, cat2.record.id);
  }
  const delNote = deleteCatatanUmumFromAdmin(ownerSess, cat1.record.id);
  assert.equal(delNote.ok, true);

  // 4. Dokumen Filing & unduhan PDF internal
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
  const docRes = createDokumenFilingFromAdmin(ownerSess, {
    judul: 'Salinan Akta Pendirian PT GMG',
    kategoriRak: 'Legalitas & Akta',
    nomorDokumen: 'AHU-0012345.AH.01.01',
    tanggalDokumen: '2026-12-12',
    divisi: 'korporat',
    ringkasan: 'Arsip digital akta perusahaan untuk proses bank & rekanan.',
    statusFiling: 'aktif',
    file: {
      originalName: 'akta-pt-gmg.pdf',
      mimeType: 'application/pdf',
      bytes: pdfBytes,
    },
  });
  assert.equal(docRes.ok, true);
  if (!docRes.ok) return;
  assert.ok(docRes.record.mediaId);
  assert.match(docRes.record.urlBerkas ?? '', /\/api\/admin\/dokumen\//);

  const binRes = resolveFilingBinaryForAdmin(ownerSess, docRes.record.mediaId ?? '');
  assert.equal(binRes.ok, true);
  if (binRes.ok) {
    assert.equal(binRes.binary.mimeType, 'application/pdf');
    assert.equal(binRes.binary.bytes.byteLength, pdfBytes.byteLength);
  }

  // Pengguna tidak terautentikasi ditolak mengakses binary filing
  const anonBin = resolveFilingBinaryForAdmin(null, docRes.record.mediaId ?? '');
  assert.equal(anonBin.ok, false);
  if (!anonBin.ok) assert.equal(anonBin.status, 401);

  const statusUpd = updateDokumenFilingStatusFromAdmin(ownerSess, {
    id: docRes.record.id,
    statusFiling: 'verifikasi',
  });
  assert.equal(statusUpd.ok, true);

  const listDocs = listDokumenFilingForAdmin(ownerSess, {
    kategoriRak: 'Legalitas & Akta',
  });
  assert.equal(listDocs.ok, true);
  if (listDocs.ok) {
    assert.equal(listDocs.items.length, 1);
  }

  const delDoc = deleteDokumenFilingFromAdmin(ownerSess, docRes.record.id);
  assert.equal(delDoc.ok, true);
});

