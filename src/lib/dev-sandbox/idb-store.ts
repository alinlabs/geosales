/**
 * Mesin IndexedDB lokal (`gmg_dev_sandbox_v1`) yang meniru 1:1 skema tabel D1 SQL
 * dari `public/code/test/*.json` untuk mode test developer.
 *
 * Fitur:
 * - Auto-seed seluruh 9 modul sinkronisasi + sales_presensi, sales_kunjungan,
 *   keuangan_invoice, dan keuangan_akun_neraca dari `/code/test/*.json`.
 * - Object store `media_blobs` menyimpan gambar/foto/dokumen asli sebagai Data URL
 *   base64 sehingga fitur kamera presensi, upload bukti keuangan, lampiran catatan,
 *   dan arsip G-Drive bekerja persisten antar reload.
 * - Tersedia `resetDevSandbox()` (juga diekspos ke `window.__GMG_DEV_SANDBOX__`).
 */

import { D1_SYNC_MODULES, type D1SyncModule } from '@/lib/cloudflare/d1-sync';
import {
  NATIONWIDE_BUDGET_OVERRIDES,
  NATIONWIDE_CATATAN_EXTRA,
  NATIONWIDE_GDRIVE_EXTRA,
  NATIONWIDE_INVOICES_EXTRA,
  NATIONWIDE_KEUANGAN_EXTRA,
  NATIONWIDE_KLIEN_EXTRA,
  NATIONWIDE_LAYANAN_EXTRA,
  NATIONWIDE_LEGALITAS_EXTRA,
  NATIONWIDE_MITRA_EXTRA,
  NATIONWIDE_PENCAPAIAN_EXTRA,
  NATIONWIDE_SALES_GPS_TRAIL,
  NATIONWIDE_SALES_KUNJUNGAN,
  NATIONWIDE_SALES_PRESENSI,
} from '@/lib/dev-sandbox/nationwide-enterprise-seed';
import {
  DEV_SANDBOX_DB_NAME,
  DEV_SANDBOX_DB_VERSION,
  DEV_SANDBOX_SEED_VERSION,
  getDevSandboxUser,
  isDevSandboxRuntimeAllowed,
} from '@/lib/dev-sandbox/sandbox-config';
import { getTodayWibDateIso } from '@/services/sales-logic';
import {
  DEFAULT_SALES_AREA_COVERAGES,
  normalizeSalesAreaList,
} from '@/services/sales-team-logic';
import {
  loadSalesAreaCoverages,
  loadSalesGpsPoints,
  loadSalesPresensiRecords,
  loadSalesVisitRecords,
  saveBalanceSheetManualBalances,
  saveInvoiceRecord,
  saveSalesAreaCoverage,
  saveSalesGpsPointsBatch,
  saveSalesPresensiRecord,
  saveSalesVisitRecord,
} from '@/services/portal-extensions-db';
import type {
  BalanceSheetManualBalances,
  InvoiceRecord,
  SalesGpsPointRecord,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';

const SEED_FILES: Record<D1SyncModule, { url: string; key: string }> = {
  pencapaian: { url: '/code/test/pencapaian.json', key: 'pencapaian' },
  keuangan: { url: '/code/test/keuangan.json', key: 'keuangan' },
  rencana_anggaran: { url: '/code/test/rencana-anggaran.json', key: 'rencana_anggaran' },
  catatan: { url: '/code/test/catatan.json', key: 'catatan' },
  dokumen_gdrive: { url: '/code/test/dokumen-gdrive.json', key: 'dokumen_gdrive' },
  legalitas: { url: '/code/test/legalitas.json', key: 'daftar_periksa_legalitas' },
  klien: { url: '/code/test/klien.json', key: 'klien' },
  layanan_pelanggan: { url: '/code/test/layanan-pelanggan.json', key: 'pelanggan_solusi' },
  mitra: { url: '/code/test/mitra.json', key: 'mitra' },
};

const EXTRA_STORES = [
  'sales_presensi',
  'sales_kunjungan',
  'keuangan_invoice',
  'keuangan_akun_neraca',
  'media_blobs',
  'meta',
] as const;

export interface SandboxMediaBlobRecord {
  id: string;
  ruang: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  createdAtIso: string;
}

export interface SandboxMetaStamp {
  id: string;
  versi: number;
  diperbaruiPada: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let seedPromise: Promise<void> | null = null;

function isIdbAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.indexedDB !== 'undefined' &&
    isDevSandboxRuntimeAllowed()
  );
}

