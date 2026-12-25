import crypto from 'node:crypto';
import { BLUEPRINT_COMPANY_PROFILE } from '@/data/blueprint-catalog';
import { assertAdminPermission, canPerformAdminAction, type VerifiedAdminSession } from '@/services/admin-auth';
import { recordAuditLog } from '@/services/audit-log';
import { isValidLatitudeLongitude } from '@/services/geomarketing-logic';
import type {
  BlueprintDivisiId,
  BlueprintLegalChecklistItem,
  BudgetPlanRow,
  CatatanUmumKategori,
  CatatanUmumRecord,
  CatatanUmumStatus,
  CrmKategoriRecord,
  CrmRecord,
  DokumenFilingKategori,
  DokumenFilingRecord,
  DokumenFilingStatus,
  GtmMonthPlan,
  JenisDokumenBisnis,
  LeanFinanceEntry,
  MilestoneChecklistItem,
  MilestoneFase,
  MilestoneStatus,
  PricingRequestRecord,
  SkemaKomersialId,
} from '@/types/blueprint';

interface StoredFilingBinary {
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
}

interface BlueprintPortalMemory {
  legalChecklist: BlueprintLegalChecklistItem[];
  milestones: MilestoneChecklistItem[];
  crmRecords: CrmRecord[];
  pricingRequests: PricingRequestRecord[];
  financeEntries: LeanFinanceEntry[];
  budgetRows: BudgetPlanRow[];
  gtmPlans: GtmMonthPlan[];
  catatanUmum: CatatanUmumRecord[];
  dokumenFiling: DokumenFilingRecord[];
  filingBinaries: Map<string, StoredFilingBinary>;
}

const globalPortalStore = globalThis as unknown as {
  __gmgBlueprintPortal?: BlueprintPortalMemory;
};

function createInitialPortalState(): BlueprintPortalMemory {
  return {
    legalChecklist: [],
    milestones: [],
    crmRecords: [],
    pricingRequests: [],
    financeEntries: [],
    budgetRows: [],
    gtmPlans: [],
    catatanUmum: [],
    dokumenFiling: [],
    filingBinaries: new Map(),
  };
}

function getStore(): BlueprintPortalMemory {
  if (!globalPortalStore.__gmgBlueprintPortal) {
    globalPortalStore.__gmgBlueprintPortal = createInitialPortalState();
  }
  return globalPortalStore.__gmgBlueprintPortal;
}

export function resetBlueprintPortalStoreForTest(): void {
  globalPortalStore.__gmgBlueprintPortal = createInitialPortalState();
}

// ==========================================
// 1. LEGALITAS, PAJAK & PERBANKAN CHECKLIST
// ==========================================
export function listLegalChecklistForAdmin(
  session: VerifiedAdminSession | null,
):
  | { ok: true; items: BlueprintLegalChecklistItem[] }
  | { ok: false; status: 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'operations:read');
  if (!gate.ok) return gate;
  return {
    ok: true,
    items: getStore().legalChecklist.map((item) => ({ ...item })),
  };
}

export function updateLegalChecklistItemFromAdmin(
  session: VerifiedAdminSession | null,
  params: {
    id: string;
    kondisiSaatIni: string;
    status: 'belum' | 'proses' | 'selesai';
    catatan: string;
  },
):
  | { ok: true; item: BlueprintLegalChecklistItem }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'operations:write');
  if (!gate.ok) return gate;

  const target = getStore().legalChecklist.find((x) => x.id === params.id);
  if (!target) {
    return { ok: false, status: 404, message: 'Komponen legalitas tidak ditemukan.' };
  }

  const cleanKondisi = params.kondisiSaatIni.trim();
  if (cleanKondisi.length < 2) {
    return {
      ok: false,
      status: 400,
      message: 'Keterangan kondisi saat ini minimal 2 karakter.',
    };
  }

  if (!['belum', 'proses', 'selesai'].includes(params.status)) {
    return { ok: false, status: 400, message: 'Status checklist tidak valid.' };
  }

  target.kondisiSaatIni = cleanKondisi;
  target.status = params.status;
  target.catatan = params.catatan.trim();
  target.updatedAtIso = new Date().toISOString();
  target.updatedByEmail = gate.session.user.email;

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'UPDATE_LEGAL_CHECKLIST',
    resourceType: 'legalitas_gmg',
    resourceId: target.id,
    detail: { status: target.status, komponen: target.komponen },
  });

  return { ok: true, item: { ...target } };
}

// ==========================================
// 2. CRM & GEOMARKETING (ROLE-SCOPED VISIBILITY)
// ==========================================
export interface GeoMarketingBucket {
  kotaProvinsi: string;
  totalEntitas: number;
  calonPelanggan: number;
  pelanggan: number;
  mitraStrategis: number;
  estimasiNilaiJutaRp: number;
}

