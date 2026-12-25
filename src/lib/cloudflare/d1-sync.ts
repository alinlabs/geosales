/**
 * Engine sinkronisasi Cloudflare D1 yang hemat kuota namun tetap realtime sesuai kebutuhan.
 *
 * Strategi optimasi:
 * 1. Versi & ETag (`If-None-Match` -> `304 Not Modified`): hanya menarik data saat benar-benar berubah.
 * 2. Delta Sync (`?sejak=ISO`): ketika klien sudah punya snapshot, cukup tarik baris yang diperbarui.
 * 3. Deduplikasi In-Flight GET: request paralel ke modul yang sama berbagi 1 Promise.
 * 4. Stale-While-Revalidate + TTL adaptif: UI instan dari cache lokal, cek versi ringan saat fokus/online.
 * 5. Coalesced Push Queue: menggabungkan beberapa mutasi cepat menjadi 1 batch `POST /api/sinkron/batch`.
 * 6. BroadcastChannel antar-tab: perubahan di satu tab langsung memperbarui tab lain tanpa request D1.
 */

export type D1SyncModule =
  | 'pencapaian'
  | 'keuangan'
  | 'rencana_anggaran'
  | 'catatan'
  | 'dokumen_gdrive'
  | 'legalitas'
  | 'klien'
  | 'layanan_pelanggan'
  | 'mitra';

export const D1_SYNC_MODULES: readonly D1SyncModule[] = [
  'pencapaian',
  'keuangan',
  'rencana_anggaran',
  'catatan',
  'dokumen_gdrive',
  'legalitas',
  'klien',
  'layanan_pelanggan',
  'mitra',
] as const;

export interface D1ModuleVersionStamp {
  modul: D1SyncModule;
  versi: string;
  diperbaruiPada: string;
  jumlah: number;
}

export type D1VersionMap = Partial<Record<D1SyncModule, D1ModuleVersionStamp>>;

export interface D1SyncMutationOp {
  id: string;
  modul: D1SyncModule;
  aksi: 'upsert' | 'hapus';
  recordId: string;
  payload?: Record<string, unknown>;
  dibuatPadaIso: string;
}

export interface D1SyncBatchResponse {
  ok: boolean;
  hasil?: Array<{
    modul: D1SyncModule;
    aksi: 'upsert' | 'hapus';
    id: string;
    ok: boolean;
    diperbarui_pada?: string;
    pesan?: string;
  }>;
  versi?: Record<string, { versi: string; diperbarui_pada: string; jumlah: number }>;
  pesan?: string;
}

export interface D1CachedModuleMeta {
  etag: string | null;
  versi: string | null;
  lastSyncedAtIso: string | null;
  lastCheckedAtMs: number;
}

export const DEFAULT_D1_MIN_CHECK_INTERVAL_MS = 15_000; // Hemat kuota: minimal 15 detik antar cek versi otomatis
export const DEFAULT_D1_VISIBLE_POLL_INTERVAL_MS = 60_000; // Polling latar saat tab aktif saja
export const DEFAULT_D1_PUSH_DEBOUNCE_MS = 250; // Coalesce write berurutan agar tetap realtime tapi hemat batch

const SYNC_CHANNEL_NAME = 'gmg_d1_sync_channel_v1';

export function buildVersionMapFromRaw(
  raw: Record<string, unknown> | null | undefined,
): D1VersionMap {
  const map: D1VersionMap = {};
  if (!raw || typeof raw !== 'object') return map;

  for (const modul of D1_SYNC_MODULES) {
    const entry = raw[modul];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as {
      versi?: unknown;
      diperbarui_pada?: unknown;
      diperbarui_terakhir?: unknown;
      diperbaruiPada?: unknown;
      jumlah?: unknown;
    };
    const versi =
      typeof obj.versi === 'string'
        ? obj.versi.trim()
        : typeof obj.versi === 'number' && Number.isFinite(obj.versi)
          ? String(obj.versi)
          : '';
    const updated =
      typeof obj.diperbarui_pada === 'string'
        ? obj.diperbarui_pada
        : typeof obj.diperbarui_terakhir === 'string'
          ? obj.diperbarui_terakhir
          : typeof obj.diperbaruiPada === 'string'
            ? obj.diperbaruiPada
            : '';
    const jumlah = Number.isFinite(Number(obj.jumlah)) ? Number(obj.jumlah) : 0;
    if (versi || updated) {
      map[modul] = {
        modul,
        versi: versi || `${jumlah}:${updated}`,
        diperbaruiPada: updated,
        jumlah,
      };
    }
  }
  return map;
}