function openSandboxDb(): Promise<IDBDatabase> {
  if (!isIdbAvailable()) {
    return Promise.reject(new Error('IndexedDB sandbox tidak tersedia.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DEV_SANDBOX_DB_NAME, DEV_SANDBOX_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const storeName of [...D1_SYNC_MODULES, ...EXTRA_STORES]) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Gagal membuka IndexedDB sandbox.'));
    };
  });
  return dbPromise;
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, storeName: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbPutMany(db: IDBDatabase, storeName: string, items: unknown[]): Promise<void> {
  if (items.length === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbDelete(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function fetchSeedArray(url: string, arrayKey: string): Promise<Record<string, unknown>[]> {
  try {
    const res = await window.fetch(url, { cache: 'no-store' });
    if (!res.ok) return [];
    const json = (await res.json()) as Record<string, unknown>;
    const rows = json?.[arrayKey];
    return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
  } catch {
    return [];
  }
}

const NATIONWIDE_MODULE_ADDITIONS: Partial<Record<D1SyncModule, Record<string, unknown>[]>> = {
  klien: NATIONWIDE_KLIEN_EXTRA,
  mitra: NATIONWIDE_MITRA_EXTRA,
  layanan_pelanggan: NATIONWIDE_LAYANAN_EXTRA,
  keuangan: NATIONWIDE_KEUANGAN_EXTRA,
  rencana_anggaran: NATIONWIDE_BUDGET_OVERRIDES,
  catatan: NATIONWIDE_CATATAN_EXTRA,
  pencapaian: NATIONWIDE_PENCAPAIAN_EXTRA,
  legalitas: NATIONWIDE_LEGALITAS_EXTRA,
  dokumen_gdrive: NATIONWIDE_GDRIVE_EXTRA,
};

const SEED_ANCHOR_DATE_ISO = '2026-12-25';

function computeDayDeltaFromAnchor(rawDateYmd: string): number {
  const m = rawDateYmd.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!m) return 0;
  const targetMs = Date.parse(`${m[1]}T00:00:00.000Z`);
  const anchorMs = Date.parse(`${SEED_ANCHOR_DATE_ISO}T00:00:00.000Z`);
  if (!Number.isFinite(targetMs) || !Number.isFinite(anchorMs)) return 0;
  return Math.round((targetMs - anchorMs) / 86_400_000);
}

function shiftYmdByDays(baseYmd: string, deltaDays: number): string {
  const baseMs = Date.parse(`${baseYmd}T00:00:00.000Z`);
  if (!Number.isFinite(baseMs) || deltaDays === 0) return baseYmd;
  const shifted = new Date(baseMs + deltaDays * 86_400_000);
  return shifted.toISOString().slice(0, 10);
}

function shiftDateStringRelativeToToday(
  rawDate: string | undefined,
  todayIso: string,
): string {
  if (!rawDate) return todayIso;
  const delta = computeDayDeltaFromAnchor(rawDate);
  return shiftYmdByDays(todayIso, delta);
}

function rewriteIsoDateToToday(rawIso: string | undefined, todayIso: string): string {
  if (!rawIso) return `${todayIso}T02:00:00.000Z`;
  const match = rawIso.match(/^(\d{4}-\d{2}-\d{2})T(.+)$/);
  if (!match) return `${todayIso}T02:00:00.000Z`;
  const targetYmd = shiftDateStringRelativeToToday(match[1], todayIso);
  return `${targetYmd}T${match[2]}`;
}

function mapSqlRowToPresensi(row: Record<string, unknown>, todayIso: string): SalesPresensiRecord {
  const rawTanggal = row.tanggal
    ? String(row.tanggal)
    : row.timestamp_iso
      ? String(row.timestamp_iso).slice(0, 10)
      : todayIso;
  const tanggalShifted = shiftDateStringRelativeToToday(rawTanggal, todayIso);
  const tsIso = rewriteIsoDateToToday(
    row.timestamp_iso ? String(row.timestamp_iso) : undefined,
    todayIso,
  );
  return {
    id: String(row.id ?? ''),
    userId: String(row.user_id ?? 'usr-temp-dev-sales'),
    userNama: String(row.user_nama ?? 'Sales Preview (Dev)'),
    userEmail: String(row.user_email ?? 'sales@geosales.my.id'),
    tipe: row.tipe === 'pulang' ? 'pulang' : 'masuk',
    tanggal: tanggalShifted,
    timestampIso: tsIso,
    latitude: Number(row.latitude ?? -6.29214),
    longitude: Number(row.longitude ?? 106.80912),
    accuracyMeters:
      row.accuracy_meters === null || row.accuracy_meters === undefined
        ? undefined
        : Number(row.accuracy_meters),
    alamatRingkas: String(row.alamat_ringkas ?? ''),
    statusKerja: (row.status_kerja as SalesPresensiRecord['statusKerja']) ?? 'kunjungan',
    fotoUrl: String(
      row.foto_url ?? 'https://placehold.co/640x480/dc0003/ffffff/png?text=Presensi+Sales',
    ),
    fotoFileId: row.foto_file_id ? String(row.foto_file_id) : undefined,
    fotoFileName: row.foto_file_name ? String(row.foto_file_name) : undefined,
    catatan: String(row.catatan ?? ''),
    createdAtIso: tsIso,
  };
}

function mapSqlRowToVisit(row: Record<string, unknown>, todayIso: string): SalesVisitRecord {
  const jadwalShifted = shiftDateStringRelativeToToday(
    row.jadwal_tanggal ? String(row.jadwal_tanggal) : undefined,
    todayIso,
  );
  const checkInIso = row.check_in_at_iso
    ? rewriteIsoDateToToday(String(row.check_in_at_iso), todayIso)
    : undefined;
  const checkOutIso = row.check_out_at_iso
    ? rewriteIsoDateToToday(String(row.check_out_at_iso), todayIso)
    : undefined;
  const updatedIso = row.updated_at_iso
    ? rewriteIsoDateToToday(String(row.updated_at_iso), todayIso)
    : new Date().toISOString();
  return {
    id: String(row.id ?? ''),
    userId: String(row.user_id ?? 'usr-temp-dev-sales'),
    userNama: String(row.user_nama ?? 'Sales Preview (Dev)'),
    klienId: row.klien_id ? String(row.klien_id) : undefined,
    klienNama: String(row.klien_nama ?? ''),
    alamat: String(row.alamat ?? ''),
    latitude:
      row.latitude === null || row.latitude === undefined ? undefined : Number(row.latitude),
    longitude:
      row.longitude === null || row.longitude === undefined ? undefined : Number(row.longitude),
    urutan: Number(row.urutan ?? 1),
    status: (row.status as SalesVisitRecord['status']) ?? 'direncanakan',
    jadwalTanggal: jadwalShifted,
    jamRencana: String(row.jam_rencana ?? '09:00'),
    checkInAtIso: checkInIso,
    checkInLatitude:
      row.check_in_latitude === null || row.check_in_latitude === undefined
        ? undefined
        : Number(row.check_in_latitude),
    checkInLongitude:
      row.check_in_longitude === null || row.check_in_longitude === undefined
        ? undefined
        : Number(row.check_in_longitude),
    checkOutAtIso: checkOutIso,
    hasilKunjungan: String(row.hasil_kunjungan ?? ''),
    fotoUrl: row.foto_url ? String(row.foto_url) : undefined,
    fotoFileId: row.foto_file_id ? String(row.foto_file_id) : undefined,
    createdAtIso: String(row.created_at_iso ?? new Date().toISOString()),
    updatedAtIso: updatedIso,
  };
}

function mapSqlRowToGpsPoint(
  row: Record<string, unknown>,
  todayIso: string,
): SalesGpsPointRecord {
  const sourceRaw = String(row.source ?? 'session');
  const source: SalesGpsPointRecord['source'] =
    sourceRaw === 'presensi' || sourceRaw === 'kunjungan' ? sourceRaw : 'session';
  const rawTanggal = row.tanggal
    ? String(row.tanggal)
    : row.timestamp_iso
      ? String(row.timestamp_iso).slice(0, 10)
      : todayIso;
  const tanggalShifted = shiftDateStringRelativeToToday(rawTanggal, todayIso);
  return {
    id: String(row.id ?? ''),
    userId: String(row.user_id ?? 'usr-temp-dev-sales'),
    userNama: String(row.user_nama ?? 'Sales Preview (Dev)'),
    tanggal: tanggalShifted,
    timestampIso: rewriteIsoDateToToday(
      row.timestamp_iso ? String(row.timestamp_iso) : undefined,
      todayIso,
    ),
    latitude: Number(row.latitude ?? -6.29214),
    longitude: Number(row.longitude ?? 106.80912),
    accuracyMeters:
      row.accuracy_meters === null || row.accuracy_meters === undefined
        ? undefined
        : Number(row.accuracy_meters),
    source,
    isOfflineQueued: Number(row.is_offline_queued ?? 0) === 1,
    syncedAtIso: row.synced_at_iso
      ? rewriteIsoDateToToday(String(row.synced_at_iso), todayIso)
      : undefined,
  };
}

function mapSqlRowToInvoice(row: Record<string, unknown>): InvoiceRecord {
  let items: InvoiceRecord['items'] = [];
  if (typeof row.items_json === 'string') {
    try {
      const parsed = JSON.parse(row.items_json);
      if (Array.isArray(parsed)) items = parsed as InvoiceRecord['items'];
    } catch {
      items = [];
    }
  }
  return {
    id: String(row.id ?? ''),
    nomorInvoice: String(row.nomor_invoice ?? ''),
    klienId: row.klien_id ? String(row.klien_id) : undefined,
    klienNama: String(row.klien_nama ?? ''),
    klienAlamat: String(row.klien_alamat ?? ''),
    klienKontak: String(row.klien_kontak ?? ''),
    divisi: (row.divisi as InvoiceRecord['divisi']) ?? 'korporat',
    tanggalTerbit: String(row.tanggal_terbit ?? getTodayWibDateIso()),
    jatuhTempo: String(row.jatuh_tempo ?? getTodayWibDateIso()),
    status: (row.status as InvoiceRecord['status']) ?? 'draft',
    items,
    diskonPersen: Number(row.diskon_persen ?? 0),
    ppnPersen: Number(row.ppn_persen ?? 11),
    catatan: String(row.catatan ?? ''),
    syaratPembayaran: String(row.syarat_pembayaran ?? ''),
    infoRekening: String(row.info_rekening ?? ''),
    dibayarAtIso: row.dibayar_at_iso ? String(row.dibayar_at_iso) : undefined,
    recordedByNama: String(row.recorded_by_nama ?? 'Admin Preview (Dev)'),
    createdAtIso: String(row.created_at_iso ?? new Date().toISOString()),
    updatedAtIso: String(row.updated_at_iso ?? new Date().toISOString()),
  };
}

async function seedPortalExtensionsFromRows(args: {
  presensiRows: Record<string, unknown>[];
  visitRows: Record<string, unknown>[];
  gpsTrailRows?: Record<string, unknown>[];
  invoiceRows: Record<string, unknown>[];
  neracaRows: Record<string, unknown>[];
  forceRefreshSamples?: boolean;
}): Promise<void> {
  const todayIso = getTodayWibDateIso();
  try {
    const existingPresensi = loadSalesPresensiRecords();
    const hasTodayPresensi = existingPresensi.some((p) => p.tanggal === todayIso);
    if (args.presensiRows.length > 0 && (args.forceRefreshSamples || !hasTodayPresensi)) {
      for (const row of args.presensiRows) {
        saveSalesPresensiRecord(mapSqlRowToPresensi(row, todayIso));
      }
    }
    const existingVisits = loadSalesVisitRecords();
    const hasTodayVisits = existingVisits.some((v) => v.jadwalTanggal === todayIso);
    if (args.visitRows.length > 0 && (args.forceRefreshSamples || !hasTodayVisits)) {
      for (const row of args.visitRows) {
        saveSalesVisitRecord(mapSqlRowToVisit(row, todayIso));
      }
    }
    const gpsRows = args.gpsTrailRows ?? [];
    const existingGps = loadSalesGpsPoints();
    const hasTodayGps = existingGps.some((g) => g.tanggal === todayIso);
    if (gpsRows.length > 0 && (args.forceRefreshSamples || !hasTodayGps)) {
      saveSalesGpsPointsBatch(gpsRows.map((row) => mapSqlRowToGpsPoint(row, todayIso)));
    }
    if (
      args.invoiceRows.length > 0 &&
      (args.forceRefreshSamples || !window.localStorage.getItem('gmg_keuangan_invoice_v1'))
    ) {
      for (const row of args.invoiceRows) {
        saveInvoiceRecord(mapSqlRowToInvoice(row));
      }
    }
    const existingAreas = loadSalesAreaCoverages();
    if (args.forceRefreshSamples || existingAreas.length === 0) {
      const coveredUserIds = new Set(existingAreas.map((c) => c.userId));
      for (const [uid, areas] of Object.entries(DEFAULT_SALES_AREA_COVERAGES)) {
        if (!coveredUserIds.has(uid)) {
          saveSalesAreaCoverage(
            uid,
            normalizeSalesAreaList(areas),
            'Sistem Nasional GMG',
          );
        }
      }
    }
    const r = args.neracaRows[0];
    if (r && !window.localStorage.getItem('gmg_keuangan_neraca_manual_v1')) {
      const balances: BalanceSheetManualBalances = {
        kasBankAwalRp: Number(r.kas_bank_awal_rp ?? 0),
        persediaanRp: Number(r.persediaan_rp ?? 0),
        piutangLainRp: Number(r.piutang_lain_rp ?? 0),
        asetTetapRp: Number(r.aset_tetap_rp ?? 0),
        akumulasiPenyusutanRp: Number(r.akumulasi_penyusutan_rp ?? 0),
        hutangUsahaRp: Number(r.hutang_usaha_rp ?? 0),
        liabilitasJangkaPanjangRp: Number(r.liabilitas_jangka_panjang_rp ?? 0),
        modalDisetorRp: Number(r.modal_disetor_rp ?? 0),
        labaDitahanRp: Number(r.laba_ditahan_rp ?? 0),
        updatedAtIso: String(r.updated_at_iso ?? new Date().toISOString()),
        updatedByNama: String(r.updated_by_nama ?? 'Admin Preview (Dev)'),
      };
      saveBalanceSheetManualBalances(balances);
    }
  } catch {
    // Abaikan jika localStorage penuh
  }
}

async function seedAllStores(db: IDBDatabase): Promise<void> {
  const nowIso = new Date().toISOString();
  await Promise.all(
    D1_SYNC_MODULES.map(async (modul) => {
      const spec = SEED_FILES[modul];
      const baseRows = await fetchSeedArray(spec.url, spec.key);
      const additions = NATIONWIDE_MODULE_ADDITIONS[modul] ?? [];
      const byId = new Map<string, Record<string, unknown>>();
      for (const r of baseRows) {
        const id = String(r.id ?? '');
        if (!id) continue;
        byId.set(id, {
          ...r,
          mitra_id: typeof r.mitra_id === 'string' && r.mitra_id ? r.mitra_id : 'mitra-gmg',
        });
      }
      for (const r of additions) {
        const id = String(r.id ?? '');
        if (!id) continue;
        byId.set(id, {
          ...r,
          mitra_id: typeof r.mitra_id === 'string' && r.mitra_id ? r.mitra_id : 'mitra-gmg',
        });
      }
      await idbPutMany(db, modul, Array.from(byId.values()));
      await idbPut(db, 'meta', {
        id: `ver:${modul}`,
        versi: 1,
        diperbaruiPada: nowIso,
      } satisfies SandboxMetaStamp);
    }),
  );

  const [basePresensiRows, baseVisitRows, baseGpsTrailRows, baseInvoiceRows, neracaRows] =
    await Promise.all([
      fetchSeedArray('/code/test/sales-presensi.json', 'sales_presensi'),
      fetchSeedArray('/code/test/sales-kunjungan.json', 'sales_kunjungan'),
      fetchSeedArray('/code/test/sales-gps-trail.json', 'sales_gps_trail'),
      fetchSeedArray('/code/test/keuangan-invoice.json', 'keuangan_invoice'),
      fetchSeedArray('/code/test/keuangan-akun-neraca.json', 'keuangan_akun_neraca'),
    ]);

  const presensiRows = [...basePresensiRows, ...NATIONWIDE_SALES_PRESENSI];
  const visitRows = [...baseVisitRows, ...NATIONWIDE_SALES_KUNJUNGAN];
  const gpsTrailRows = [...baseGpsTrailRows, ...NATIONWIDE_SALES_GPS_TRAIL];
  const invoiceRows = [...baseInvoiceRows, ...NATIONWIDE_INVOICES_EXTRA];

  await Promise.all([
    idbPutMany(db, 'sales_presensi', presensiRows),
    idbPutMany(db, 'sales_kunjungan', visitRows),
    idbPutMany(db, 'keuangan_invoice', invoiceRows),
    idbPutMany(db, 'keuangan_akun_neraca', neracaRows),
  ]);

  await seedPortalExtensionsFromRows({
    presensiRows,
    visitRows,
    gpsTrailRows,
    invoiceRows,
    neracaRows,
    forceRefreshSamples: true,
  });

  await idbPut(db, 'meta', {
    id: 'seed_version',
    versi: 1,
    diperbaruiPada: DEV_SANDBOX_SEED_VERSION,
  } satisfies SandboxMetaStamp);
}

export async function ensureDevSandboxSeeded(): Promise<IDBDatabase> {
  const db = await openSandboxDb();
  if (seedPromise) {
    await seedPromise;
    return db;
  }
  seedPromise = (async () => {
    const marker = await idbGet<SandboxMetaStamp>(db, 'meta', 'seed_version');
    if (marker?.diperbaruiPada === DEV_SANDBOX_SEED_VERSION) {
      // Pastikan portal extensions tetap terisi untuk hari ini jika localStorage kosong / beda hari
      const todayIso = getTodayWibDateIso();
      const needsGpsToday = !loadSalesGpsPoints().some((g) => g.tanggal === todayIso);
      const [presensiRows, visitRows, invoiceRows, neracaRows, baseGpsTrailRows] = await Promise.all([
        idbGetAll<Record<string, unknown>>(db, 'sales_presensi'),
        idbGetAll<Record<string, unknown>>(db, 'sales_kunjungan'),
        idbGetAll<Record<string, unknown>>(db, 'keuangan_invoice'),
        idbGetAll<Record<string, unknown>>(db, 'keuangan_akun_neraca'),
        needsGpsToday
          ? fetchSeedArray('/code/test/sales-gps-trail.json', 'sales_gps_trail')
          : Promise.resolve([]),
      ]);
      const gpsTrailRows = needsGpsToday
        ? [...baseGpsTrailRows, ...NATIONWIDE_SALES_GPS_TRAIL]
        : [];
      await seedPortalExtensionsFromRows({
        presensiRows,
        visitRows,
        gpsTrailRows,
        invoiceRows,
        neracaRows,
      });
      return;
    }
    await seedAllStores(db);
  })().finally(() => {
    seedPromise = null;
  });

  await seedPromise;
  return db;
}

export async function getSandboxModuleRows(
  modul: D1SyncModule,
  mitraId?: string,
): Promise<Record<string, unknown>[]> {
  const db = await ensureDevSandboxSeeded();
  const rows = await idbGetAll<Record<string, unknown>>(db, modul);
  const activeMitra = mitraId || getDevSandboxUser()?.mitraId || 'mitra-gmg';
  return rows.filter((r) => !r.mitra_id || r.mitra_id === activeMitra);
}

export async function upsertSandboxModuleRow(
  modul: D1SyncModule,
  id: string,
  data: Record<string, unknown>,
): Promise<{ ok: true; versi: string; diperbarui_pada: string; jumlah: number }> {
  const db = await ensureDevSandboxSeeded();
  const nowIso = new Date().toISOString();
  const activeMitra = getDevSandboxUser()?.mitraId || 'mitra-gmg';
  const existing = await idbGet<Record<string, unknown>>(db, modul, id);
  const merged: Record<string, unknown> = {
    ...(existing ?? {}),
    ...data,
    id,
    mitra_id:
      typeof data.mitra_id === 'string' && data.mitra_id
        ? data.mitra_id
        : activeMitra,
    diperbarui_pada: nowIso,
  };
  await idbPut(db, modul, merged);

  const prevMeta = await idbGet<SandboxMetaStamp>(db, 'meta', `ver:${modul}`);
  const nextVer = (prevMeta?.versi ?? 0) + 1;
  await idbPut(db, 'meta', {
    id: `ver:${modul}`,
    versi: nextVer,
    diperbaruiPada: nowIso,
  } satisfies SandboxMetaStamp);

  const all = await getSandboxModuleRows(modul, activeMitra);
  return {
    ok: true,
    versi: String(nextVer),
    diperbarui_pada: nowIso,
    jumlah: all.length,
  };
}

export async function deleteSandboxModuleRow(
  modul: D1SyncModule,
  id: string,
): Promise<{ ok: true; versi: string; diperbarui_pada: string; jumlah: number }> {
  const db = await ensureDevSandboxSeeded();
  const nowIso = new Date().toISOString();
  const activeMitra = getDevSandboxUser()?.mitraId || 'mitra-gmg';
  await idbDelete(db, modul, id);

  const prevMeta = await idbGet<SandboxMetaStamp>(db, 'meta', `ver:${modul}`);
  const nextVer = (prevMeta?.versi ?? 0) + 1;
  await idbPut(db, 'meta', {
    id: `ver:${modul}`,
    versi: nextVer,
    diperbaruiPada: nowIso,
  } satisfies SandboxMetaStamp);

  const all = await getSandboxModuleRows(modul, activeMitra);
  return {
    ok: true,
    versi: String(nextVer),
    diperbarui_pada: nowIso,
    jumlah: all.length,
  };
}

export async function getSandboxVersionMap(): Promise<
  Record<string, { versi: string; diperbarui_pada: string; jumlah: number }>
> {
  const db = await ensureDevSandboxSeeded();
  const activeMitra = getDevSandboxUser()?.mitraId || 'mitra-gmg';
  const result: Record<string, { versi: string; diperbarui_pada: string; jumlah: number }> = {};
  for (const modul of D1_SYNC_MODULES) {
    const meta = await idbGet<SandboxMetaStamp>(db, 'meta', `ver:${modul}`);
    const rows = await idbGetAll<Record<string, unknown>>(db, modul);
    const count = rows.filter((r) => !r.mitra_id || r.mitra_id === activeMitra).length;
    result[modul] = {
      versi: String(meta?.versi ?? 1),
      diperbarui_pada: meta?.diperbaruiPada ?? new Date().toISOString(),
      jumlah: count,
    };
  }
  return result;
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas gambar.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

export async function saveSandboxMediaFile(args: {
  ruang: string;
  file: Blob;
  fileName: string;
  mimeType: string;
}): Promise<SandboxMediaBlobRecord> {
  const db = await ensureDevSandboxSeeded();
  const dataUrl = await fileToDataUrl(args.file);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const record: SandboxMediaBlobRecord = {
    id: `idb-${args.ruang}-${Date.now().toString(36)}-${rand}`,
    ruang: args.ruang,
    fileName: args.fileName,
    mimeType: args.mimeType || args.file.type || 'image/png',
    sizeBytes: args.file.size,
    dataUrl,
    createdAtIso: new Date().toISOString(),
  };
  await idbPut(db, 'media_blobs', record);
  return record;
}

export async function listSandboxMediaFiles(ruang?: string): Promise<SandboxMediaBlobRecord[]> {
  const db = await ensureDevSandboxSeeded();
  const all = await idbGetAll<SandboxMediaBlobRecord>(db, 'media_blobs');
  const filtered = ruang ? all.filter((m) => m.ruang === ruang) : all;
  return filtered.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export async function getSandboxMediaFile(
  fileId: string,
): Promise<SandboxMediaBlobRecord | undefined> {
  const db = await ensureDevSandboxSeeded();
  return idbGet<SandboxMediaBlobRecord>(db, 'media_blobs', fileId);
}

export async function deleteSandboxMediaFile(fileId: string): Promise<void> {
  const db = await ensureDevSandboxSeeded();
  await idbDelete(db, 'media_blobs', fileId);
}

export async function resetDevSandbox(): Promise<void> {
  const db = await openSandboxDb();
  for (const storeName of [...D1_SYNC_MODULES, ...EXTRA_STORES]) {
    await idbClear(db, storeName);
  }
  try {
    window.localStorage.removeItem('gmg_sales_presensi_v1');
    window.localStorage.removeItem('gmg_sales_kunjungan_v1');
    window.localStorage.removeItem('gmg_sales_gps_trail_v1');
    window.localStorage.removeItem('gmg_keuangan_invoice_v1');
    window.localStorage.removeItem('gmg_keuangan_neraca_manual_v1');
    window.localStorage.removeItem('gmg_sales_area_coverage_v1');
    window.localStorage.removeItem('gmg_custom_sales_areas_v1');
  } catch {
    // Abaikan jika storage terkunci
  }
  await seedAllStores(db);
}

// Ekspos helper konsol/debug untuk tester developer tanpa menambah UI berlebih
if (typeof window !== 'undefined' && isDevSandboxRuntimeAllowed()) {
  (window as unknown as Record<string, unknown>).__GMG_DEV_SANDBOX__ = {
    reset: resetDevSandbox,
    ensureSeeded: ensureDevSandboxSeeded,
    getVersionMap: getSandboxVersionMap,
    listMedia: listSandboxMediaFiles,
  };
}
