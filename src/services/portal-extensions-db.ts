import { createEmptyBalanceSheetManualBalances } from '@/services/keuangan-accounting';
import type {
  BalanceSheetManualBalances,
  InvoiceRecord,
  SalesDelayExplanationRecord,
  SalesGpsPointRecord,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';

import {
  normalizeSalesAreaList,
  type CustomSalesAreaItem,
  type SalesAreaCoverageRecord,
} from '@/services/sales-team-logic';

const STORAGE_KEYS = {
  presensi: 'gmg_sales_presensi_v1',
  visits: 'gmg_sales_kunjungan_v1',
  gpsTrail: 'gmg_sales_gps_trail_v1',
  delayExplanations: 'gmg_sales_delay_explanations_v1',
  invoices: 'gmg_keuangan_invoice_v1',
  balanceSheet: 'gmg_keuangan_neraca_manual_v1',
  salesAreas: 'gmg_sales_area_coverage_v1',
  customAreas: 'gmg_custom_sales_areas_v1',
} as const;

export const PORTAL_EXTENSIONS_EVENT = 'gmg:portal-extensions-updated';
const CHANNEL_NAME = 'gmg-portal-extensions-v1';

export type PortalExtensionEntity =
  | 'presensi'
  | 'visits'
  | 'gpsTrail'
  | 'delayExplanations'
  | 'invoices'
  | 'balanceSheet'
  | 'salesAreas'
  | 'customAreas';

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readJson<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function notifyUpdate(entity: PortalExtensionEntity): void {
  if (!isBrowser()) return;
  try {
    window.dispatchEvent(
      new CustomEvent(PORTAL_EXTENSIONS_EVENT, { detail: { entity } }),
    );
  } catch {
    // Abaikan jika lingkungan tidak mendukung CustomEvent
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ entity, ts: Date.now() });
      ch.close();
    }
  } catch {
    // Abaikan jika BroadcastChannel tidak tersedia
  }
}

function writeJson<T>(
  key: string,
  value: T,
  entity: PortalExtensionEntity,
): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    notifyUpdate(entity);
  } catch {
    // Jika storage penuh, biarkan UI tetap merender pesan error di pemanggil
    throw new Error(
      'Penyimpanan lokal browser penuh atau tidak tersedia. Hapus cache lama lalu coba lagi.',
    );
  }
}

export function subscribePortalExtensions(
  entities: readonly PortalExtensionEntity[],
  onChange: () => void,
): () => void {
  if (!isBrowser()) return () => {};
  const entitySet = new Set(entities);
  const handleCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<{ entity?: PortalExtensionEntity }>).detail;
    if (!detail?.entity || entitySet.has(detail.entity)) {
      onChange();
    }
  };
  const handleStorage = (ev: StorageEvent) => {
    const matchingKey = Object.entries(STORAGE_KEYS).find(
      ([entity, key]) => key === ev.key && entitySet.has(entity as PortalExtensionEntity),
    );
    if (matchingKey) onChange();
  };
  window.addEventListener(PORTAL_EXTENSIONS_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);

  let ch: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = (msg: MessageEvent<{ entity?: PortalExtensionEntity }>) => {
        if (!msg.data?.entity || entitySet.has(msg.data.entity)) {
          onChange();
        }
      };
    }
  } catch {
    ch = null;
  }

  return () => {
    window.removeEventListener(PORTAL_EXTENSIONS_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
    if (ch) ch.close();
  };
}

export function generatePortalEntityId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

// ---------------------------------------------------------------------------
// Presensi Sales
// ---------------------------------------------------------------------------

export function sortPresensiLatestFirst(
  records: readonly SalesPresensiRecord[],
): SalesPresensiRecord[] {
  return [...records].sort((a, b) =>
    (b.timestampIso || b.createdAtIso).localeCompare(
      a.timestampIso || a.createdAtIso,
    ),
  );
}

export function loadSalesPresensiRecords(): SalesPresensiRecord[] {
  const raw = readJson<SalesPresensiRecord[]>(STORAGE_KEYS.presensi, []);
  return Array.isArray(raw) ? sortPresensiLatestFirst(raw) : [];
}

export function saveSalesPresensiRecord(
  record: SalesPresensiRecord,
): SalesPresensiRecord[] {
  const current = loadSalesPresensiRecords();
  const idx = current.findIndex((item) => item.id === record.id);
  const next =
    idx >= 0
      ? current.map((item) => (item.id === record.id ? record : item))
      : [record, ...current];
  const sorted = sortPresensiLatestFirst(next);
  writeJson(STORAGE_KEYS.presensi, sorted, 'presensi');
  return sorted;
}

