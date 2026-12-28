import { d1RealtimeCache } from '@/lib/cloudflare/d1-realtime-cache';
import type { LocalBinaryRecord } from '@/lib/storage/indexed-db';
import type {
  BlueprintLegalChecklistItem,
  BudgetPlanRow,
  CatatanUmumRecord,
  DokumenFilingRecord,
  GeoMarketingPin,
  LeanFinanceEntry,
  MilestoneChecklistItem,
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
import {
  extractUniqueFinanceCategories,
  normalizeMilestoneItem,
  resolveBudgetAmountRp,
  sanitizeFinanceCategoryName,
  sortDocsLatestFirst,
  sortFinanceLatestFirst,
  sortNotesPinnedFirst,
  type CloudflareMigrationSnapshot,
} from './local-portal-db-logic.ts';

export {
  resolveBudgetAmountRp,
  computeBudgetSummary,
  sanitizeSafeImageUrl,
  computeRencanaRealisasiMap,
  computeFinanceSummary,
  clampMilestoneProgress,
  deriveMilestoneStatusFromProgress,
  computeMilestoneProgressDelta,
  formatMilestoneProgressDelta,
  normalizeMilestoneItem,
  hasMilestoneBeenUpdated,
  appendMilestoneProgressUpdate,
  toIsoDateInputValue,
  formatMilestoneDate,
  formatMilestoneDeadline,
  computeMilestoneSummary,
  sortNotesPinnedFirst,
  sortFinanceLatestFirst,
  sortDocsLatestFirst,
  createSimpleBudgetPlanItem,
  FINANCE_CATEGORY_OPTIONS,
  getDefaultFinanceCategory,
  sanitizeFinanceCategoryName,
  extractUniqueFinanceCategories,
  filterFinanceEntries,
  createSimpleFinanceEntry,
  type SimpleBudgetSummary,
  type SimpleFinanceSummary,
  type MilestoneSummary,
  type CloudflareMigrationSnapshot,
  type RencanaRealisasiSummary,
} from './local-portal-db-logic.ts';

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