export function listCrmForAdmin(
  session: VerifiedAdminSession | null,
  filter?: { kategori?: string; q?: string },
):
  | {
      ok: true;
      scope: 'all' | 'own';
      items: CrmRecord[];
      geoBuckets: GeoMarketingBucket[];
    }
  | { ok: false; status: 401 | 403; message: string } {
  const canReadAll = canPerformAdminAction(session?.user, 'crm:read_all');
  const gate = assertAdminPermission(
    session,
    canReadAll ? 'crm:read_all' : 'crm:read_own',
  );
  if (!gate.ok) return gate;

  const scope: 'all' | 'own' = canReadAll ? 'all' : 'own';
  const all = getStore().crmRecords;
  const scoped =
    scope === 'all'
      ? all
      : all.filter((rec) => rec.createdByUserId === gate.session.user.id);

  // Hitung agregasi GeoMarketing berdasarkan visibilitas peran
  const geoMap = new Map<string, GeoMarketingBucket>();
  for (const item of scoped) {
    const key = item.kotaProvinsi.trim() || 'Belum Ditentukan';
    const current = geoMap.get(key) ?? {
      kotaProvinsi: key,
      totalEntitas: 0,
      calonPelanggan: 0,
      pelanggan: 0,
      mitraStrategis: 0,
      estimasiNilaiJutaRp: 0,
    };
    current.totalEntitas += 1;
    if (
      item.kategori === 'calon_pelanggan' ||
      item.kategori === 'lead' ||
      item.kategori === 'prospek' ||
      item.kategori === 'qualified'
    ) {
      current.calonPelanggan += 1;
    } else if (item.kategori === 'pelanggan' || item.kategori === 'klien') {
      current.pelanggan += 1;
    } else if (item.kategori === 'mitra_strategis') {
      current.mitraStrategis += 1;
    }
    current.estimasiNilaiJutaRp += item.estimasiNilaiJutaRp;
    geoMap.set(key, current);
  }

  let filtered = [...scoped];
  if (
    filter?.kategori &&
    [
      'lead',
      'prospek',
      'qualified',
      'klien',
      'dormant',
      'calon_pelanggan',
      'pelanggan',
      'mitra_strategis',
    ].includes(filter.kategori)
  ) {
    filtered = filtered.filter((x) => x.kategori === filter.kategori);
  }
  if (filter?.q?.trim()) {
    const q = filter.q.trim().toLowerCase();
    filtered = filtered.filter(
      (x) =>
        x.namaEntitas.toLowerCase().includes(q) ||
        x.industri.toLowerCase().includes(q) ||
        x.kotaProvinsi.toLowerCase().includes(q),
    );
  }

  return {
    ok: true,
    scope,
    items: filtered.map((x) => ({ ...x })),
    geoBuckets: Array.from(geoMap.values()).sort(
      (a, b) => b.totalEntitas - a.totalEntitas,
    ),
  };
}

export function upsertCrmRecordFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    id?: string;
    kategori: CrmKategoriRecord;
    namaEntitas: string;
    industri: string;
    kotaProvinsi: string;
    kontakPic: string;
    divisiMinat: BlueprintDivisiId;
    skemaMinat: SkemaKomersialId;
    statusPipeline: CrmRecord['statusPipeline'];
    estimasiNilaiJutaRp: number;
    historyKerjasama?: string;
    isPerusahaanBesar?: boolean;
    apnNote?: string;
    dukunganMitra?: string;
    latitude?: number;
    longitude?: number;
  },
):
  | { ok: true; record: CrmRecord }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'crm:write');
  if (!gate.ok) return gate;

  const cleanNama = input.namaEntitas.trim();
  const cleanIndustri = input.industri.trim();
  const cleanKota = input.kotaProvinsi.trim();
  if (cleanNama.length < 2 || cleanIndustri.length < 2 || cleanKota.length < 2) {
    return {
      ok: false,
      status: 400,
      message: 'Nama entitas, industri, dan kota/wilayah wajib diisi.',
    };
  }

  const safeNilai = Number.isFinite(input.estimasiNilaiJutaRp)
    ? Math.max(0, Math.round(input.estimasiNilaiJutaRp))
    : 0;

  const nowIso = new Date().toISOString();
  const store = getStore().crmRecords;

  const hasValidCoords = isValidLatitudeLongitude(input.latitude, input.longitude);

  if (input.id) {
    const existing = store.find((item) => item.id === input.id);
    if (!existing) {
      return { ok: false, status: 404, message: 'Data CRM tidak ditemukan.' };
    }
    const canReadAll = canPerformAdminAction(gate.session.user, 'crm:read_all');
    if (!canReadAll && existing.createdByUserId !== gate.session.user.id) {
      return {
        ok: false,
        status: 403,
        message:
          'Akses ditolak: Anda hanya dapat mengubah data CRM yang Anda tambahkan sendiri.',
      };
    }

    existing.kategori = input.kategori;
    existing.namaEntitas = cleanNama;
    existing.industri = cleanIndustri;
    existing.kotaProvinsi = cleanKota;
    existing.kontakPic = input.kontakPic.trim();
    existing.divisiMinat = input.divisiMinat;
    existing.skemaMinat = input.skemaMinat;
    existing.statusPipeline = input.statusPipeline;
    existing.estimasiNilaiJutaRp = safeNilai;
    existing.historyKerjasama = (input.historyKerjasama ?? '').trim();
    existing.isPerusahaanBesar = Boolean(input.isPerusahaanBesar);
    existing.apnNote = (input.apnNote ?? '').trim();
    existing.dukunganMitra = (input.dukunganMitra ?? '').trim();
    if (hasValidCoords) {
      existing.latitude = Number(input.latitude!.toFixed(6));
      existing.longitude = Number(input.longitude!.toFixed(6));
    }
    existing.updatedAtIso = nowIso;

    recordAuditLog({
      actorUserId: gate.session.user.id,
      actorEmail: gate.session.user.email,
      actorRole: gate.session.user.role,
      action: 'UPDATE_CRM_RECORD',
      resourceType: 'crm_gmg',
      resourceId: existing.id,
      detail: { kategori: existing.kategori, kota: existing.kotaProvinsi },
    });

    return { ok: true, record: { ...existing } };
  }

  const created: CrmRecord = {
    id: `crm_${crypto.randomUUID()}`,
    kategori: input.kategori,
    namaEntitas: cleanNama,
    industri: cleanIndustri,
    kotaProvinsi: cleanKota,
    kontakPic: input.kontakPic.trim(),
    divisiMinat: input.divisiMinat,
    skemaMinat: input.skemaMinat,
    statusPipeline: input.statusPipeline,
    estimasiNilaiJutaRp: safeNilai,
    historyKerjasama: (input.historyKerjasama ?? '').trim(),
    isPerusahaanBesar: Boolean(input.isPerusahaanBesar),
    apnNote: (input.apnNote ?? '').trim(),
    dukunganMitra: (input.dukunganMitra ?? '').trim(),
    ...(hasValidCoords
      ? {
          latitude: Number(input.latitude!.toFixed(6)),
          longitude: Number(input.longitude!.toFixed(6)),
        }
      : {}),
    createdByUserId: gate.session.user.id,
    createdByNama: gate.session.user.nama,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  store.unshift(created);

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'CREATE_CRM_RECORD',
    resourceType: 'crm_gmg',
    resourceId: created.id,
    detail: { kategori: created.kategori, kota: created.kotaProvinsi },
  });

  return { ok: true, record: { ...created } };
}

