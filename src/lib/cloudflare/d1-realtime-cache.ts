/**
 * Cache memori sementara (temporary cache) + koordinator realtime berbasis Cloudflare D1 SQL.
 *
 * Prinsip arsitektur:
 * - Sumber kebenaran tunggal (Single Source of Truth) adalah Cloudflare D1 SQL melalui `/api/admin/d1-sync`.
 * - Tidak menggunakan IndexedDB permanen, localStorage data bisnis, atau seed JSON/array lokal.
 * - Data hasil load SQL disimpan sementara di memori (RAM browser) dengan TTL singkat (15 detik)
 *   agar perpindahan halaman instan (stale-while-revalidate).
 * - Setiap mutasi SQL (POST/PUT/PATCH/DELETE) langsung menulis ke D1 SQL, memperbarui versi & cache
 *   sementara, memberi tahu seluruh komponen aktif (in-tab) & tab lain (BroadcastChannel), lalu
 *   menjadwalkan revalidasi ringan agar data server selalu mutakhir.
 * - Polling versi ringan (`GET /api/admin/d1-sync?versi=1`) berjalan berkala saat tab aktif & online
 *   serta saat fokus/visibility kembali, dan hanya menarik modul yang versinya berubah.
 */

import { useEffect, useState } from 'react';
import {
  D1_SYNC_MODULES,
  d1SmartSync,
  type D1SyncModule,
  type D1VersionMap,
} from '@/lib/cloudflare/d1-sync';
import {
  budgetPlanToSqlRow,
  filingDocToSqlRow,
  financeEntryToSqlRow,
  geoMarketingPinToSqlRow,
  legalChecklistToSqlRow,
  milestoneToSqlRow,
  noteToSqlRow,
  pelangganToSqlRow,
  principalToSqlRow,
  sqlRowToBudgetPlan,
  sqlRowToFilingDoc,
  sqlRowToFinanceEntry,
  sqlRowToGeoMarketingPin,
  sqlRowToLegalChecklist,
  sqlRowToMilestone,
  sqlRowToNote,
  sqlRowToPelanggan,
  sqlRowToPrincipal,
} from '@/lib/cloudflare/d1-sql-mapper';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import { logDiagError, logDiagWarn } from '@/lib/utilitas/dev-logger';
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

export const TEMP_CACHE_TTL_MS = 15_000;
export const REALTIME_POLL_INTERVAL_MS = 20_000;

export interface SqlCacheEntry<T = Record<string, unknown>> {
  modul: D1SyncModule;
  data: T[];
  fetchedAtMs: number;
  versi: string | null;
  etag: string | null;
  jumlah: number;
}

export interface SqlMutationResult {
  ok: boolean;
  message?: string;
  versi?: string | null;
  diperbaruiPada?: string;
}

export type SqlModuleDataMap = {
  pencapaian: MilestoneChecklistItem[];
  keuangan: LeanFinanceEntry[];
  rencana_anggaran: BudgetPlanRow[];
  catatan: CatatanUmumRecord[];
  dokumen_gdrive: DokumenFilingRecord[];
  legalitas: BlueprintLegalChecklistItem[];
  klien: GeoMarketingPin[];
  layanan_pelanggan: PelangganRecord[];
  mitra: PrincipalRecord[];
};

const ROW_FROM_SQL: {
  [K in D1SyncModule]: (row: Record<string, unknown>) => SqlModuleDataMap[K][number];
} = {
  pencapaian: sqlRowToMilestone,
  keuangan: sqlRowToFinanceEntry,
  rencana_anggaran: sqlRowToBudgetPlan,
  catatan: sqlRowToNote,
  dokumen_gdrive: sqlRowToFilingDoc,
  legalitas: sqlRowToLegalChecklist,
  klien: sqlRowToGeoMarketingPin,
  layanan_pelanggan: sqlRowToPelanggan,
  mitra: sqlRowToPrincipal,
};

const ROW_TO_SQL: {
  [K in D1SyncModule]: (record: SqlModuleDataMap[K][number]) => Record<string, unknown>;
} = {
  pencapaian: milestoneToSqlRow,
  keuangan: financeEntryToSqlRow,
  rencana_anggaran: budgetPlanToSqlRow,
  catatan: noteToSqlRow,
  dokumen_gdrive: filingDocToSqlRow,
  legalitas: legalChecklistToSqlRow,
  klien: geoMarketingPinToSqlRow,
  layanan_pelanggan: pelangganToSqlRow,
  mitra: principalToSqlRow,
};