/**
 * Menentukan modul mana saja yang perlu ditarik ulang berdasarkan perbedaan versi.
 */
export function findStaleModules(
  remoteVersions: D1VersionMap,
  localVersions: Partial<Record<D1SyncModule, string | null | undefined>>,
  targetModules: readonly D1SyncModule[] = D1_SYNC_MODULES,
): D1SyncModule[] {
  const stale: D1SyncModule[] = [];
  for (const modul of targetModules) {
    const remote = remoteVersions[modul];
    if (!remote) continue;
    const localVer = localVersions[modul] ?? null;
    if (!localVer || localVer !== remote.versi) {
      stale.push(modul);
    }
  }
  return stale;
}

/**
 * Memutuskan apakah pengecekan versi ringan perlu dijalankan (throttling cerdas).
 */
export function shouldCheckRemoteVersions(params: {
  lastCheckedAtMs: number;
  nowMs?: number;
  minIntervalMs?: number;
  force?: boolean;
  isDocumentVisible?: boolean;
  isOnline?: boolean;
}): boolean {
  if (params.isOnline === false) return false;
  if (params.force) return true;
  if (params.isDocumentVisible === false) return false;
  const nowMs = params.nowMs ?? Date.now();
  const minIntervalMs = params.minIntervalMs ?? DEFAULT_D1_MIN_CHECK_INTERVAL_MS;
  return nowMs - params.lastCheckedAtMs >= minIntervalMs;
}

/**
 * Menggabungkan operasi mutasi berurutan untuk `(modul, recordId)` yang sama.
 * Contoh:
 * - upsert v1 + upsert v2 -> hanya 1 upsert v2
 * - upsert v1 + hapus -> hanya 1 hapus
 * - hapus + upsert v2 -> hanya 1 upsert v2
 */
export function coalesceMutationQueue(
  ops: readonly D1SyncMutationOp[],
): D1SyncMutationOp[] {
  const latestByKey = new Map<string, D1SyncMutationOp>();
  for (const op of ops) {
    const key = `${op.modul}::${op.recordId}`;
    const existing = latestByKey.get(key);
    if (!existing) {
      latestByKey.set(key, op);
      continue;
    }
    if (op.aksi === 'hapus') {
      latestByKey.set(key, op);
      continue;
    }
    // Gabungkan payload upsert bila sama-sama upsert agar field tidak hilang
    const mergedPayload =
      existing.aksi === 'upsert' && existing.payload && op.payload
        ? { ...existing.payload, ...op.payload }
        : op.payload;
    latestByKey.set(key, {
      ...op,
      payload: mergedPayload,
    });
  }
  return [...latestByKey.values()].sort((a, b) =>
    a.dibuatPadaIso.localeCompare(b.dibuatPadaIso),
  );
}

/**
 * Menggabungkan daftar record delta (`?sejak=`) ke daftar record lokal tanpa duplikasi.
 * Menggunakan field `id` sebagai kunci unik dan memprioritaskan timestamp terbaru.
 */
export function mergeDeltaRecords<
  T extends { id: string; updatedAtIso?: string; diperbarui_pada?: string },
>(existing: readonly T[], incomingDelta: readonly T[]): T[] {
  if (incomingDelta.length === 0) return [...existing];
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const next of incomingDelta) {
    const prev = map.get(next.id);
    if (!prev) {
      map.set(next.id, next);
      continue;
    }
    const prevTs = prev.updatedAtIso ?? prev.diperbarui_pada ?? '';
    const nextTs = next.updatedAtIso ?? next.diperbarui_pada ?? '';
    if (!prevTs || !nextTs || nextTs >= prevTs) {
      map.set(next.id, next);
    }
  }
  return [...map.values()];
}

/**
 * Mem-parse query string `?modul=a,b` dengan whitelist ketat.
 */
export function parseValidSyncModulesParam(raw: string | null): D1SyncModule[] {
  if (!raw || !raw.trim()) return [...D1_SYNC_MODULES];
  const allowed = new Set<string>(D1_SYNC_MODULES);
  const picked = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is D1SyncModule => allowed.has(s));
  return picked.length > 0 ? [...new Set(picked)] : [...D1_SYNC_MODULES];
}

// ============================================================================
// Runtime Smart Client Coordinator (Browser)
// ============================================================================