// ==========================================
// 3. PENGAJUAN HARGA (PRICING) & APPROVAL + DOKUMEN BISNIS
// ==========================================
export function listPricingRequestsForAdmin(
  session: VerifiedAdminSession | null,
):
  | { ok: true; items: PricingRequestRecord[]; canApprove: boolean }
  | { ok: false; status: 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'pricing:submit');
  if (!gate.ok) return gate;

  const canApprove = canPerformAdminAction(gate.session.user, 'pricing:approve');
  const all = getStore().pricingRequests;
  const visible = canApprove
    ? all
    : all.filter((item) => item.submittedByUserId === gate.session.user.id);

  return {
    ok: true,
    items: visible.map((x) => ({ ...x })),
    canApprove,
  };
}

export function createPricingRequestFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    judulProyek: string;
    namaKlien: string;
    divisi: BlueprintDivisiId;
    skema: SkemaKomersialId;
    rincianItem: string;
    estimasiHppRp: number;
    hargaPenawaranRp: number;
    catatanSales?: string;
  },
):
  | { ok: true; requestRecord: PricingRequestRecord }
  | { ok: false; status: 400 | 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'pricing:submit');
  if (!gate.ok) return gate;

  const judul = input.judulProyek.trim();
  const klien = input.namaKlien.trim();
  const rincian = input.rincianItem.trim();
  if (judul.length < 3 || klien.length < 2 || rincian.length < 5) {
    return {
      ok: false,
      status: 400,
      message: 'Judul proyek, nama klien, dan rincian item wajib diisi lengkap.',
    };
  }

  const hpp = Math.max(0, Math.round(input.estimasiHppRp || 0));
  const harga = Math.max(0, Math.round(input.hargaPenawaranRp || 0));
  if (harga <= 0) {
    return {
      ok: false,
      status: 400,
      message: 'Harga penawaran harus lebih besar dari Rp 0.',
    };
  }

  const marginPersen =
    harga > 0 ? Number((((harga - hpp) / harga) * 100).toFixed(1)) : 0;

  const seq = getStore().pricingRequests.length + 1;
  const nowIso = new Date().toISOString();
  const created: PricingRequestRecord = {
    id: `prc_${crypto.randomUUID()}`,
    nomorReferensi: `GMG-QT-${nowIso.slice(0, 7).replace('-', '')}-${String(seq).padStart(3, '0')}`,
    judulProyek: judul,
    namaKlien: klien,
    divisi: input.divisi,
    skema: input.skema,
    rincianItem: rincian,
    estimasiHppRp: hpp,
    hargaPenawaranRp: harga,
    marginPersen,
    status: 'pending_approval',
    catatanSales: (input.catatanSales ?? '').trim(),
    catatanApproval: '',
    submittedByUserId: gate.session.user.id,
    submittedByNama: gate.session.user.nama,
    approvedByNama: null,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  getStore().pricingRequests.unshift(created);

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'AJUKAN_PRICING_PENAWARAN',
    resourceType: 'pricing_gmg',
    resourceId: created.id,
    detail: { nomorReferensi: created.nomorReferensi, divisi: created.divisi },
  });

  return { ok: true, requestRecord: { ...created } };
}

export function reviewPricingRequestFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    id: string;
    keputusan: 'approved' | 'rejected';
    catatanApproval?: string;
  },
):
  | { ok: true; requestRecord: PricingRequestRecord }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'pricing:approve');
  if (!gate.ok) return gate;

  const target = getStore().pricingRequests.find((item) => item.id === input.id);
  if (!target) {
    return {
      ok: false,
      status: 404,
      message: 'Pengajuan harga tidak ditemukan.',
    };
  }

  if (input.keputusan !== 'approved' && input.keputusan !== 'rejected') {
    return { ok: false, status: 400, message: 'Keputusan approval tidak valid.' };
  }

  target.status = input.keputusan;
  target.catatanApproval = (input.catatanApproval ?? '').trim();
  target.approvedByNama = gate.session.user.nama;
  target.updatedAtIso = new Date().toISOString();

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action:
      input.keputusan === 'approved'
        ? 'SETUJUI_PRICING_PENAWARAN'
        : 'TOLAK_PRICING_PENAWARAN',
    resourceType: 'pricing_gmg',
    resourceId: target.id,
    detail: { nomorReferensi: target.nomorReferensi },
  });

  return { ok: true, requestRecord: { ...target } };
}

export interface GeneratedBusinessDocumentPreview {
  jenis: JenisDokumenBisnis;
  judulDokumen: string;
  nomorDokumen: string;
  tanggalIso: string;
  kopEntitas: string;
  kopSubDivisi: string;
  klienTujuan: string;
  judulProyek: string;
  rincianItem: string;
  subtotalRp: number;
  ppn11Rp: number;
  totalRp: number;
  catatanLegal: string;
}

