import crypto from 'node:crypto';
import {
  aggregateTrafficSummary,
  buildTrafficSeries,
  classifyStatusGroup,
  DEFAULT_TRAFFIC_CONTROLS,
  filterTrafficEvents,
  sanitizeTrackedPath,
  shouldTrackTrafficPath,
  type TrafficControlConfig,
  type TrafficEvent,
  type TrafficHostKey,
  type TrafficSnapshot,
} from '../lib/developer/traffic-metrics.ts';
import { recordAuditLog } from './audit-log.ts';
import type { PeranAdmin } from '../types/domain.ts';

const MAX_TRAFFIC_EVENTS = 2000;

interface TrafficGlobalStore {
  __gmgTrafficEvents?: TrafficEvent[];
  __gmgTrafficControls?: TrafficControlConfig;
}

const g = globalThis as unknown as TrafficGlobalStore;
const eventStore: TrafficEvent[] = (g.__gmgTrafficEvents ??= []);
const controlStore: TrafficControlConfig = (g.__gmgTrafficControls ??= {
  ...DEFAULT_TRAFFIC_CONTROLS,
  updatedAtIso: new Date().toISOString(),
});

function hashClientTag(rawIp: string | undefined): string {
  const clean = (rawIp ?? '').trim();
  if (!clean) return 'anon';
  return crypto
    .createHash('sha256')
    .update(`gms-traffic:${clean}`)
    .digest('hex')
    .slice(0, 12);
}

export function getTrafficControls(): TrafficControlConfig {
  return { ...controlStore };
}

export function recordTrafficEvent(params: {
  method: string;
  pathname: string;
  hostRole: TrafficHostKey;
  hostname: string;
  statusCode: number;
  durationMs: number;
  clientIp?: string;
  nowMs?: number;
}): TrafficEvent | null {
  if (!controlStore.trackingEnabled) return null;
  if (!shouldTrackTrafficPath(params.pathname)) return null;

  const tsMs = params.nowMs ?? Date.now();
  const safePath = sanitizeTrackedPath(params.pathname);
  const safeDuration = Math.max(0, Math.round(params.durationMs));
  const safeStatus = Number.isFinite(params.statusCode) ? params.statusCode : 0;

  const entry: TrafficEvent = {
    id: `trf_${crypto.randomUUID().slice(0, 12)}`,
    method: (params.method || 'GET').toUpperCase().slice(0, 10),
    path: safePath,
    hostRole: params.hostRole,
    hostname: (params.hostname.split(':')[0] ?? '').toLowerCase().slice(0, 80),
    statusCode: safeStatus,
    statusGroup: classifyStatusGroup(safeStatus),
    durationMs: safeDuration,
    clientTag: hashClientTag(params.clientIp),
    timestampMs: tsMs,
    timestampIso: new Date(tsMs).toISOString(),
  };

  eventStore.unshift(entry);
  if (eventStore.length > MAX_TRAFFIC_EVENTS) {
    eventStore.length = MAX_TRAFFIC_EVENTS;
  }

  return entry;
}

export function getTrafficSnapshot(params?: {
  windowMinutes?: number;
  hostFilter?: string;
  statusFilter?: string;
  search?: string;
  recentLimit?: number;
}): TrafficSnapshot {
  const nowMs = Date.now();
  const rawWindow = Number(params?.windowMinutes ?? 60);
  const windowMinutes =
    Number.isFinite(rawWindow) && rawWindow > 0
      ? Math.min(24 * 60, Math.max(5, Math.round(rawWindow)))
      : 60;
  const recentLimit = Math.min(
    200,
    Math.max(10, Math.round(params?.recentLimit ?? 80)),
  );

  const filtered = filterTrafficEvents(eventStore, {
    windowMinutes,
    nowMs,
    hostFilter: params?.hostFilter,
    statusFilter: params?.statusFilter,
    search: params?.search,
  });

  const summary = aggregateTrafficSummary(filtered, {
    windowMinutes,
    slowThresholdMs: controlStore.slowThresholdMs,
  });

  const series = buildTrafficSeries(filtered, {
    windowMinutes,
    bucketCount: 12,
    nowMs,
  });

  return {
    generatedAtIso: new Date(nowMs).toISOString(),
    summary,
    series,
    recentEvents: filtered.slice(0, recentLimit),
    controls: getTrafficControls(),
    bufferCount: eventStore.length,
    bufferCapacity: MAX_TRAFFIC_EVENTS,
  };
}

export function updateTrafficControls(
  patch: Partial<{
    trackingEnabled: boolean;
    maintenanceOfficial: boolean;
    maintenanceSales: boolean;
    maintenanceAdmin: boolean;
    maintenanceMessage: string;
    slowThresholdMs: number;
  }>,
  actor?: { id: string; email: string; role: PeranAdmin },
): TrafficControlConfig {
  if (typeof patch.trackingEnabled === 'boolean') {
    controlStore.trackingEnabled = patch.trackingEnabled;
  }
  if (typeof patch.maintenanceOfficial === 'boolean') {
    controlStore.maintenanceOfficial = patch.maintenanceOfficial;
  }
  if (typeof patch.maintenanceSales === 'boolean') {
    controlStore.maintenanceSales = patch.maintenanceSales;
  }
  if (typeof patch.maintenanceAdmin === 'boolean') {
    controlStore.maintenanceAdmin = patch.maintenanceAdmin;
  }
  if (typeof patch.maintenanceMessage === 'string') {
    const clean = patch.maintenanceMessage.trim().slice(0, 320);
    if (clean.length >= 8) {
      controlStore.maintenanceMessage = clean;
    }
  }
  if (
    typeof patch.slowThresholdMs === 'number' &&
    Number.isFinite(patch.slowThresholdMs)
  ) {
    controlStore.slowThresholdMs = Math.min(
      10_000,
      Math.max(100, Math.round(patch.slowThresholdMs)),
    );
  }

  controlStore.updatedAtIso = new Date().toISOString();
  controlStore.updatedByEmail = actor?.email ?? null;

  if (actor) {
    recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UBAH_KONTROL_TRAFFIC',
      resourceType: 'sistem_traffic',
      resourceId: 'global',
      detail: {
        trackingEnabled: controlStore.trackingEnabled,
        maintenanceOfficial: controlStore.maintenanceOfficial,
        maintenanceSales: controlStore.maintenanceSales,
        maintenanceAdmin: controlStore.maintenanceAdmin,
        slowThresholdMs: controlStore.slowThresholdMs,
      },
    });
  }

  return getTrafficControls();
}

export function clearTrafficEvents(actor?: {
  id: string;
  email: string;
  role: PeranAdmin;
}): number {
  const cleared = eventStore.length;
  eventStore.length = 0;

  if (actor) {
    recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'BERSIHKAN_LOG_TRAFFIC',
      resourceType: 'sistem_traffic',
      resourceId: 'ring_buffer',
      detail: { jumlahDihapus: cleared },
    });
  }

  return cleared;
}