type CacheListener = (modul: D1SyncModule) => void;

const SYNC_BC_NAME = 'gmg_d1_realtime_cache_v1';

class D1RealtimeCacheStore {
  private readonly cache = new Map<D1SyncModule, SqlCacheEntry<unknown>>();
  private readonly listeners = new Set<CacheListener>();
  private readonly inFlightLoads = new Map<D1SyncModule, Promise<unknown[]>>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleBound = false;
  private bc: BroadcastChannel | null = null;
  private lastKnownJumlah = new Map<D1SyncModule, number>();

  private ensureInit() {
    if (typeof window === 'undefined') return;
    if (!this.bc && typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(SYNC_BC_NAME);
        this.bc.onmessage = (ev) => {
          const msg = ev.data as { modul?: D1SyncModule; versi?: string | null } | null;
          if (!msg?.modul || !(D1_SYNC_MODULES as readonly string[]).includes(msg.modul)) {
            return;
          }
          // Tab lain baru saja menulis ke SQL -> invalidasi & refresh jika ada subscriber aktif
          this.invalidateModule(msg.modul, false);
          if (this.listeners.size > 0) {
            void this.loadModule(msg.modul, { force: true })
              .then(() => {
                this.notify(msg.modul!);
              })
              .catch(() => {});
          }
        };
      } catch {
        this.bc = null;
      }
    }