export function buildBusinessDocumentPreview(params: {
  jenis: JenisDokumenBisnis;
  divisi: BlueprintDivisiId;
  klienTujuan: string;
  judulProyek: string;
  rincianItem: string;
  subtotalRp: number;
  nomorReferensi?: string;
}): GeneratedBusinessDocumentPreview {
  const labelMap: Record<JenisDokumenBisnis, { title: string; prefix: string }> = {
    quotation: { title: 'SURAT PENAWARAN HARGA (QUOTATION)', prefix: 'QT' },
    purchase_order: { title: 'PURCHASE ORDER (PO)', prefix: 'PO' },
    invoice: { title: 'TAGIHAN RESMI (INVOICE · PKP)', prefix: 'INV' },
    delivery_order: { title: 'SURAT JALAN (DELIVERY ORDER)', prefix: 'DO' },
  };

  const info = labelMap[params.jenis];
  const divLabel =
    params.divisi === 'gmg_technology'
      ? 'Unit Divisi: GMG Technology (IT System Integrator & Software)'
      : 'Unit Divisi: RuangKarya by GMG (Workspace, Interior, Signage & Print)';
  const safeSubtotal = Math.max(0, Math.round(params.subtotalRp || 0));
  const ppn = params.jenis === 'delivery_order' ? 0 : Math.round(safeSubtotal * 0.11);
  const total = safeSubtotal + ppn;

  const today = new Date().toISOString().slice(0, 10);
  const nomor =
    params.nomorReferensi?.trim() ||
    `GMG/${info.prefix}/${today.replaceAll('-', '')}/DRAFT`;

  return {
    jenis: params.jenis,
    judulDokumen: info.title,
    nomorDokumen: nomor,
    tanggalIso: today,
    kopEntitas: `${BLUEPRINT_COMPANY_PROFILE.namaResmi} (${BLUEPRINT_COMPANY_PROFILE.namaSingkat})`,
    kopSubDivisi: divLabel,
    klienTujuan: params.klienTujuan.trim() || '[Nama Perusahaan / Instansi Klien]',
    judulProyek: params.judulProyek.trim() || '[Judul Proyek / Paket Pengadaan]',
    rincianItem:
      params.rincianItem.trim() ||
      '[Rincian perangkat keras / lisensi / pekerjaan interior & signage]',
    subtotalRp: safeSubtotal,
    ppn11Rp: ppn,
    totalRp: total,
    catatanLegal:
      'Dokumen diterbitkan menggunakan badan hukum, rekening korporat, NIB OSS RBA, dan status PKP resmi PT Galaksi Mitra Gemilang. Detail NPWP & nomor rekening PT diisi sesuai verifikasi legal final.',
  };
}

// ==========================================
// 4. LEAN ACCOUNTING & 3-MONTH BUDGET PLANNER
// ==========================================
export function getFinanceSnapshotForAdmin(
  session: VerifiedAdminSession | null,
):
  | {
      ok: true;
      entries: LeanFinanceEntry[];
      budgetRows: BudgetPlanRow[];
      summary: {
        totalRencanaRp: number;
        totalPemasukanRp: number;
        totalPengeluaranRp: number;
        saldoKasRp: number;
        totalBiayaBulan1Rp: number;
        totalBiayaBulan2Rp: number;
        totalBiayaBulan3Rp: number;
        targetOmzetBulan1Rp: number;
        targetOmzetBulan2Rp: number;
        targetOmzetBulan3Rp: number;
      };
    }
  | { ok: false; status: 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'finance:read');
  if (!gate.ok) return gate;

  const store = getStore();
  let totalRencanaRp = 0;
  let totalPemasukanRp = 0;
  let totalPengeluaranRp = 0;
  for (const entry of store.financeEntries) {
    if (entry.jenis === 'rencana') {
      totalRencanaRp += entry.nominalRp;
    } else if (entry.jenis === 'pemasukan') {
      totalPemasukanRp += entry.nominalRp;
    } else {
      totalPengeluaranRp += entry.nominalRp;
    }
  }

  let totalBiayaBulan1Rp = 0;
  let totalBiayaBulan2Rp = 0;
  let totalBiayaBulan3Rp = 0;
  let targetOmzetBulan1Rp = 0;
  let targetOmzetBulan2Rp = 0;
  let targetOmzetBulan3Rp = 0;

  for (const row of store.budgetRows) {
    if (row.tipe === 'biaya') {
      totalBiayaBulan1Rp += row.bulan1Rp;
      totalBiayaBulan2Rp += row.bulan2Rp;
      totalBiayaBulan3Rp += row.bulan3Rp;
    } else {
      targetOmzetBulan1Rp += row.bulan1Rp;
      targetOmzetBulan2Rp += row.bulan2Rp;
      targetOmzetBulan3Rp += row.bulan3Rp;
    }
  }

  return {
    ok: true,
    entries: store.financeEntries.map((x) => ({ ...x })),
    budgetRows: store.budgetRows.map((x) => ({ ...x })),
    summary: {
      totalRencanaRp,
      totalPemasukanRp,
      totalPengeluaranRp,
      saldoKasRp: totalPemasukanRp - totalPengeluaranRp,
      totalBiayaBulan1Rp,
      totalBiayaBulan2Rp,
      totalBiayaBulan3Rp,
      targetOmzetBulan1Rp,
      targetOmzetBulan2Rp,
      targetOmzetBulan3Rp,
    },
  };
}

