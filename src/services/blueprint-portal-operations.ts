import crypto from 'node:crypto';
import { assertAdminPermission, type VerifiedAdminSession } from '@/services/admin-auth';
import { recordAuditLog } from '@/services/audit-log';
import type {
  BlueprintDivisiId,
  BudgetPlanRow,
  CatatanUmumKategori,
  CatatanUmumRecord,
  CatatanUmumStatus,
  DokumenFilingKategori,
  DokumenFilingRecord,
  DokumenFilingStatus,
  GtmMonthPlan,
  MilestoneChecklistItem,
  MilestoneFase,
  MilestoneStatus,
} from '@/types/blueprint';
import { getStore, type StoredFilingBinary } from './blueprint-portal-memory';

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