export function deleteSalesPresensiRecord(id: string): SalesPresensiRecord[] {
  const next = loadSalesPresensiRecords().filter((item) => item.id !== id);
  writeJson(STORAGE_KEYS.presensi, next, 'presensi');
  return next;
}

// ---------------------------------------------------------------------------
// Rute Kunjungan Sales
// ---------------------------------------------------------------------------

export function sortSalesVisits(
  records: readonly SalesVisitRecord[],
): SalesVisitRecord[] {
  return [...records].sort((a, b) => {
    const dateDiff = b.jadwalTanggal.localeCompare(a.jadwalTanggal);
    if (dateDiff !== 0) return dateDiff;
    if (a.urutan !== b.urutan) return a.urutan - b.urutan;
    return a.jamRencana.localeCompare(b.jamRencana);
  });
}

export function loadSalesVisitRecords(): SalesVisitRecord[] {
  const raw = readJson<SalesVisitRecord[]>(STORAGE_KEYS.visits, []);
  return Array.isArray(raw) ? sortSalesVisits(raw) : [];
}

export function saveSalesVisitRecord(
  record: SalesVisitRecord,
): SalesVisitRecord[] {
  const current = loadSalesVisitRecords();
  const idx = current.findIndex((item) => item.id === record.id);
  const next =
    idx >= 0
      ? current.map((item) => (item.id === record.id ? record : item))
      : [record, ...current];
  const sorted = sortSalesVisits(next);
  writeJson(STORAGE_KEYS.visits, sorted, 'visits');
  return sorted;
}

export function replaceSalesVisitsForDate(
  userId: string,
  jadwalTanggal: string,
  orderedVisits: readonly SalesVisitRecord[],
): SalesVisitRecord[] {
  const current = loadSalesVisitRecords();
  const others = current.filter(
    (item) => !(item.userId === userId && item.jadwalTanggal === jadwalTanggal),
  );
  const sorted = sortSalesVisits([...others, ...orderedVisits]);
  writeJson(STORAGE_KEYS.visits, sorted, 'visits');
  return sorted;
}

export function deleteSalesVisitRecord(id: string): SalesVisitRecord[] {
  const next = loadSalesVisitRecords().filter((item) => item.id !== id);
  writeJson(STORAGE_KEYS.visits, next, 'visits');
  return next;
}

// ---------------------------------------------------------------------------
// Invoice Keuangan
// ---------------------------------------------------------------------------

export function sortInvoicesLatestFirst(
  records: readonly InvoiceRecord[],
): InvoiceRecord[] {
  return [...records].sort((a, b) => {
    const d = b.tanggalTerbit.localeCompare(a.tanggalTerbit);
    if (d !== 0) return d;
    return b.createdAtIso.localeCompare(a.createdAtIso);
  });
}

export function loadInvoiceRecords(): InvoiceRecord[] {
  const raw = readJson<InvoiceRecord[]>(STORAGE_KEYS.invoices, []);
  return Array.isArray(raw) ? sortInvoicesLatestFirst(raw) : [];
}

export function getInvoiceRecordById(id: string): InvoiceRecord | null {
  return loadInvoiceRecords().find((item) => item.id === id) ?? null;
}

export function saveInvoiceRecord(record: InvoiceRecord): InvoiceRecord[] {
  const current = loadInvoiceRecords();
  const idx = current.findIndex((item) => item.id === record.id);
  const next =
    idx >= 0
      ? current.map((item) => (item.id === record.id ? record : item))
      : [record, ...current];
  const sorted = sortInvoicesLatestFirst(next);
  writeJson(STORAGE_KEYS.invoices, sorted, 'invoices');
  return sorted;
}

export function deleteInvoiceRecord(id: string): InvoiceRecord[] {
  const next = loadInvoiceRecords().filter((item) => item.id !== id);
  writeJson(STORAGE_KEYS.invoices, next, 'invoices');
  return next;
}

// ---------------------------------------------------------------------------
// Saldo Awal Neraca (Balance Sheet)
// ---------------------------------------------------------------------------