export function addLeanFinanceEntryFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    tanggal: string;
    jenis: 'rencana' | 'pemasukan' | 'pengeluaran';
    kategoriPos: LeanFinanceEntry['kategoriPos'];
    divisi: BlueprintDivisiId | 'korporat';
    deskripsi: string;
    nominalRp: number;
    referensiDokumen?: string;
  },
):
  | { ok: true; entry: LeanFinanceEntry }
  | { ok: false; status: 400 | 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'finance:write');
  if (!gate.ok) return gate;

  const nominal = Math.round(input.nominalRp || 0);
  if (!Number.isFinite(nominal) || nominal <= 0) {
    return {
      ok: false,
      status: 400,
      message: 'Nominal transaksi harus lebih dari Rp 0.',
    };
  }
  const deskripsi = input.deskripsi.trim();
  if (deskripsi.length < 3) {
    return {
      ok: false,
      status: 400,
      message: 'Deskripsi transaksi wajib diisi minimal 3 karakter.',
    };
  }

  const created: LeanFinanceEntry = {
    id: `fin_${crypto.randomUUID()}`,
    tanggal: input.tanggal.trim() || new Date().toISOString().slice(0, 10),
    jenis: input.jenis,
    kategoriPos: input.kategoriPos,
    divisi: input.divisi,
    deskripsi,
    nominalRp: nominal,
    referensiDokumen: (input.referensiDokumen ?? '').trim(),
    recordedByNama: gate.session.user.nama,
    createdAtIso: new Date().toISOString(),
  };

  getStore().financeEntries.unshift(created);

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'CATAT_TRANSAKSI_KEUANGAN',
    resourceType: 'keuangan_gmg',
    resourceId: created.id,
    detail: { jenis: created.jenis, kategoriPos: created.kategoriPos },
  });

  return { ok: true, entry: { ...created } };
}

export function updateBudgetPlanRowFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    id: string;
    bulan1Rp: number;
    bulan2Rp: number;
    bulan3Rp: number;
  },
):
  | { ok: true; row: BudgetPlanRow }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'finance:write');
  if (!gate.ok) return gate;

  const row = getStore().budgetRows.find((r) => r.id === input.id);
  if (!row) {
    return { ok: false, status: 404, message: 'Pos anggaran tidak ditemukan.' };
  }

  row.bulan1Rp = Math.max(0, Math.round(input.bulan1Rp || 0));
  row.bulan2Rp = Math.max(0, Math.round(input.bulan2Rp || 0));
  row.bulan3Rp = Math.max(0, Math.round(input.bulan3Rp || 0));

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'UPDATE_ANGGARAN_3_BULAN',
    resourceType: 'anggaran_gmg',
    resourceId: row.id,
    detail: { pos: row.pos },
  });

  return { ok: true, row: { ...row } };
}

// ==========================================
// 5. RENCANA EKSEKUSI 90 HARI (GO-TO-MARKET)
// ==========================================
export function listGtmPlansForAdmin(
  session: VerifiedAdminSession | null,
):
  | { ok: true; plans: GtmMonthPlan[] }
  | { ok: false; status: 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'operations:read');
  if (!gate.ok) return gate;
  return {
    ok: true,
    plans: getStore().gtmPlans.map((p) => ({ ...p })),
  };
}

export function updateGtmPlanFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    id: GtmMonthPlan['id'];
    status: GtmMonthPlan['status'];
    progresPersen: number;
    catatanLapangan: string;
  },
):
  | { ok: true; plan: GtmMonthPlan }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'operations:write');
  if (!gate.ok) return gate;

  const target = getStore().gtmPlans.find((p) => p.id === input.id);
  if (!target) {
    return { ok: false, status: 404, message: 'Fase GTM tidak ditemukan.' };
  }

  target.status = input.status;
  target.progresPersen = Math.min(100, Math.max(0, Math.round(input.progresPersen || 0)));
  target.catatanLapangan = input.catatanLapangan.trim();

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'UPDATE_GTM_90_HARI',
    resourceType: 'operasional_gmg',
    resourceId: target.id,
    detail: { status: target.status, progresPersen: target.progresPersen },
  });

  return { ok: true, plan: { ...target } };
}

// ==========================================
// 6. TARGET PENCAPAIAN & MILESTONE CHECKLIST
// ==========================================
export function listMilestonesForAdmin(
  session: VerifiedAdminSession | null,
):
  | {
      ok: true;
      items: MilestoneChecklistItem[];
      summary: {
        total: number;
        tercapai: number;
        proses: number;
        belum: number;
        rataRataPersen: number;
      };
    }
  | { ok: false; status: 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'operations:read');
  if (!gate.ok) return gate;

  const items = getStore().milestones.map((m) => {
    const progresPersen = Math.min(100, Math.max(0, Math.round(m.progresPersen || 0)));
    const status: MilestoneStatus =
      progresPersen === 100 ? 'tercapai' : progresPersen > 0 ? 'proses' : 'belum';
    return { ...m, progresPersen, status };
  });
  const total = items.length;
  const tercapai = items.filter((m) => m.status === 'tercapai').length;
  const proses = items.filter((m) => m.status === 'proses').length;
  const belum = items.filter((m) => m.status === 'belum').length;
  const rataRataPersen =
    total > 0
      ? Math.round(items.reduce((sum, m) => sum + m.progresPersen, 0) / total)
      : 0;

  return {
    ok: true,
    items,
    summary: { total, tercapai, proses, belum, rataRataPersen },
  };
}