    if (!this.lifecycleBound) {
      this.lifecycleBound = true;
      const revalidate = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        void this.checkAndRefreshStale().catch(() => {});
      };
      window.addEventListener('focus', revalidate);
      window.addEventListener('online', revalidate);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            revalidate();
          }
        });
      }

      // Dengarkan event dari d1SmartSync jika ada
      d1SmartSync.subscribe((ev) => {
        if (ev.type === 'versions_checked' && ev.staleModules.length > 0) {
          void this.refreshModulesFromVersions(ev.staleModules, ev.versions).catch(() => {});
        } else if (ev.type === 'module_updated' && ev.source === 'tab') {
          this.invalidateModule(ev.modul, false);
          void this.loadModule(ev.modul, { force: true })
            .then(() => {
              this.notify(ev.modul);
            })
            .catch(() => {});
        }
      });
    }

    this.ensurePolling();
  }

  private ensurePolling() {
    if (typeof window === 'undefined') return;
    if (this.pollTimer || this.listeners.size === 0) return;
    this.pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void this.checkAndRefreshStale().catch(() => {});
    }, REALTIME_POLL_INTERVAL_MS);
  }

  private stopPollingIfIdle() {
    if (this.listeners.size === 0 && this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  subscribe(listener: CacheListener): () => void {
    this.ensureInit();
    this.listeners.add(listener);
    this.ensurePolling();
    return () => {
      this.listeners.delete(listener);
      this.stopPollingIfIdle();
    };
  }

  private notify(modul: D1SyncModule) {
    for (const listener of this.listeners) {
      try {
        listener(modul);
      } catch {
        // Jangan biarkan error subscriber mengganggu sinkronisasi
      }
    }
  }

  private broadcast(modul: D1SyncModule, versi: string | null) {
    if (!this.bc) return;
    try {
      this.bc.postMessage({ modul, versi });
    } catch {
      // Abaikan kegagalan broadcast antar-tab
    }
  }

  getCachedSnapshot<K extends D1SyncModule>(modul: K): SqlModuleDataMap[K] | null {
    const entry = this.cache.get(modul);
    if (!entry) return null;
    return entry.data as SqlModuleDataMap[K];
  }

  isFresh(modul: D1SyncModule, ttlMs = TEMP_CACHE_TTL_MS): boolean {
    const entry = this.cache.get(modul);
    if (!entry) return false;
    return Date.now() - entry.fetchedAtMs < ttlMs;
  }

  invalidateModule(modul: D1SyncModule, notifySubscribers = true) {
    const prev = this.cache.get(modul);
    if (prev) {
      this.cache.set(modul, {
        ...prev,
        fetchedAtMs: 0,
        etag: null,
      });
    }
    d1SmartSync.updateModuleMeta(modul, { etag: null, lastCheckedAtMs: 0 }, false);
    if (notifySubscribers) {
      this.notify(modul);
    }
  }

  clearAll() {
    this.cache.clear();
    this.lastKnownJumlah.clear();
    for (const modul of D1_SYNC_MODULES) {
      d1SmartSync.updateModuleMeta(
        modul,
        { etag: null, versi: null, lastSyncedAtIso: null, lastCheckedAtMs: 0 },
        false,
      );
    }
  }

  private async refreshModulesFromVersions(
    staleModules: readonly D1SyncModule[],
    versions: D1VersionMap,
  ) {
    for (const modul of staleModules) {
      // Hanya tarik ulang modul yang sudah pernah dimuat atau sedang di-cache
      if (!this.cache.has(modul) && this.listeners.size === 0) continue;
      const remoteCount = versions[modul]?.jumlah ?? -1;
      const localCount = this.lastKnownJumlah.get(modul) ?? -1;
      // Jika jumlah baris berkurang (ada DELETE di SQL), wajib full GET agar data terhapus ikut hilang
      const forceFull = remoteCount >= 0 && localCount >= 0 && remoteCount < localCount;
      await this.loadModule(modul, { force: true, skipDelta: forceFull });
      this.notify(modul);
    }
  }

  async checkAndRefreshStale(modules?: readonly D1SyncModule[]): Promise<void> {
    if (typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const targetModules = modules ?? [...this.cache.keys()];
    if (targetModules.length === 0) return;
    const result = await d1SmartSync.checkVersions({
      modules: targetModules,
      force: false,
      minIntervalMs: 12_000,
    });
    if (result.skipped || result.staleModules.length === 0) return;
    await this.refreshModulesFromVersions(result.staleModules, result.versions);
  }

  /**
   * Memuat data 1 modul eksklusif dari Cloudflare D1 SQL.
   * Jika cache sementara masih segar (< ttlMs) dan tidak `force`, langsung mengembalikan cache memori.
   * Jika `useCacheWhileRevalidate` tidak `force`, mengembalikan data segar dari Worker D1.
   */
  async loadModule<K extends D1SyncModule>(
    modul: K,
    options?: { force?: boolean; ttlMs?: number; skipDelta?: boolean },
  ): Promise<SqlModuleDataMap[K]> {
    if (typeof window === 'undefined') {
      return [] as SqlModuleDataMap[K];
    }
    this.ensureInit();

    const ttlMs = options?.ttlMs ?? TEMP_CACHE_TTL_MS;
    const existingEntry = this.cache.get(modul);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return existingEntry
        ? (existingEntry.data as SqlModuleDataMap[K])
        : ([] as SqlModuleDataMap[K]);
    }
    if (!options?.force && existingEntry && Date.now() - existingEntry.fetchedAtMs < ttlMs) {
      return existingEntry.data as SqlModuleDataMap[K];
    }

    const inFlight = this.inFlightLoads.get(modul);
    if (inFlight && !options?.force) {
      return inFlight as Promise<SqlModuleDataMap[K]>;
    }

    const task = (async (): Promise<SqlModuleDataMap[K]> => {
      const mapper = ROW_FROM_SQL[modul] as (row: Record<string, unknown>) => unknown;
      try {
        const res = await d1SmartSync.fetchModule<Record<string, unknown>>(modul, {
          force: Boolean(options?.force || options?.skipDelta),
          useDelta: false,
        });

        if (res.notModified && existingEntry) {
          this.cache.set(modul, {
            ...existingEntry,
            fetchedAtMs: Date.now(),
          });
          return existingEntry.data as SqlModuleDataMap[K];
        }

        if (!res.ok) {
          logDiagWarn({
            scope: 'd1-realtime-cache',
            event: 'load_module_failed',
            meta: { modul, hadCache: Boolean(existingEntry) },
          });
          // Kembalikan cache sementara terakhir bila request gagal sesaat, atau array kosong (bukan seed!)
          return existingEntry ? (existingEntry.data as SqlModuleDataMap[K]) : ([] as SqlModuleDataMap[K]);
        }

        const mapped = res.data.map((row) => mapper(row)) as SqlModuleDataMap[K];
        this.lastKnownJumlah.set(modul, mapped.length);
        this.cache.set(modul, {
          modul,
          data: mapped,
          fetchedAtMs: Date.now(),
          versi: res.versi,
          etag: res.etag,
          jumlah: mapped.length,
        });
        return mapped;
      } catch (err) {
        logDiagError({
          scope: 'd1-realtime-cache',
          event: 'load_module_error',
          message: err instanceof Error ? err.message : String(err),
          meta: { modul },
        });
        return existingEntry ? (existingEntry.data as SqlModuleDataMap[K]) : ([] as SqlModuleDataMap[K]);
      } finally {
        this.inFlightLoads.delete(modul);
      }
    })();

    this.inFlightLoads.set(modul, task);
    return task;
  }

  /**
   * Menulis (UPSERT) satu record langsung ke Cloudflare D1 SQL via `/api/admin/d1-sync`.
   * Setelah sukses: memperbarui cache sementara, menaikkan versi, broadcast ke tab lain,
   * dan memicu notifikasi subscriber agar UI realtime langsung mutakhir.
   */
  async upsertRecord<K extends D1SyncModule>(
    modul: K,
    record: SqlModuleDataMap[K][number] & { id: string },
  ): Promise<SqlMutationResult> {
    if (typeof window === 'undefined') {
      return { ok: false, message: 'Mutasi SQL hanya tersedia di sesi browser aktif.' };
    }
    this.ensureInit();

    const serializer = ROW_TO_SQL[modul] as (item: unknown) => Record<string, unknown>;
    const payload = serializer(record);

    try {
      const res = await adminFetch('/api/admin/d1-sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          operasi: [
            {
              modul,
              aksi: 'upsert',
              id: record.id,
              data: payload,
            },
          ],
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        pesan?: string;
        message?: string;
        hasil?: Array<{ ok?: boolean; pesan?: string; diperbarui_pada?: string }>;
        versi?: Record<string, { versi?: string | number; jumlah?: number; diperbarui_terakhir?: string }>;
      } | null;

      const firstErr = body?.hasil?.find((h) => h && h.ok === false);
      if (!res.ok || !body?.ok || firstErr) {
        const msg =
          firstErr?.pesan ||
          body?.pesan ||
          body?.message ||
          `Gagal menyimpan data ke SQL D1 (HTTP ${res.status}).`;
        logDiagError({
          scope: 'd1-realtime-cache',
          event: 'upsert_failed',
          status: res.status,
          message: msg,
          meta: { modul, id: record.id },
        });
        return { ok: false, message: msg };
      }

      const verStamp = body.versi?.[modul];
      const nextVersi = verStamp?.versi !== undefined ? String(verStamp.versi) : null;
      const updatedIso =
        body.hasil?.[0]?.diperbarui_pada ||
        verStamp?.diperbarui_terakhir ||
        new Date().toISOString();

      // Optimistic patch ke cache sementara agar langsung tampil, lalu revalidasi background
      const existing = this.cache.get(modul);
      if (existing) {
        const arr = [...(existing.data as Array<{ id: string }>)];
        const idx = arr.findIndex((item) => item.id === record.id);
        if (idx >= 0) {
          arr[idx] = record;
        } else {
          arr.unshift(record);
        }
        this.lastKnownJumlah.set(modul, verStamp?.jumlah ?? arr.length);
        this.cache.set(modul, {
          ...existing,
          data: arr,
          fetchedAtMs: 0, // Pastikan fetch berikutnya tetap memverifikasi ke server
          versi: nextVersi ?? existing.versi,
          etag: null,
          jumlah: verStamp?.jumlah ?? arr.length,
        });
      }

      d1SmartSync.updateModuleMeta(
        modul,
        {
          versi: nextVersi,
          etag: null,
          lastSyncedAtIso: updatedIso,
          lastCheckedAtMs: 0,
        },
        false,
      );

      this.broadcast(modul, nextVersi);
      this.notify(modul);

      // Revalidasi ringan di latar belakang agar seluruh field turunan server benar-benar akurat
      void this.loadModule(modul, { force: true })
        .then(() => {
          this.notify(modul);
        })
        .catch(() => {});

      return { ok: true, versi: nextVersi, diperbaruiPada: updatedIso };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal terhubung ke Cloudflare D1 SQL.';
      logDiagError({
        scope: 'd1-realtime-cache',
        event: 'upsert_network_error',
        message: msg,
        meta: { modul, id: record.id },
      });
      return { ok: false, message: msg };
    }
  }

  /**
   * Menghapus satu record langsung dari Cloudflare D1 SQL via `/api/admin/d1-sync`.
   */
  async deleteRecord(modul: D1SyncModule, id: string): Promise<SqlMutationResult> {
    if (typeof window === 'undefined') {
      return { ok: false, message: 'Operasi hapus SQL hanya tersedia di browser aktif.' };
    }
    this.ensureInit();

    try {
      const res = await adminFetch('/api/admin/d1-sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          operasi: [
            {
              modul,
              aksi: 'hapus',
              id,
            },
          ],
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        pesan?: string;
        message?: string;
        hasil?: Array<{ ok?: boolean; pesan?: string }>;
        versi?: Record<string, { versi?: string | number; jumlah?: number }>;
      } | null;

      const firstErr = body?.hasil?.find((h) => h && h.ok === false);
      if (!res.ok || !body?.ok || firstErr) {
        const msg =
          firstErr?.pesan ||
          body?.pesan ||
          body?.message ||
          `Gagal menghapus data dari SQL D1 (HTTP ${res.status}).`;
        logDiagError({
          scope: 'd1-realtime-cache',
          event: 'delete_failed',
          status: res.status,
          message: msg,
          meta: { modul, id },
        });
        return { ok: false, message: msg };
      }

      const verStamp = body.versi?.[modul];
      const nextVersi = verStamp?.versi !== undefined ? String(verStamp.versi) : null;

      const existing = this.cache.get(modul);
      if (existing) {
        const filtered = (existing.data as Array<{ id: string }>).filter(
          (item) => item.id !== id,
        );
        this.lastKnownJumlah.set(modul, verStamp?.jumlah ?? filtered.length);
        this.cache.set(modul, {
          ...existing,
          data: filtered,
          fetchedAtMs: 0,
          versi: nextVersi ?? existing.versi,
          etag: null,
          jumlah: verStamp?.jumlah ?? filtered.length,
        });
      }

      d1SmartSync.updateModuleMeta(
        modul,
        {
          versi: nextVersi,
          etag: null,
          lastCheckedAtMs: 0,
        },
        false,
      );

      this.broadcast(modul, nextVersi);
      this.notify(modul);

      void this.loadModule(modul, { force: true, skipDelta: true })
        .then(() => {
          this.notify(modul);
        })
        .catch(() => {});

      return { ok: true, versi: nextVersi };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal terhubung ke Cloudflare D1 SQL.';
      logDiagError({
        scope: 'd1-realtime-cache',
        event: 'delete_network_error',
        message: msg,
        meta: { modul, id },
      });
      return { ok: false, message: msg };
    }
  }
}