export function loadBalanceSheetManualBalances(): BalanceSheetManualBalances {
  const fallback = createEmptyBalanceSheetManualBalances();
  const raw = readJson<Partial<BalanceSheetManualBalances>>(
    STORAGE_KEYS.balanceSheet,
    fallback,
  );
  return {
    ...fallback,
    ...raw,
    kasBankAwalRp: Number(raw.kasBankAwalRp) || 0,
    persediaanRp: Number(raw.persediaanRp) || 0,
    piutangLainRp: Number(raw.piutangLainRp) || 0,
    asetTetapRp: Number(raw.asetTetapRp) || 0,
    akumulasiPenyusutanRp: Number(raw.akumulasiPenyusutanRp) || 0,
    hutangUsahaRp: Number(raw.hutangUsahaRp) || 0,
    liabilitasJangkaPanjangRp: Number(raw.liabilitasJangkaPanjangRp) || 0,
    modalDisetorRp: Number(raw.modalDisetorRp) || 0,
    labaDitahanRp: Number(raw.labaDitahanRp) || 0,
  };
}

export function saveBalanceSheetManualBalances(
  balances: BalanceSheetManualBalances,
): BalanceSheetManualBalances {
  writeJson(STORAGE_KEYS.balanceSheet, balances, 'balanceSheet');
  return balances;
}

// ---------------------------------------------------------------------------
// Jejak GPS Rute Sales (Sales Route — hanya ditampilkan pada Portal Manajemen)
// ---------------------------------------------------------------------------

const MAX_GPS_TRAIL_POINTS = 1500;

export function loadSalesGpsPoints(): SalesGpsPointRecord[] {
  const raw = readJson<SalesGpsPointRecord[]>(STORAGE_KEYS.gpsTrail, []);
  if (!Array.isArray(raw)) return [];
  return [...raw].sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));
}

export function getLastSalesGpsPoint(
  userId: string,
  tanggalIso: string,
): SalesGpsPointRecord | null {
  const points = loadSalesGpsPoints().filter(
    (p) => p.userId === userId && p.tanggal === tanggalIso,
  );
  return points.length > 0 ? points[points.length - 1]! : null;
}

export function recordSalesGpsPoint(
  point: SalesGpsPointRecord,
): SalesGpsPointRecord[] {
  return saveSalesGpsPointsBatch([point]);
}

export function saveSalesGpsPointsBatch(
  points: readonly SalesGpsPointRecord[],
): SalesGpsPointRecord[] {
  const byId = new Map<string, SalesGpsPointRecord>();
  for (const existing of loadSalesGpsPoints()) {
    byId.set(existing.id, existing);
  }
  for (const pt of points) {
    const existing = byId.get(pt.id);
    // Pastikan waktu perekaman asli (timestampIso) tidak pernah tertimpa saat sync ulang
    byId.set(
      pt.id,
      existing
        ? {
            ...existing,
            ...pt,
            timestampIso: existing.timestampIso || pt.timestampIso,
            isOfflineQueued: Boolean(existing.isOfflineQueued || pt.isOfflineQueued),
            syncedAtIso: existing.syncedAtIso ?? pt.syncedAtIso,
          }
        : pt,
    );
  }
  const merged = Array.from(byId.values()).sort((a, b) =>
    a.timestampIso.localeCompare(b.timestampIso),
  );
  const trimmed =
    merged.length > MAX_GPS_TRAIL_POINTS
      ? merged.slice(merged.length - MAX_GPS_TRAIL_POINTS)
      : merged;
  writeJson(STORAGE_KEYS.gpsTrail, trimmed, 'gpsTrail');
  return trimmed;
}

const OFFLINE_GPS_QUEUE_KEY = 'gmg_sales_gps_offline_queue_v1';

export function loadOfflineGpsQueue(): SalesGpsPointRecord[] {
  const raw = readJson<SalesGpsPointRecord[]>(OFFLINE_GPS_QUEUE_KEY, []);
  if (!Array.isArray(raw)) return [];
  return [...raw].sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));
}

export function enqueueOfflineGpsPoint(point: SalesGpsPointRecord): SalesGpsPointRecord[] {
  const current = loadOfflineGpsQueue();
  const next = [...current.filter((item) => item.id !== point.id), point];
  const trimmed =
    next.length > MAX_GPS_TRAIL_POINTS
      ? next.slice(next.length - MAX_GPS_TRAIL_POINTS)
      : next;
  if (isBrowser()) {
    try {
      window.localStorage.setItem(OFFLINE_GPS_QUEUE_KEY, JSON.stringify(trimmed));
    } catch {
      // Abaikan jika penyimpanan lokal penuh
    }
  }
  return trimmed;
}