export function createMilestoneFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    fase: MilestoneFase;
    judul: string;
    deskripsi: string;
    pic: string;
    targetWaktu: string;
    progresPersen?: number;
  },
):
  | { ok: true; item: MilestoneChecklistItem }
  | { ok: false; status: 400 | 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'operations:write');
  if (!gate.ok) return gate;

  const judul = input.judul.trim();
  const deskripsi = input.deskripsi.trim();
  const pic = input.pic.trim();
  const targetWaktu = input.targetWaktu.trim();

  if (judul.length < 3 || pic.length < 2 || targetWaktu.length < 2) {
    return {
      ok: false,
      status: 400,
      message: 'Judul milestone, PIC, dan target waktu wajib diisi.',
    };
  }

  const progresPersen =
    typeof input.progresPersen === 'number' && Number.isFinite(input.progresPersen)
      ? Math.min(100, Math.max(0, Math.round(input.progresPersen)))
      : 0;
  const status: MilestoneStatus =
    progresPersen === 100 ? 'tercapai' : progresPersen > 0 ? 'proses' : 'belum';

  const created: MilestoneChecklistItem = {
    id: `ms_${crypto.randomUUID()}`,
    fase: input.fase,
    judul,
    deskripsi: deskripsi || judul,
    pic,
    targetWaktu,
    status,
    progresPersen,
    buktiPencapaian: '',
    custom: true,
    updatedAtIso: new Date().toISOString(),
    updatedByNama: gate.session.user.nama,
  };

  getStore().milestones.push(created);

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'TAMBAH_MILESTONE',
    resourceType: 'milestone_gmg',
    resourceId: created.id,
    detail: { fase: created.fase, judul: created.judul },
  });

  return { ok: true, item: { ...created } };
}

export function updateMilestoneFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    id: string;
    status?: MilestoneStatus;
    progresPersen?: number;
    buktiPencapaian?: string;
  },
):
  | { ok: true; item: MilestoneChecklistItem }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'operations:write');
  if (!gate.ok) return gate;

  const target = getStore().milestones.find((m) => m.id === input.id);
  if (!target) {
    return { ok: false, status: 404, message: 'Item milestone tidak ditemukan.' };
  }

  let nextProgres =
    typeof input.progresPersen === 'number' && Number.isFinite(input.progresPersen)
      ? Math.min(100, Math.max(0, Math.round(input.progresPersen)))
      : target.progresPersen;

  if (typeof input.progresPersen !== 'number' && input.status) {
    if (!['belum', 'proses', 'tercapai'].includes(input.status)) {
      return { ok: false, status: 400, message: 'Status milestone tidak valid.' };
    }
    if (input.status === 'tercapai') nextProgres = 100;
    if (input.status === 'belum') nextProgres = 0;
    if (input.status === 'proses' && (nextProgres === 0 || nextProgres === 100)) {
      nextProgres = 50;
    }
  }

  const nextStatus: MilestoneStatus =
    nextProgres === 100 ? 'tercapai' : nextProgres > 0 ? 'proses' : 'belum';

  target.status = nextStatus;
  target.progresPersen = nextProgres;
  if (typeof input.buktiPencapaian === 'string') {
    target.buktiPencapaian = input.buktiPencapaian.trim();
  }
  target.updatedAtIso = new Date().toISOString();
  target.updatedByNama = gate.session.user.nama;

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'UPDATE_MILESTONE',
    resourceType: 'milestone_gmg',
    resourceId: target.id,
    detail: { status: target.status, progresPersen: target.progresPersen },
  });

  return { ok: true, item: { ...target } };
}

export function deleteMilestoneFromAdmin(
  session: VerifiedAdminSession | null,
  id: string,
):
  | { ok: true }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'operations:write');
  if (!gate.ok) return gate;

  const store = getStore().milestones;
  const idx = store.findIndex((m) => m.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, message: 'Item milestone tidak ditemukan.' };
  }
  if (!store[idx]?.custom) {
    return {
      ok: false,
      status: 400,
      message: 'Milestone inti perusahaan tidak dapat dihapus, cukup ubah statusnya.',
    };
  }

  const [removed] = store.splice(idx, 1);
  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'HAPUS_MILESTONE',
    resourceType: 'milestone_gmg',
    resourceId: id,
    detail: { judul: removed?.judul },
  });

  return { ok: true };
}

// ==========================================
// 7. RENCANA KEUANGAN (TAMBAH & HAPUS POS KUSTOM)
// ==========================================
export function addBudgetPlanRowFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    pos: string;
    tipe: 'biaya' | 'target_omzet';
    keterangan: string;
    bulan1Rp: number;
    bulan2Rp: number;
    bulan3Rp: number;
  },
):
  | { ok: true; row: BudgetPlanRow }
  | { ok: false; status: 400 | 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'finance:write');
  if (!gate.ok) return gate;

  const pos = input.pos.trim();
  if (pos.length < 3) {
    return {
      ok: false,
      status: 400,
      message: 'Nama pos rencana keuangan minimal 3 karakter.',
    };
  }

  const created: BudgetPlanRow = {
    id: `bud_${crypto.randomUUID()}`,
    pos,
    tipe: input.tipe === 'target_omzet' ? 'target_omzet' : 'biaya',
    keterangan: input.keterangan.trim() || 'Pos rencana keuangan internal.',
    bulan1Rp: Math.max(0, Math.round(input.bulan1Rp || 0)),
    bulan2Rp: Math.max(0, Math.round(input.bulan2Rp || 0)),
    bulan3Rp: Math.max(0, Math.round(input.bulan3Rp || 0)),
    custom: true,
  };

  getStore().budgetRows.push(created);

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'TAMBAH_RENCANA_KEUANGAN',
    resourceType: 'anggaran_gmg',
    resourceId: created.id,
    detail: { pos: created.pos, tipe: created.tipe },
  });

  return { ok: true, row: { ...created } };
}