export type D1SyncEventPayload =
  | { type: 'versions_checked'; staleModules: D1SyncModule[]; versions: D1VersionMap }
  | { type: 'module_updated'; modul: D1SyncModule; versi: string | null; source: 'remote' | 'local' | 'tab' }
  | { type: 'push_flushed'; count: number; failed: number };

type D1SyncListener = (event: D1SyncEventPayload) => void;

class D1SmartSyncCoordinator {
  private readonly moduleMeta = new Map<D1SyncModule, D1CachedModuleMeta>();
  private readonly inFlightGets = new Map<string, Promise<unknown>>();
  private readonly listeners = new Set<D1SyncListener>();
  private pendingOps: D1SyncMutationOp[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private isFlushing = false;
  private lastVersionCheckMs = 0;
  private cachedVersions: D1VersionMap = {};
  private channel: BroadcastChannel | null = null;
  private lifecycleAttached = false;
  private fetchImpl: typeof fetch | null = null;

  constructor() {
    this.initBroadcastChannel();
  }

  setFetchImpl(impl: typeof fetch | null) {
    this.fetchImpl = impl;
  }

  private getFetch(): typeof fetch {
    if (this.fetchImpl) return this.fetchImpl;
    return window.fetch.bind(window);
  }

  private initBroadcastChannel() {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
      return;
    }
    try {
      this.channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      this.channel.onmessage = (event) => {
        const data = event.data as { modul?: D1SyncModule; versi?: string | null } | null;
        if (!data?.modul) return;
        const meta = this.getMeta(data.modul);
        if (data.versi && data.versi !== meta.versi) {
          this.moduleMeta.set(data.modul, {
            ...meta,
            versi: data.versi,
          });
        }
        this.emit({
          type: 'module_updated',
          modul: data.modul,
          versi: data.versi ?? null,
          source: 'tab',
        });
      };
    } catch {
      this.channel = null;
    }
  }

  private attachLifecycleListeners() {
    if (this.lifecycleAttached || typeof window === 'undefined') return;
    this.lifecycleAttached = true;

    const triggerCheck = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void this.checkVersions({ force: false });
      if (this.pendingOps.length > 0) {
        void this.flushPushQueue();
      }
    };