export function clearOfflineGpsQueue(idsToRemove?: ReadonlySet<string>): void {
  if (!isBrowser()) return;
  try {
    if (!idsToRemove) {
      window.localStorage.removeItem(OFFLINE_GPS_QUEUE_KEY);
      return;
    }
    const remaining = loadOfflineGpsQueue().filter((item) => !idsToRemove.has(item.id));
    if (remaining.length === 0) {
      window.localStorage.removeItem(OFFLINE_GPS_QUEUE_KEY);
    } else {
      window.localStorage.setItem(OFFLINE_GPS_QUEUE_KEY, JSON.stringify(remaining));
    }
  } catch {
    // Abaikan jika storage terkunci
  }
}

// ---------------------------------------------------------------------------
// Penjelasan Keterlambatan Perjalanan Sales
// ---------------------------------------------------------------------------

export function loadSalesDelayExplanations(): SalesDelayExplanationRecord[] {
  const raw = readJson<SalesDelayExplanationRecord[]>(STORAGE_KEYS.delayExplanations, []);
  if (!Array.isArray(raw)) return [];
  return [...raw].sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
}

export function saveSalesDelayExplanation(
  record: SalesDelayExplanationRecord,
): SalesDelayExplanationRecord[] {
  const current = loadSalesDelayExplanations();
  const next = [
    record,
    ...current.filter((item) => item.id !== record.id),
  ].sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
  writeJson(STORAGE_KEYS.delayExplanations, next, 'delayExplanations');
  return next;
}

export function deleteSalesDelayExplanation(id: string): SalesDelayExplanationRecord[] {
  const next = loadSalesDelayExplanations().filter((item) => item.id !== id);
  writeJson(STORAGE_KEYS.delayExplanations, next, 'delayExplanations');
  return next;
}

// ---------------------------------------------------------------------------
// Cakupan Wilayah & Area Kustom Tim Sales
// ---------------------------------------------------------------------------

export function loadSalesAreaCoverages(): SalesAreaCoverageRecord[] {
  const raw = readJson<SalesAreaCoverageRecord[]>(STORAGE_KEYS.salesAreas, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item.userId === 'string' && Array.isArray(item.areas))
    .map((item) => ({
      ...item,
      areas: normalizeSalesAreaList(item.areas),
    }));
}

export function saveSalesAreaCoverage(
  userId: string,
  areas: readonly string[],
  updatedByNama?: string,
): SalesAreaCoverageRecord[] {
  const cleanId = userId.trim();
  if (!cleanId) return loadSalesAreaCoverages();
  const normalized = normalizeSalesAreaList(areas);
  const current = loadSalesAreaCoverages().filter((item) => item.userId !== cleanId);
  const record: SalesAreaCoverageRecord = {
    userId: cleanId,
    areas: normalized,
    updatedAtIso: new Date().toISOString(),
    updatedByNama: updatedByNama?.trim() || undefined,
  };
  const next = [record, ...current];
  writeJson(STORAGE_KEYS.salesAreas, next, 'salesAreas');
  return next;
}

export function loadCustomSalesAreas(): CustomSalesAreaItem[] {
  const raw = readJson<CustomSalesAreaItem[]>(STORAGE_KEYS.customAreas, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item.label === 'string' && item.label.trim().length > 0)
    .sort((a, b) => a.label.localeCompare(b.label, 'id'));
}

export function addCustomSalesArea(input: {
  label: string;
  region: string;
}): CustomSalesAreaItem[] {
  const cleanLabel = input.label.trim().replace(/\s+/g, ' ');
  const cleanRegion = input.region.trim() || 'Lainnya';
  if (!cleanLabel) return loadCustomSalesAreas();
  const current = loadCustomSalesAreas();
  const exists = current.some(
    (item) => item.label.toLowerCase() === cleanLabel.toLowerCase(),
  );
  if (exists) return current;
  const record: CustomSalesAreaItem = {
    id: generatePortalEntityId('area'),
    label: cleanLabel,
    region: cleanRegion,
    createdAtIso: new Date().toISOString(),
  };
  const next = [...current, record].sort((a, b) =>
    a.label.localeCompare(b.label, 'id'),
  );
  writeJson(STORAGE_KEYS.customAreas, next, 'customAreas');
  return next;
}

export function deleteCustomSalesArea(id: string): CustomSalesAreaItem[] {
  const next = loadCustomSalesAreas().filter((item) => item.id !== id);
  writeJson(STORAGE_KEYS.customAreas, next, 'customAreas');
  return next;
}