export function deleteBudgetPlanRowFromAdmin(
  session: VerifiedAdminSession | null,
  id: string,
):
  | { ok: true }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'finance:write');
  if (!gate.ok) return gate;

  const rows = getStore().budgetRows;
  const idx = rows.findIndex((r) => r.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, message: 'Pos rencana keuangan tidak ditemukan.' };
  }
  if (!rows[idx]?.custom) {
    return {
      ok: false,
      status: 400,
      message: 'Pos anggaran inti tidak dapat dihapus, cukup sesuaikan nominalnya.',
    };
  }

  rows.splice(idx, 1);
  return { ok: true };
}

// ==========================================
// 8. CATATAN UMUM TIM INTERNAL
// ==========================================
export function listCatatanUmumForAdmin(
  session: VerifiedAdminSession | null,
  filter?: { kategori?: string; q?: string },
):
  | { ok: true; items: CatatanUmumRecord[] }
  | { ok: false; status: 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'notes:read');
  if (!gate.ok) return gate;

  let items = [...getStore().catatanUmum];
  if (filter?.kategori && filter.kategori !== 'semua') {
    items = items.filter((n) => n.kategori === filter.kategori);
  }
  if (filter?.q?.trim()) {
    const q = filter.q.trim().toLowerCase();
    items = items.filter(
      (n) =>
        n.judul.toLowerCase().includes(q) ||
        n.isi.toLowerCase().includes(q) ||
        n.ditulisOlehNama.toLowerCase().includes(q),
    );
  }

  // Urutkan: Disematkan lebih dulu, lalu terbaru
  items.sort((a, b) => {
    if (a.disematkan !== b.disematkan) return a.disematkan ? -1 : 1;
    return b.updatedAtIso.localeCompare(a.updatedAtIso);
  });

  return { ok: true, items: items.map((n) => ({ ...n })) };
}

export function upsertCatatanUmumFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    id?: string;
    judul: string;
    kategori: CatatanUmumKategori;
    isi: string;
    disematkan?: boolean;
    status: CatatanUmumStatus;
  },
):
  | { ok: true; record: CatatanUmumRecord }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'notes:write');
  if (!gate.ok) return gate;

  const judul = input.judul.trim();
  const isi = input.isi.trim();
  if (judul.length < 3 || isi.length < 5) {
    return {
      ok: false,
      status: 400,
      message: 'Judul minimal 3 karakter dan isi catatan minimal 5 karakter.',
    };
  }

  const store = getStore().catatanUmum;
  const nowIso = new Date().toISOString();

  if (input.id) {
    const existing = store.find((n) => n.id === input.id);
    if (!existing) {
      return { ok: false, status: 404, message: 'Catatan tidak ditemukan.' };
    }
    existing.judul = judul;
    existing.kategori = input.kategori;
    existing.isi = isi;
    existing.disematkan = Boolean(input.disematkan);
    existing.status = input.status;
    existing.updatedAtIso = nowIso;

    recordAuditLog({
      actorUserId: gate.session.user.id,
      actorEmail: gate.session.user.email,
      actorRole: gate.session.user.role,
      action: 'UPDATE_CATATAN_UMUM',
      resourceType: 'catatan_gmg',
      resourceId: existing.id,
      detail: { judul: existing.judul, status: existing.status },
    });

    return { ok: true, record: { ...existing } };
  }

  const created: CatatanUmumRecord = {
    id: `cat_${crypto.randomUUID()}`,
    judul,
    kategori: input.kategori,
    isi,
    disematkan: Boolean(input.disematkan),
    status: input.status,
    ditulisOlehUserId: gate.session.user.id,
    ditulisOlehNama: gate.session.user.nama,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  store.unshift(created);

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'CREATE_CATATAN_UMUM',
    resourceType: 'catatan_gmg',
    resourceId: created.id,
    detail: { judul: created.judul, kategori: created.kategori },
  });

  return { ok: true, record: { ...created } };
}

export function deleteCatatanUmumFromAdmin(
  session: VerifiedAdminSession | null,
  id: string,
):
  | { ok: true }
  | { ok: false; status: 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'notes:write');
  if (!gate.ok) return gate;

  const store = getStore().catatanUmum;
  const idx = store.findIndex((n) => n.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, message: 'Catatan tidak ditemukan.' };
  }

  const [removed] = store.splice(idx, 1);
  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'HAPUS_CATATAN_UMUM',
    resourceType: 'catatan_gmg',
    resourceId: id,
    detail: { judul: removed?.judul },
  });

  return { ok: true };
}

// ==========================================
// 9. BERKAS / DOKUMEN FILING
// ==========================================
const ALLOWED_FILING_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const MAX_FILING_BYTES = 10 * 1024 * 1024;

export function listDokumenFilingForAdmin(
  session: VerifiedAdminSession | null,
  filter?: { kategoriRak?: string; q?: string },
):
  | { ok: true; items: DokumenFilingRecord[] }
  | { ok: false; status: 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'filing:read');
  if (!gate.ok) return gate;

  let items = [...getStore().dokumenFiling];
  if (filter?.kategoriRak && filter.kategoriRak !== 'semua') {
    items = items.filter((d) => d.kategoriRak === filter.kategoriRak);
  }
  if (filter?.q?.trim()) {
    const q = filter.q.trim().toLowerCase();
    items = items.filter(
      (d) =>
        d.judul.toLowerCase().includes(q) ||
        d.nomorDokumen.toLowerCase().includes(q) ||
        d.ringkasan.toLowerCase().includes(q) ||
        (d.namaFile ?? '').toLowerCase().includes(q),
    );
  }

  return { ok: true, items: items.map((d) => ({ ...d })) };
}

