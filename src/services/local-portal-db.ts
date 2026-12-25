import { d1RealtimeCache } from '@/lib/cloudflare/d1-realtime-cache';
import {
  isDevSandboxActive,
  isSafeSandboxRasterDataUrl,
} from '@/lib/dev-sandbox/sandbox-config';
import type { LocalBinaryRecord } from '@/lib/storage/indexed-db';
import type {
  BlueprintLegalChecklistItem,
  BudgetPlanRow,
  CatatanUmumRecord,
  DokumenFilingRecord,
  GeoMarketingPin,
  LeanFinanceEntry,
  MilestoneChecklistItem,
  MilestoneHistoryEntry,
  PelangganRecord,
  PrincipalRecord,
} from '@/types/blueprint';
import {
  normalizePelangganRecord,
  sortPelangganLatestFirst,
} from '@/services/pelanggan-logic';
import {
  normalizePrincipalRecord,
  sortPrincipalLatestFirst,
} from '@/services/principal-logic';

export interface SimpleBudgetSummary {
  totalAnggaranPengeluaranRp: number;
  totalTargetPemasukanRp: number;
  selisihRencanaRp: number;
}

export interface SimpleFinanceSummary {
  totalRencanaRp: number;
  totalPengeluaranRp: number;
  totalPemasukanRp: number;
}

export interface MilestoneSummary {
  total: number;
  tercapai: number;
  proses: number;
  belum: number;
  rataRataPersen: number;
}

export interface CloudflareMigrationSnapshot {
  schemaVersion: 1;
  exportedAtIso: string;
  targetPlatform: 'cloudflare-d1-r2';
  data: {
    milestones: MilestoneChecklistItem[];
    financeEntries: LeanFinanceEntry[];
    budgetPlans: BudgetPlanRow[];
    catatanUmum: CatatanUmumRecord[];
    dokumenFiling: DokumenFilingRecord[];
    legalChecklist: BlueprintLegalChecklistItem[];
    pelanggan?: PelangganRecord[];
    geomarketingPins?: GeoMarketingPin[];
    principals?: PrincipalRecord[];
  };
}

export function resolveBudgetAmountRp(row: BudgetPlanRow): number {
  if (typeof row.anggaranRp === 'number' && Number.isFinite(row.anggaranRp)) {
    return Math.max(0, Math.round(row.anggaranRp));
  }
  return Math.max(
    0,
    Math.round((row.bulan1Rp || 0) + (row.bulan2Rp || 0) + (row.bulan3Rp || 0)),
  );
}

export function computeBudgetSummary(
  rows: readonly BudgetPlanRow[],
): SimpleBudgetSummary {
  let totalAnggaranPengeluaranRp = 0;
  let totalTargetPemasukanRp = 0;

  for (const row of rows) {
    const amount = resolveBudgetAmountRp(row);
    if (row.tipe === 'target_omzet') {
      totalTargetPemasukanRp += amount;
    } else {
      totalAnggaranPengeluaranRp += amount;
    }
  }

  return {
    totalAnggaranPengeluaranRp,
    totalTargetPemasukanRp,
    selisihRencanaRp: totalTargetPemasukanRp - totalAnggaranPengeluaranRp,
  };
}

export interface RencanaRealisasiSummary {
  rencanaId: string;
  anggaranAwalRp: number;
  totalRealisasiRp: number;
  sisaRp: number;
  items: LeanFinanceEntry[];
}