export const d1RealtimeCache = new D1RealtimeCacheStore();

/**
 * React hook untuk mendengarkan pembaruan realtime satu atau beberapa modul SQL.
 * Memicu callback `onUpdate` setiap kali modul berubah akibat mutasi lokal, tab lain,
 * atau polling versi berkala dari Cloudflare D1 SQL.
 */
export function useSqlRealtimeSubscription(
  modules: readonly D1SyncModule[],
  onUpdate: (modul: D1SyncModule) => void,
) {
  const key = modules.join(',');
  useEffect(() => {
    const allowed = new Set<D1SyncModule>(
      key.split(',').filter(Boolean) as D1SyncModule[],
    );
    const unsub = d1RealtimeCache.subscribe((modul) => {
      if (allowed.has(modul)) {
        onUpdate(modul);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * Hook ringan untuk memuat 1 modul SQL dengan cache sementara + revalidasi realtime otomatis.
 */
export function useSqlModule<K extends D1SyncModule>(
  modul: K,
): {
  data: SqlModuleDataMap[K];
  isLoading: boolean;
  refresh: (force?: boolean) => Promise<SqlModuleDataMap[K]>;
} {
  const [data, setData] = useState<SqlModuleDataMap[K]>(
    () => d1RealtimeCache.getCachedSnapshot(modul) ?? ([] as SqlModuleDataMap[K]),
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    () => !d1RealtimeCache.getCachedSnapshot(modul),
  );

  const refresh = async (force = false) => {
    const next = await d1RealtimeCache.loadModule(modul, { force });
    setData(next);
    setIsLoading(false);
    return next;
  };

  useEffect(() => {
    let active = true;
    const cached = d1RealtimeCache.getCachedSnapshot(modul);
    if (cached) {
      setData(cached);
      setIsLoading(false);
    }
    void d1RealtimeCache
      .loadModule(modul, { force: !d1RealtimeCache.isFresh(modul) })
      .then((next) => {
        if (active) {
          setData(next);
          setIsLoading(false);
        }
      });

    const unsub = d1RealtimeCache.subscribe((updated) => {
      if (updated === modul && active) {
        const snap = d1RealtimeCache.getCachedSnapshot(modul);
        if (snap) {
          setData(snap);
          setIsLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [modul]);

  return { data, isLoading, refresh };
}