export function createDokumenFilingFromAdmin(
  session: VerifiedAdminSession | null,
  input: {
    judul: string;
    kategoriRak: DokumenFilingKategori;
    nomorDokumen: string;
    tanggalDokumen: string;
    divisi: BlueprintDivisiId | 'korporat';
    ringkasan: string;
    statusFiling: DokumenFilingStatus;
    file?: {
      originalName: string;
      mimeType: string;
      bytes: Uint8Array;
    };
  },
):
  | { ok: true; record: DokumenFilingRecord }
  | { ok: false; status: 400 | 401 | 403; message: string } {
  const gate = assertAdminPermission(session, 'filing:write');
  if (!gate.ok) return gate;

  const judul = input.judul.trim();
  if (judul.length < 3) {
    return {
      ok: false,
      status: 400,
      message: 'Judul berkas/dokumen minimal 3 karakter.',
    };
  }

  let namaFile: string | null = null;
  let ukuranByte: number | null = null;
  let mimeType: string | null = null;
  let mediaId: string | null = null;
  let urlBerkas: string | null = null;

  if (input.file && input.file.bytes.byteLength > 0) {
    if (input.file.bytes.byteLength > MAX_FILING_BYTES) {
      return {
        ok: false,
        status: 400,
        message: 'Ukuran berkas maksimal 10 MB.',
      };
    }
    const cleanMime = (input.file.mimeType || 'application/octet-stream').toLowerCase();
    if (!ALLOWED_FILING_MIMES.has(cleanMime)) {
      return {
        ok: false,
        status: 400,
        message:
          'Format berkas tidak didukung. Gunakan PDF, PNG/JPG/WebP, DOCX, XLSX, CSV, atau TXT.',
      };
    }
    const safeName =
      input.file.originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) ||
      'dokumen-gmg';
    const fileId = `fil_${crypto.randomUUID()}`;
    getStore().filingBinaries.set(fileId, {
      bytes: input.file.bytes,
      mimeType: cleanMime,
      fileName: safeName,
    });
    namaFile = safeName;
    ukuranByte = input.file.bytes.byteLength;
    mimeType = cleanMime;
    mediaId = fileId;
    urlBerkas = `/api/admin/dokumen/${fileId}`;
  }

  const nowIso = new Date().toISOString();
  const created: DokumenFilingRecord = {
    id: `doc_${crypto.randomUUID()}`,
    judul,
    kategoriRak: input.kategoriRak,
    nomorDokumen: input.nomorDokumen.trim() || '-',
    tanggalDokumen: input.tanggalDokumen.trim() || nowIso.slice(0, 10),
    divisi: input.divisi,
    ringkasan: input.ringkasan.trim(),
    namaFile,
    ukuranByte,
    mimeType,
    mediaId,
    urlBerkas,
    statusFiling: input.statusFiling,
    diarsipOlehNama: gate.session.user.nama,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  getStore().dokumenFiling.unshift(created);

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'ARSIPKAN_DOKUMEN_FILING',
    resourceType: 'dokumen_filing_gmg',
    resourceId: created.id,
    detail: {
      judul: created.judul,
      kategoriRak: created.kategoriRak,
      hasFile: Boolean(created.urlBerkas),
    },
  });

  return { ok: true, record: { ...created } };
}

export function updateDokumenFilingStatusFromAdmin(
  session: VerifiedAdminSession | null,
  input: { id: string; statusFiling: DokumenFilingStatus },
):
  | { ok: true; record: DokumenFilingRecord }
  | { ok: false; status: 400 | 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'filing:write');
  if (!gate.ok) return gate;

  const target = getStore().dokumenFiling.find((d) => d.id === input.id);
  if (!target) {
    return { ok: false, status: 404, message: 'Berkas filing tidak ditemukan.' };
  }
  if (!['aktif', 'verifikasi', 'arsip'].includes(input.statusFiling)) {
    return { ok: false, status: 400, message: 'Status dokumen tidak valid.' };
  }

  target.statusFiling = input.statusFiling;
  target.updatedAtIso = new Date().toISOString();

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'UPDATE_STATUS_DOKUMEN_FILING',
    resourceType: 'dokumen_filing_gmg',
    resourceId: target.id,
    detail: { statusFiling: target.statusFiling },
  });

  return { ok: true, record: { ...target } };
}

export function deleteDokumenFilingFromAdmin(
  session: VerifiedAdminSession | null,
  id: string,
):
  | { ok: true }
  | { ok: false; status: 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'filing:write');
  if (!gate.ok) return gate;

  const store = getStore();
  const idx = store.dokumenFiling.findIndex((d) => d.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, message: 'Berkas filing tidak ditemukan.' };
  }

  const [removed] = store.dokumenFiling.splice(idx, 1);
  if (removed?.mediaId) {
    store.filingBinaries.delete(removed.mediaId);
  }

  recordAuditLog({
    actorUserId: gate.session.user.id,
    actorEmail: gate.session.user.email,
    actorRole: gate.session.user.role,
    action: 'HAPUS_DOKUMEN_FILING',
    resourceType: 'dokumen_filing_gmg',
    resourceId: id,
    detail: { judul: removed?.judul },
  });

  return { ok: true };
}

export function resolveFilingBinaryForAdmin(
  session: VerifiedAdminSession | null,
  fileId: string,
):
  | { ok: true; binary: StoredFilingBinary }
  | { ok: false; status: 401 | 403 | 404; message: string } {
  const gate = assertAdminPermission(session, 'filing:read');
  if (!gate.ok) return gate;

  const binary = getStore().filingBinaries.get(fileId);
  if (!binary) {
    return { ok: false, status: 404, message: 'Berkas tidak ditemukan.' };
  }
  return { ok: true, binary };
}