    window.addEventListener('focus', triggerCheck);
    window.addEventListener('online', triggerCheck);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          triggerCheck();
        }
      });
    }
  }

  subscribe(listener: D1SyncListener): () => void {
    this.attachLifecycleListeners();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: D1SyncEventPayload) {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Jangan biarkan error listener mengganggu koordinasi sync
      }
    }
  }

  getMeta(modul: D1SyncModule): D1CachedModuleMeta {
    return (
      this.moduleMeta.get(modul) ?? {
        etag: null,
        versi: null,
        lastSyncedAtIso: null,
        lastCheckedAtMs: 0,
      }
    );
  }

  updateModuleMeta(
    modul: D1SyncModule,
    patch: Partial<D1CachedModuleMeta>,
    broadcast = false,
  ) {
    const next: D1CachedModuleMeta = {
      ...this.getMeta(modul),
      ...patch,
    };
    this.moduleMeta.set(modul, next);
    if (broadcast && this.channel) {
      try {
        this.channel.postMessage({ modul, versi: next.versi });
      } catch {
        // Abaikan error broadcast
      }
    }
  }

  getPendingQueueCount(): number {
    return this.pendingOps.length;
  }

  /**
   * Mengecek versi seluruh/sebagian modul ke proxy `/api/admin/d1-sync?versi=1`.
   * Hanya 1 query ringan ke Worker + mendukung `304 Not Modified`.
   */
  async checkVersions(options?: {
    modules?: readonly D1SyncModule[];
    force?: boolean;
    minIntervalMs?: number;
  }): Promise<{ staleModules: D1SyncModule[]; versions: D1VersionMap; skipped: boolean }> {
    if (typeof window === 'undefined') {
      return { staleModules: [], versions: this.cachedVersions, skipped: true };
    }

    const shouldRun = shouldCheckRemoteVersions({
      lastCheckedAtMs: this.lastVersionCheckMs,
      minIntervalMs: options?.minIntervalMs,
      force: options?.force,
      isDocumentVisible:
        typeof document !== 'undefined' ? document.visibilityState === 'visible' : true,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    });

    if (!shouldRun) {
      return { staleModules: [], versions: this.cachedVersions, skipped: true };
    }

    const modulParam = (options?.modules ?? D1_SYNC_MODULES).join(',');
    const dedupKey = `versions:${modulParam}`;
    const existing = this.inFlightGets.get(dedupKey);
    if (existing) {
      return existing as Promise<{
        staleModules: D1SyncModule[];
        versions: D1VersionMap;
        skipped: boolean;
      }>;
    }

    const task = (async () => {
      try {
        const res = await this.getFetch()(
          `/api/admin/d1-sync?versi=1&modul=${encodeURIComponent(modulParam)}`,
          {
            method: 'GET',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
          },
        );
        this.lastVersionCheckMs = Date.now();
        if (!res.ok) {
          return { staleModules: [], versions: this.cachedVersions, skipped: false };
        }
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          versi?: Record<string, unknown>;
        } | null;
        if (!json?.ok || !json.versi) {
          return { staleModules: [], versions: this.cachedVersions, skipped: false };
        }

        const remoteVersions = buildVersionMapFromRaw(json.versi);
        this.cachedVersions = { ...this.cachedVersions, ...remoteVersions };

        const localVerMap: Partial<Record<D1SyncModule, string | null>> = {};
        for (const modul of options?.modules ?? D1_SYNC_MODULES) {
          localVerMap[modul] = this.getMeta(modul).versi;
        }
        const staleModules = findStaleModules(
          remoteVersions,
          localVerMap,
          options?.modules ?? D1_SYNC_MODULES,
        );

        this.emit({
          type: 'versions_checked',
          staleModules,
          versions: this.cachedVersions,
        });

        return { staleModules, versions: this.cachedVersions, skipped: false };
      } catch {
        return { staleModules: [], versions: this.cachedVersions, skipped: false };
      } finally {
        this.inFlightGets.delete(dedupKey);
      }
    })();

    this.inFlightGets.set(dedupKey, task);
    return task;
  }

  /**
   * Mengambil data 1 modul dengan ETag (`If-None-Match`), deduplikasi in-flight,
   * dan dukungan delta sync (`?sejak=ISO`).
   */
  async fetchModule<T = Record<string, unknown>>(
    modul: D1SyncModule,
    options?: { useDelta?: boolean; force?: boolean },
  ): Promise<{
    ok: boolean;
    notModified: boolean;
    data: T[];
    isDelta: boolean;
    versi: string | null;
    etag: string | null;
  }> {
    if (typeof window === 'undefined') {
      return {
        ok: false,
        notModified: false,
        data: [],
        isDelta: false,
        versi: null,
        etag: null,
      };
    }

    const meta = this.getMeta(modul);
    const useDelta = Boolean(options?.useDelta && !options?.force && meta.lastSyncedAtIso);
    const dedupKey = `get:${modul}:${useDelta ? meta.lastSyncedAtIso : 'full'}`;

    const existing = this.inFlightGets.get(dedupKey);
    if (existing) {
      return existing as Promise<{
        ok: boolean;
        notModified: boolean;
        data: T[];
        isDelta: boolean;
        versi: string | null;
        etag: string | null;
      }>;
    }

    const params = new URLSearchParams({ modul });
    if (useDelta && meta.lastSyncedAtIso) {
      params.set('sejak', meta.lastSyncedAtIso);
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (!options?.force && meta.etag) {
      headers['If-None-Match'] = meta.etag;
    }

    const task = (async () => {
      try {
        const res = await this.getFetch()(`/api/admin/d1-sync?${params.toString()}`, {
          method: 'GET',
          credentials: 'same-origin',
          headers,
        });

        if (res.status === 304) {
          this.updateModuleMeta(modul, { lastCheckedAtMs: Date.now() });
          return {
            ok: true,
            notModified: true,
            data: [] as T[],
            isDelta: false,
            versi: meta.versi,
            etag: meta.etag,
          };
        }

        if (!res.ok) {
          return {
            ok: false,
            notModified: false,
            data: [] as T[],
            isDelta: false,
            versi: meta.versi,
            etag: meta.etag,
          };
        }

        const etag = res.headers.get('ETag') ?? res.headers.get('X-GMG-Sync-Version');
        const syncVer = res.headers.get('X-GMG-Sync-Version');
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          data?: T[];
          versi?: string | number;
          versi_modul?: string | number;
          delta?: boolean;
          waktu_server?: string;
          diperbarui_terakhir?: string | null;
        } | null;

        if (!json?.ok || !Array.isArray(json.data)) {
          return {
            ok: false,
            notModified: false,
            data: [] as T[],
            isDelta: false,
            versi: meta.versi,
            etag: meta.etag,
          };
        }

        const rawVer = json.versi ?? json.versi_modul ?? syncVer;
        const nextVer =
          rawVer !== null && rawVer !== undefined ? String(rawVer) : meta.versi;
        const nextIso =
          (typeof json.waktu_server === 'string' && json.waktu_server) ||
          (typeof json.diperbarui_terakhir === 'string' && json.diperbarui_terakhir) ||
          new Date().toISOString();
        this.updateModuleMeta(
          modul,
          {
            etag: etag ?? meta.etag,
            versi: nextVer,
            lastSyncedAtIso: nextIso,
            lastCheckedAtMs: Date.now(),
          },
          false,
        );

        return {
          ok: true,
          notModified: false,
          data: json.data,
          isDelta: Boolean(json.delta ?? useDelta),
          versi: nextVer,
          etag: etag ?? meta.etag,
        };
      } catch {
        return {
          ok: false,
          notModified: false,
          data: [] as T[],
          isDelta: false,
          versi: meta.versi,
          etag: meta.etag,
        };
      } finally {
        this.inFlightGets.delete(dedupKey);
      }
    })();

    this.inFlightGets.set(dedupKey, task);
    return task;
  }

  /**
   * Menambahkan mutasi ke antrean batch coalesced (debounce singkat)
   * sehingga write berurutan digabung menjadi 1 request D1 batch yang hemat.
   */
  enqueueMutation(op: Omit<D1SyncMutationOp, 'id' | 'dibuatPadaIso'>): void {
    const entry: D1SyncMutationOp = {
      ...op,
      id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      dibuatPadaIso: new Date().toISOString(),
    };
    this.pendingOps = coalesceMutationQueue([...this.pendingOps, entry]);

    // Kabari tab lain bahwa ada update lokal segera
    if (this.channel) {
      try {
        this.channel.postMessage({ modul: op.modul, versi: null });
      } catch {
        // Abaikan error broadcast
      }
    }

    if (typeof window === 'undefined') return;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
    }
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushPushQueue();
    }, DEFAULT_D1_PUSH_DEBOUNCE_MS);
  }

  async flushPushQueue(): Promise<D1SyncBatchResponse | null> {
    if (typeof window === 'undefined') return null;
    if (this.isFlushing || this.pendingOps.length === 0) return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

    this.isFlushing = true;
    const batch = coalesceMutationQueue(this.pendingOps);
    this.pendingOps = [];

    try {
      const res = await this.getFetch()('/api/admin/d1-sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          operasi: batch.map((op) => ({
            modul: op.modul,
            aksi: op.aksi,
            id: op.recordId,
            data: op.payload,
          })),
        }),
      });

      const payload = (await res.json().catch(() => null)) as D1SyncBatchResponse | null;
      if (!res.ok || !payload?.ok) {
        // Jangan hilangkan mutasi jika sementara offline / 5xx; simpan kembali untuk retry
        if (res.status >= 500 || res.status === 0 || res.status === 429) {
          this.pendingOps = coalesceMutationQueue([...batch, ...this.pendingOps]);
        }
        this.emit({ type: 'push_flushed', count: batch.length, failed: batch.length });
        return payload;
      }

      // Perbarui versi modul dari respons batch tanpa perlu GET ulang ke D1!
      if (payload.versi) {
        const versionMap = buildVersionMapFromRaw(payload.versi);
        this.cachedVersions = { ...this.cachedVersions, ...versionMap };
        for (const [modulKey, stamp] of Object.entries(versionMap)) {
          if (!stamp) continue;
          this.updateModuleMeta(
            modulKey as D1SyncModule,
            {
              versi: stamp.versi,
              etag: `"${stamp.versi}"`,
              lastSyncedAtIso: stamp.diperbaruiPada || new Date().toISOString(),
              lastCheckedAtMs: Date.now(),
            },
            true,
          );
        }
      }

      const failed = (payload.hasil ?? []).filter((h) => !h.ok).length;
      this.emit({ type: 'push_flushed', count: batch.length, failed });
      return payload;
    } catch {
      this.pendingOps = coalesceMutationQueue([...batch, ...this.pendingOps]);
      this.emit({ type: 'push_flushed', count: batch.length, failed: batch.length });
      return null;
    } finally {
      this.isFlushing = false;
      if (this.pendingOps.length > 0 && !this.flushTimer) {
        this.flushTimer = setTimeout(() => {
          this.flushTimer = null;
          void this.flushPushQueue();
        }, 2_000);
      }
    }
  }
}

export const d1SmartSync = new D1SmartSyncCoordinator();