export function sanitizeSafeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (isDevSandboxActive() && isSafeSandboxRasterDataUrl(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function computeRencanaRealisasiMap(
  entries: readonly LeanFinanceEntry[],
): Record<string, RencanaRealisasiSummary> {
  const map: Record<string, RencanaRealisasiSummary> = {};

  for (const item of entries) {
    if (item.jenis === 'rencana') {
      const anggaranAwalRp = Math.max(0, Math.round(item.nominalRp || 0));
      map[item.id] = {
        rencanaId: item.id,
        anggaranAwalRp,
        totalRealisasiRp: 0,
        sisaRp: anggaranAwalRp,
        items: [],
      };
    }
  }

  for (const item of entries) {
    if (item.jenis === 'pengeluaran' && item.rencanaId) {
      const bucket = map[item.rencanaId];
      if (!bucket) continue;
      const nominal = Math.max(0, Math.round(item.nominalRp || 0));
      bucket.totalRealisasiRp += nominal;
      bucket.items.push(item);
      bucket.sisaRp = Math.max(0, bucket.anggaranAwalRp - bucket.totalRealisasiRp);
    }
  }

  for (const key of Object.keys(map)) {
    map[key]?.items.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }

  return map;
}

export function computeFinanceSummary(
  entries: readonly LeanFinanceEntry[],
): SimpleFinanceSummary {
  const rencanaMap = computeRencanaRealisasiMap(entries);
  let totalRencanaRp = 0;
  let totalPengeluaranRp = 0;
  let totalPemasukanRp = 0;

  for (const item of entries) {
    const nominal = Math.max(0, Math.round(item.nominalRp || 0));
    if (item.jenis === 'rencana') {
      totalRencanaRp += rencanaMap[item.id]?.sisaRp ?? nominal;
    } else if (item.jenis === 'pemasukan') {
      totalPemasukanRp += nominal;
    } else {
      totalPengeluaranRp += nominal;
    }
  }

  return {
    totalRencanaRp,
    totalPengeluaranRp,
    totalPemasukanRp,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const BULAN_PENDEK_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function clampMilestoneProgress(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function deriveMilestoneStatusFromProgress(
  progresPersen: unknown,
): MilestoneChecklistItem['status'] {
  const progress = clampMilestoneProgress(progresPersen);
  if (progress === 100) return 'tercapai';
  if (progress > 0) return 'proses';
  return 'belum';
}

export function computeMilestoneProgressDelta(
  currentProgresPersen: unknown,
  previousProgresPersen?: unknown,
): number {
  const current = clampMilestoneProgress(currentProgresPersen);
  const previous =
    previousProgresPersen === undefined || previousProgresPersen === null
      ? 0
      : clampMilestoneProgress(previousProgresPersen);
  return current - previous;
}

export function formatMilestoneProgressDelta(
  currentProgresPersen: unknown,
  previousProgresPersen?: unknown,
): string {
  const delta = computeMilestoneProgressDelta(
    currentProgresPersen,
    previousProgresPersen,
  );
  if (delta > 0) return `+${delta}%`;
  return `${delta}%`;
}

const LEGACY_DEADLINE_TO_ISO: Record<string, string> = {
  'Minggu 1–2': '2027-01-01',
  'Minggu 1-2': '2027-01-01',
  'Minggu 2': '2027-01-15',
  'Pra Re-Launch': '2026-12-20',
  'Bulan 1 (Jan 2027)': '2027-01-31',
  'Bulan 2 (Feb 2027)': '2027-02-28',
  'Bulan 3 (Mar 2027)': '2027-03-31',
};

function resolveMilestoneDeadlineIso(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const direct = toIsoDateInputValue(trimmed);
  if (direct) return direct;
  return LEGACY_DEADLINE_TO_ISO[trimmed] ?? '';
}

export function normalizeMilestoneItem(
  item: MilestoneChecklistItem,
): MilestoneChecklistItem {
  const progresPersen = clampMilestoneProgress(item.progresPersen);
  const rawHistory = Array.isArray(item.riwayat) ? item.riwayat : [];
  const riwayat: MilestoneHistoryEntry[] = [...rawHistory]
    .map((entry) => {
      const entryProgress = clampMilestoneProgress(entry.progresPersen);
      return {
        ...entry,
        progresPersen: entryProgress,
        status: deriveMilestoneStatusFromProgress(entryProgress),
        catatanPencapaian: (entry.catatanPencapaian ?? '').trim(),
      };
    })
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  const normalizedDeadline = resolveMilestoneDeadlineIso(item.targetWaktu);

  return {
    ...item,
    targetWaktu: normalizedDeadline || item.targetWaktu,
    progresPersen,
    status: deriveMilestoneStatusFromProgress(progresPersen),
    riwayat,
  };
}

export function hasMilestoneBeenUpdated(
  item: MilestoneChecklistItem,
): boolean {
  if (item.hasBeenUpdated) return true;
  if ((item.riwayat?.length ?? 0) > 0) return true;
  if (
    item.createdAtIso &&
    item.updatedAtIso &&
    item.updatedAtIso !== item.createdAtIso
  ) {
    return true;
  }
  return false;
}

export function appendMilestoneProgressUpdate(
  item: MilestoneChecklistItem,
  input: {
    progresPersen: number;
    catatanPencapaian: string;
    olehNama: string;
    nowIso?: string;
  },
): MilestoneChecklistItem {
  const normalizedPrev = normalizeMilestoneItem(item);
  const nextProgres = clampMilestoneProgress(input.progresPersen);
  const nextStatus = deriveMilestoneStatusFromProgress(nextProgres);
  const cleanCatatan = input.catatanPencapaian.trim();
  const createdAtIso = input.nowIso ?? new Date().toISOString();

  const historyEntry: MilestoneHistoryEntry = {
    id: `msh_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`}`,
    progresPersen: nextProgres,
    previousProgresPersen: normalizedPrev.progresPersen,
    status: nextStatus,
    previousStatus: normalizedPrev.status,
    catatanPencapaian: cleanCatatan,
    olehNama: input.olehNama.trim() || 'Tim Internal',
    createdAtIso,
  };

  return {
    ...normalizedPrev,
    progresPersen: nextProgres,
    status: nextStatus,
    buktiPencapaian: cleanCatatan || normalizedPrev.buktiPencapaian,
    riwayat: [historyEntry, ...(normalizedPrev.riwayat ?? [])],
    createdAtIso: normalizedPrev.createdAtIso ?? normalizedPrev.updatedAtIso,
    hasBeenUpdated: true,
    updatedAtIso: createdAtIso,
    updatedByNama: historyEntry.olehNama,
  };
}

export function toIsoDateInputValue(value: string): string {
  const trimmed = value.trim();
  if (!ISO_DATE_RE.test(trimmed)) return '';
  const [yStr, mStr, dStr] = trimmed.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return '';
  }
  return trimmed;
}

export function formatMilestoneDate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '-';

  const directIso = toIsoDateInputValue(trimmed);
  if (directIso) {
    const [yStr, mStr, dStr] = directIso.split('-');
    const monthLabel = BULAN_PENDEK_ID[Number(mStr) - 1] ?? mStr;
    return `${String(Number(dStr)).padStart(2, '0')} ${monthLabel} ${yStr}`;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed);

  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '0');
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  if (!year || month < 1 || month > 12 || !day) return '-';
  const monthLabel = BULAN_PENDEK_ID[month - 1] ?? String(month).padStart(2, '0');
  return `${day.padStart(2, '0')} ${monthLabel} ${year}`;
}

export function formatMilestoneDeadline(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '-';
  const iso = resolveMilestoneDeadlineIso(trimmed);
  if (!iso) return trimmed;
  return formatMilestoneDate(iso);
}

export function computeMilestoneSummary(
  items: readonly MilestoneChecklistItem[],
): MilestoneSummary {
  const total = items.length;
  let tercapai = 0;
  let proses = 0;
  let belum = 0;
  let sumProgress = 0;

  for (const item of items) {
    const progress = clampMilestoneProgress(item.progresPersen);
    sumProgress += progress;
    const status = deriveMilestoneStatusFromProgress(progress);
    if (status === 'tercapai') tercapai += 1;
    else if (status === 'proses') proses += 1;
    else belum += 1;
  }

  const rataRataPersen = total > 0 ? Math.round(sumProgress / total) : 0;

  return { total, tercapai, proses, belum, rataRataPersen };
}

export function sortNotesPinnedFirst(
  items: readonly CatatanUmumRecord[],
): CatatanUmumRecord[] {
  return [...items].sort((a, b) => {
    if (a.disematkan !== b.disematkan) return a.disematkan ? -1 : 1;
    return b.updatedAtIso.localeCompare(a.updatedAtIso);
  });
}

export function sortFinanceLatestFirst(
  items: readonly LeanFinanceEntry[],
): LeanFinanceEntry[] {
  return [...items].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export function sortDocsLatestFirst(
  items: readonly DokumenFilingRecord[],
): DokumenFilingRecord[] {
  return [...items].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export function createSimpleBudgetPlanItem(input: {
  id?: string;
  tipe: 'biaya' | 'target_omzet';
  pos: string;
  anggaranRp: number;
  keterangan?: string;
  custom?: boolean;
}): { ok: true; row: BudgetPlanRow } | { ok: false; message: string } {
  const cleanPos = input.pos.trim();
  if (cleanPos.length < 2) {
    return {
      ok: false,
      message: 'Nama rencana wajib diisi minimal 2 karakter.',
    };
  }

  const safeAmount = Math.max(0, Math.round(Number(input.anggaranRp) || 0));
  if (!Number.isFinite(safeAmount) || safeAmount < 0) {
    return {
      ok: false,
      message: 'Nominal anggaran tidak valid.',
    };
  }

  const id =
    input.id?.trim() ||
    `bud_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`}`;

  const row: BudgetPlanRow = {
    id,
    pos: cleanPos,
    tipe: input.tipe === 'target_omzet' ? 'target_omzet' : 'biaya',
    keterangan: input.keterangan?.trim() ?? '',
    anggaranRp: safeAmount,
    bulan1Rp: safeAmount,
    bulan2Rp: 0,
    bulan3Rp: 0,
    custom: input.custom ?? true,
    updatedAtIso: new Date().toISOString(),
  };

  return { ok: true, row };
}

export const FINANCE_CATEGORY_OPTIONS: readonly {
  value: string;
  label: string;
}[] = [] as const;

export function getDefaultFinanceCategory(
  _jenis: LeanFinanceEntry['jenis'],
): string {
  return '';
}

export function sanitizeFinanceCategoryName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function extractUniqueFinanceCategories(
  entries: readonly LeanFinanceEntry[],
  savedCategories: readonly string[] = [],
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of [
    ...savedCategories,
    ...entries.map((entry) => entry.kategoriPos),
  ]) {
    const clean = sanitizeFinanceCategoryName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }

  return out.sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
}

export function filterFinanceEntries(
  entries: readonly LeanFinanceEntry[],
  filters: {
    jenis?: string;
    kategori?: string;
    search?: string;
  },
): LeanFinanceEntry[] {
  const jenisFilter = filters.jenis ?? 'semua';
  const kategoriFilter = filters.kategori ?? 'semua';
  const q = (filters.search ?? '').trim().toLowerCase();

  return entries.filter((item) => {
    if (jenisFilter !== 'semua' && item.jenis !== jenisFilter) return false;
    if (kategoriFilter !== 'semua' && item.kategoriPos !== kategoriFilter) {
      return false;
    }
    if (q) {
      return (
        item.deskripsi.toLowerCase().includes(q) ||
        item.kategoriPos.toLowerCase().includes(q) ||
        item.tanggal.toLowerCase().includes(q) ||
        item.recordedByNama.toLowerCase().includes(q)
      );
    }
    return true;
  });
}

export function createSimpleFinanceEntry(input: {
  id?: string;
  jenis: 'rencana' | 'pemasukan' | 'pengeluaran';
  kategoriPos?: LeanFinanceEntry['kategoriPos'];
  deskripsi: string;
  nominalRp: number;
  recordedByNama: string;
  tanggal?: string;
  createdAtIso?: string;
  rencanaId?: string;
  buktiUrl?: string;
  buktiFileName?: string;
  buktiFileId?: string;
}): { ok: true; entry: LeanFinanceEntry } | { ok: false; message: string } {
  const cleanDeskripsi = input.deskripsi.trim();
  if (cleanDeskripsi.length < 2) {
    return {
      ok: false,
      message: 'Keterangan catatan keuangan wajib diisi minimal 2 karakter.',
    };
  }

  const nominal = Math.round(Number(input.nominalRp) || 0);
  if (!Number.isFinite(nominal) || nominal <= 0) {
    return {
      ok: false,
      message: 'Nominal harus lebih dari Rp 0.',
    };
  }

  const normalizedJenis: LeanFinanceEntry['jenis'] =
    input.jenis === 'pemasukan'
      ? 'pemasukan'
      : input.jenis === 'rencana'
        ? 'rencana'
        : 'pengeluaran';

  const resolvedKategori = sanitizeFinanceCategoryName(input.kategoriPos);

  const rawBuktiUrl = (input.buktiUrl ?? '').trim();
  let safeBuktiUrl = '';
  if (
    (normalizedJenis === 'pengeluaran' || normalizedJenis === 'pemasukan') &&
    rawBuktiUrl
  ) {
    safeBuktiUrl = sanitizeSafeImageUrl(rawBuktiUrl);
    if (!safeBuktiUrl) {
      return {
        ok: false,
        message: 'URL bukti transaksi harus menggunakan protokol http:// atau https:// yang valid.',
      };
    }
  }

  const cleanRencanaId =
    normalizedJenis === 'pengeluaran' ? (input.rencanaId ?? '').trim() : '';

  const nowIso = new Date().toISOString();
  const id =
    input.id?.trim() ||
    `fin_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`}`;

  const entry: LeanFinanceEntry = {
    id,
    tanggal: input.tanggal?.trim() || nowIso.slice(0, 10),
    jenis: normalizedJenis,
    kategoriPos: resolvedKategori,
    divisi: 'korporat',
    deskripsi: cleanDeskripsi,
    nominalRp: nominal,
    referensiDokumen: '',
    ...(cleanRencanaId ? { rencanaId: cleanRencanaId } : {}),
    ...(safeBuktiUrl
      ? {
          buktiUrl: safeBuktiUrl,
          buktiFileName: (input.buktiFileName ?? '').trim() || undefined,
          buktiFileId: (input.buktiFileId ?? '').trim() || undefined,
        }
      : {}),
    recordedByNama: input.recordedByNama || 'Tim Internal',
    createdAtIso: input.createdAtIso ?? nowIso,
  };

  return { ok: true, entry };
}

// ==========================================
// OPERASI DATA EKSKLUSIF CLOUDFLARE D1 SQL
// (Dengan Cache Memori Sementara + Sinkronisasi Realtime)
// ==========================================

function assertSqlOk(res: { ok: boolean; message?: string }, actionLabel: string): void {
  if (!res.ok) {
    throw new Error(res.message || `Gagal ${actionLabel} ke database SQL (Cloudflare D1).`);
  }
}

export async function loadOrSeedMilestones(
  _fallbackSeed?: readonly MilestoneChecklistItem[],
): Promise<MilestoneChecklistItem[]> {
  const rows = await d1RealtimeCache.loadModule('pencapaian');
  return rows.map(normalizeMilestoneItem);
}

export async function saveLocalMilestone(
  item: MilestoneChecklistItem,
): Promise<void> {
  const normalized = normalizeMilestoneItem(item);
  const res = await d1RealtimeCache.upsertRecord('pencapaian', normalized);
  assertSqlOk(res, 'menyimpan pencapaian');
}

export async function deleteLocalMilestone(id: string): Promise<void> {
  const res = await d1RealtimeCache.deleteRecord('pencapaian', id);
  assertSqlOk(res, 'menghapus pencapaian');
}

export async function loadOrSeedBudgetPlans(
  _fallbackSeed?: readonly BudgetPlanRow[],
): Promise<BudgetPlanRow[]> {
  const rows = await d1RealtimeCache.loadModule('rencana_anggaran');
  return rows.map((row) => ({
    ...row,
    anggaranRp: resolveBudgetAmountRp(row),
  }));
}

export async function saveLocalBudgetPlan(row: BudgetPlanRow): Promise<void> {
  const res = await d1RealtimeCache.upsertRecord('rencana_anggaran', {
    ...row,
    anggaranRp: resolveBudgetAmountRp(row),
  });
  assertSqlOk(res, 'menyimpan rencana anggaran');
}

export async function deleteLocalBudgetPlan(id: string): Promise<void> {
  const res = await d1RealtimeCache.deleteRecord('rencana_anggaran', id);
  assertSqlOk(res, 'menghapus rencana anggaran');
}

export async function loadOrSeedFinanceEntries(
  _fallbackSeed?: readonly LeanFinanceEntry[],
): Promise<LeanFinanceEntry[]> {
  const rows = await d1RealtimeCache.loadModule('keuangan');
  return sortFinanceLatestFirst(rows);
}

export async function loadSavedFinanceCategories(): Promise<string[]> {
  const cached =
    d1RealtimeCache.getCachedSnapshot('keuangan') ??
    (await d1RealtimeCache.loadModule('keuangan'));
  return extractUniqueFinanceCategories(cached, []);
}

export async function rememberFinanceCategory(
  rawCategory: string,
): Promise<string[]> {
  const clean = sanitizeFinanceCategoryName(rawCategory);
  const current = await loadSavedFinanceCategories();
  if (!clean) return current;
  if (current.some((item) => item.toLowerCase() === clean.toLowerCase())) {
    return current;
  }
  return [...current, clean].sort((a, b) => a.localeCompare(b, 'id'));
}

export async function saveLocalFinanceEntry(
  entry: LeanFinanceEntry,
): Promise<void> {
  const res = await d1RealtimeCache.upsertRecord('keuangan', entry);
  assertSqlOk(res, 'menyimpan transaksi keuangan');
}

export async function deleteLocalFinanceEntry(id: string): Promise<void> {
  const res = await d1RealtimeCache.deleteRecord('keuangan', id);
  assertSqlOk(res, 'menghapus transaksi keuangan');
}

// Cache biner sementara di memori sesi (bukan IndexedDB permanen)
const tempSessionBinaryCache = new Map<string, LocalBinaryRecord>();

export async function saveLocalNoteImageBinary(
  mediaId: string,
  payload: { fileName: string; mimeType: string; buffer: ArrayBuffer },
): Promise<boolean> {
  tempSessionBinaryCache.set(mediaId, {
    id: mediaId,
    fileName: payload.fileName,
    mimeType: payload.mimeType,
    sizeBytes: payload.buffer.byteLength,
    buffer: payload.buffer,
    createdAtIso: new Date().toISOString(),
  });
  return true;
}

export async function getLocalNoteImageBinary(
  mediaId: string,
): Promise<LocalBinaryRecord | null> {
  return tempSessionBinaryCache.get(mediaId) ?? null;
}

export async function deleteLocalNoteImageBinary(
  mediaId: string,
): Promise<boolean> {
  return tempSessionBinaryCache.delete(mediaId);
}

export async function loadOrSeedNotes(
  _fallbackSeed?: readonly CatatanUmumRecord[],
): Promise<CatatanUmumRecord[]> {
  const rows = await d1RealtimeCache.loadModule('catatan');
  return sortNotesPinnedFirst(rows);
}

export async function saveLocalNote(note: CatatanUmumRecord): Promise<void> {
  const res = await d1RealtimeCache.upsertRecord('catatan', note);
  assertSqlOk(res, 'menyimpan catatan');
}

export async function deleteLocalNote(id: string): Promise<void> {
  const res = await d1RealtimeCache.deleteRecord('catatan', id);
  assertSqlOk(res, 'menghapus catatan');
}

export async function loadOrSeedFilingDocs(
  _fallbackSeed?: readonly DokumenFilingRecord[],
): Promise<DokumenFilingRecord[]> {
  const rows = await d1RealtimeCache.loadModule('dokumen_gdrive');
  return sortDocsLatestFirst(rows);
}

export interface CachedGdriveRemoteRaks {
  synced: boolean;
  folders: string[];
  hasRootFiles?: boolean;
  rootFolderName?: string;
  updatedAtIso?: string;
}

let tempGdriveRemoteRaksCache: CachedGdriveRemoteRaks | null = null;
const TEMP_GDRIVE_CUSTOM_RAKS = new Set<string>();

function normalizeStoredFolderNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export async function loadSavedGdriveCustomRaks(): Promise<string[]> {
  const cached =
    d1RealtimeCache.getCachedSnapshot('dokumen_gdrive') ??
    (await d1RealtimeCache.loadModule('dokumen_gdrive'));
  const fromSql = cached.map((doc) => doc.kategoriRak).filter(Boolean);
  return normalizeStoredFolderNames([...fromSql, ...TEMP_GDRIVE_CUSTOM_RAKS]);
}

export async function rememberGdriveCustomRak(rak: string): Promise<string[]> {
  const clean = rak
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (clean) {
    TEMP_GDRIVE_CUSTOM_RAKS.add(clean);
  }
  return loadSavedGdriveCustomRaks();
}

export async function loadCachedGdriveRemoteRaks(): Promise<CachedGdriveRemoteRaks> {
  if (!tempGdriveRemoteRaksCache?.synced) {
    return { synced: false, folders: [] };
  }
  return tempGdriveRemoteRaksCache;
}

export async function saveCachedGdriveRemoteRaks(data: {
  folders: readonly string[];
  hasRootFiles?: boolean;
  rootFolderName?: string;
}): Promise<CachedGdriveRemoteRaks> {
  const payload: CachedGdriveRemoteRaks = {
    synced: true,
    folders: normalizeStoredFolderNames(data.folders),
    hasRootFiles: Boolean(data.hasRootFiles),
    rootFolderName: data.rootFolderName,
    updatedAtIso: new Date().toISOString(),
  };
  tempGdriveRemoteRaksCache = payload;
  return payload;
}

export async function saveLocalFilingDoc(
  doc: DokumenFilingRecord,
  binaryFile?: { fileName: string; mimeType: string; buffer: ArrayBuffer },
): Promise<void> {
  if (binaryFile && doc.mediaId) {
    tempSessionBinaryCache.set(doc.mediaId, {
      id: doc.mediaId,
      fileName: binaryFile.fileName,
      mimeType: binaryFile.mimeType,
      sizeBytes: binaryFile.buffer.byteLength,
      buffer: binaryFile.buffer,
      createdAtIso: new Date().toISOString(),
    });
  }
  const res = await d1RealtimeCache.upsertRecord('dokumen_gdrive', doc);
  assertSqlOk(res, 'menyimpan dokumen G-Drive');
  if (doc.kategoriRak) {
    TEMP_GDRIVE_CUSTOM_RAKS.add(doc.kategoriRak);
  }
}

export async function deleteLocalFilingDoc(
  doc: DokumenFilingRecord,
): Promise<void> {
  const res = await d1RealtimeCache.deleteRecord('dokumen_gdrive', doc.id);
  assertSqlOk(res, 'menghapus dokumen G-Drive');
  if (doc.mediaId) {
    tempSessionBinaryCache.delete(doc.mediaId);
  }
}

export async function getLocalFilingBinaryRecord(
  mediaId: string,
): Promise<LocalBinaryRecord | null> {
  return tempSessionBinaryCache.get(mediaId) ?? null;
}

export async function loadOrSeedLegalChecklist(
  _fallbackSeed?: readonly BlueprintLegalChecklistItem[],
): Promise<BlueprintLegalChecklistItem[]> {
  return d1RealtimeCache.loadModule('legalitas');
}

export async function saveLocalLegalChecklistItem(
  item: BlueprintLegalChecklistItem,
): Promise<void> {
  const res = await d1RealtimeCache.upsertRecord('legalitas', item);
  assertSqlOk(res, 'menyimpan daftar periksa legalitas');
}

export async function loadOrSeedPelanggan(
  _fallbackSeed?: readonly PelangganRecord[],
): Promise<PelangganRecord[]> {
  const rows = await d1RealtimeCache.loadModule('layanan_pelanggan');
  return sortPelangganLatestFirst(rows.map(normalizePelangganRecord));
}

export async function saveLocalPelanggan(
  record: PelangganRecord,
): Promise<void> {
  const res = await d1RealtimeCache.upsertRecord(
    'layanan_pelanggan',
    normalizePelangganRecord(record),
  );
  assertSqlOk(res, 'menyimpan data layanan pelanggan');
}

export async function deleteLocalPelanggan(id: string): Promise<void> {
  const res = await d1RealtimeCache.deleteRecord('layanan_pelanggan', id);
  assertSqlOk(res, 'menghapus data layanan pelanggan');
}

export async function loadOrSeedGeoMarketingPins(
  _fallbackSeed?: readonly GeoMarketingPin[],
): Promise<GeoMarketingPin[]> {
  const rows = await d1RealtimeCache.loadModule('klien');
  return [...rows].sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
}

export async function saveLocalGeoMarketingPin(
  pin: GeoMarketingPin,
): Promise<void> {
  const res = await d1RealtimeCache.upsertRecord('klien', pin);
  assertSqlOk(res, 'menyimpan data klien');
}

export async function deleteLocalGeoMarketingPin(id: string): Promise<void> {
  const res = await d1RealtimeCache.deleteRecord('klien', id);
  assertSqlOk(res, 'menghapus data klien');
}

export async function loadOrSeedPrincipals(
  _fallbackSeed?: readonly PrincipalRecord[],
): Promise<PrincipalRecord[]> {
  const rows = await d1RealtimeCache.loadModule('mitra');
  return sortPrincipalLatestFirst(rows.map(normalizePrincipalRecord));
}

export async function saveLocalPrincipal(
  record: PrincipalRecord,
): Promise<void> {
  const res = await d1RealtimeCache.upsertRecord(
    'mitra',
    normalizePrincipalRecord(record),
  );
  assertSqlOk(res, 'menyimpan data mitra');
}

export async function deleteLocalPrincipal(id: string): Promise<void> {
  const res = await d1RealtimeCache.deleteRecord('mitra', id);
  assertSqlOk(res, 'menghapus data mitra');
}

export interface LocalEntityExtras {
  riwayat?: import('@/types/blueprint').EntityHistoryNote[];
  berkasTerkirim?: import('@/types/blueprint').SentDocumentRecord[];
}

export async function loadLocalDatabaseExtras(
  entityId: string,
): Promise<LocalEntityExtras> {
  const klienList =
    d1RealtimeCache.getCachedSnapshot('klien') ??
    (await d1RealtimeCache.loadModule('klien'));
  const klienMatch = klienList.find((item) => item.id === entityId);
  if (klienMatch) {
    return {
      riwayat: klienMatch.riwayat ?? [],
      berkasTerkirim: klienMatch.berkasTerkirim ?? [],
    };
  }
  const mitraList =
    d1RealtimeCache.getCachedSnapshot('mitra') ??
    (await d1RealtimeCache.loadModule('mitra'));
  const mitraMatch = mitraList.find((item) => item.id === entityId);
  if (mitraMatch) {
    return {
      riwayat: [],
      berkasTerkirim: mitraMatch.berkasTerkirim ?? [],
    };
  }
  return { riwayat: [], berkasTerkirim: [] };
}

export async function saveLocalDatabaseExtras(
  entityId: string,
  extras: LocalEntityExtras,
): Promise<void> {
  const klienList =
    d1RealtimeCache.getCachedSnapshot('klien') ??
    (await d1RealtimeCache.loadModule('klien'));
  const klienMatch = klienList.find((item) => item.id === entityId);
  if (klienMatch) {
    await saveLocalGeoMarketingPin({
      ...klienMatch,
      riwayat: extras.riwayat ?? klienMatch.riwayat ?? [],
      berkasTerkirim: extras.berkasTerkirim ?? klienMatch.berkasTerkirim ?? [],
      updatedAtIso: new Date().toISOString(),
    });
    return;
  }
  const mitraList =
    d1RealtimeCache.getCachedSnapshot('mitra') ??
    (await d1RealtimeCache.loadModule('mitra'));
  const mitraMatch = mitraList.find((item) => item.id === entityId);
  if (mitraMatch) {
    await saveLocalPrincipal({
      ...mitraMatch,
      berkasTerkirim: extras.berkasTerkirim ?? mitraMatch.berkasTerkirim ?? [],
      updatedAtIso: new Date().toISOString(),
    });
  }
}

export function buildCloudflareMigrationExportPayload(data: {
  milestones: MilestoneChecklistItem[];
  financeEntries: LeanFinanceEntry[];
  budgetPlans: BudgetPlanRow[];
  catatanUmum: CatatanUmumRecord[];
  dokumenFiling: DokumenFilingRecord[];
  legalChecklist: BlueprintLegalChecklistItem[];
  pelanggan?: PelangganRecord[];
  geomarketingPins?: GeoMarketingPin[];
  principals?: PrincipalRecord[];
}): CloudflareMigrationSnapshot {
  return {
    schemaVersion: 1,
    exportedAtIso: new Date().toISOString(),
    targetPlatform: 'cloudflare-d1-r2',
    data,
  };
}

export async function exportAllLocalPortalDataForMigration(): Promise<CloudflareMigrationSnapshot> {
  const [
    milestones,
    financeEntries,
    budgetPlans,
    catatanUmum,
    dokumenFiling,
    legalChecklist,
    pelanggan,
    geomarketingPins,
    principals,
  ] = await Promise.all([
    d1RealtimeCache.loadModule('pencapaian', { force: true }),
    d1RealtimeCache.loadModule('keuangan', { force: true }),
    d1RealtimeCache.loadModule('rencana_anggaran', { force: true }),
    d1RealtimeCache.loadModule('catatan', { force: true }),
    d1RealtimeCache.loadModule('dokumen_gdrive', { force: true }),
    d1RealtimeCache.loadModule('legalitas', { force: true }),
    d1RealtimeCache.loadModule('layanan_pelanggan', { force: true }),
    d1RealtimeCache.loadModule('klien', { force: true }),
    d1RealtimeCache.loadModule('mitra', { force: true }),
  ]);

  return buildCloudflareMigrationExportPayload({
    milestones,
    financeEntries,
    budgetPlans,
    catatanUmum,
    dokumenFiling,
    legalChecklist,
    pelanggan,
    geomarketingPins,
    principals,
  });
}

export async function importLocalPortalDataSnapshot(
  snapshot: CloudflareMigrationSnapshot,
): Promise<boolean> {
  if (!snapshot?.data) return false;
  for (const m of snapshot.data.milestones ?? []) await saveLocalMilestone(m);
  for (const f of snapshot.data.financeEntries ?? []) await saveLocalFinanceEntry(f);
  for (const b of snapshot.data.budgetPlans ?? []) await saveLocalBudgetPlan(b);
  for (const n of snapshot.data.catatanUmum ?? []) await saveLocalNote(n);
  for (const d of snapshot.data.dokumenFiling ?? []) await saveLocalFilingDoc(d);
  for (const l of snapshot.data.legalChecklist ?? []) await saveLocalLegalChecklistItem(l);
  for (const p of snapshot.data.pelanggan ?? []) await saveLocalPelanggan(p);
  for (const k of snapshot.data.geomarketingPins ?? []) await saveLocalGeoMarketingPin(k);
  for (const m of snapshot.data.principals ?? []) await saveLocalPrincipal(m);
  return true;
}
