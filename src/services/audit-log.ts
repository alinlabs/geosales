import crypto from 'node:crypto';
import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
  getCloudflareWorkerUrl,
} from '../lib/cloudflare/worker-client.ts';
import {
  mergeAuditLogs,
  normalizeWorkerAuditLogRow,
  sanitizeAuditDetailRecord,
  type AuditLogViewEntry,
} from '../lib/keamanan/audit-and-role-helpers.ts';
import type { PeranAdmin } from '../types/domain.ts';

export interface AuditLogEntry {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorRole: PeranAdmin | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  detail: Record<string, string | number | boolean | null>;
  createdAtIso: string;
}

const globalForAudit = globalThis as unknown as {
  __gmgAuditLogs?: AuditLogEntry[];
};

const auditStore: AuditLogEntry[] = (globalForAudit.__gmgAuditLogs ??= []);

export function recordAuditLog(params: {
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRole?: PeranAdmin | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  detail?: Record<string, unknown>;
}): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: `aud_${crypto.randomUUID()}`,
    actorUserId: params.actorUserId ?? null,
    actorEmail: params.actorEmail ?? null,
    actorRole: params.actorRole ?? null,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId ?? null,
    detail: sanitizeAuditDetailRecord(params.detail),
    createdAtIso: new Date().toISOString(),
  };

  auditStore.unshift(entry);
  if (auditStore.length > 500) {
    auditStore.length = 500;
  }

  return entry;
}

export function listAuditLogs(limit = 100): AuditLogEntry[] {
  return auditStore.slice(0, Math.max(1, limit));
}

export async function fetchLiveAuditLogsForAdmin(params: {
  request: Request;
  workerToken?: string;
  limit?: number;
  timeoutMs?: number;
}): Promise<{
  logs: AuditLogViewEntry[];
  source: 'worker_d1' | 'gabungan' | 'lokal';
  workerError: string | null;
}> {
  const safeLimit = Math.min(200, Math.max(1, params.limit ?? 200));
  const localLogs: AuditLogViewEntry[] = listAuditLogs(safeLimit).map((item) => ({
    ...item,
    source: 'lokal' as const,
  }));

  const workerBase = getCloudflareWorkerUrl();
  if (!workerBase || !params.workerToken) {
    return {
      logs: localLogs,
      source: 'lokal',
      workerError: null,
    };
  }

  const endpoint = buildWorkerEndpointUrl(
    `/api/log-audit?batas=${safeLimit}`,
    workerBase,
  );
  if (!endpoint) {
    return {
      logs: localLogs,
      source: 'lokal',
      workerError: 'URL Cloudflare Worker tidak valid.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 6000);
  try {
    const headers = buildForwardedWorkerAuthHeaders(
      params.request,
      { Accept: 'application/json' },
      params.workerToken,
    );
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const body = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      data?: unknown[];
      pesan?: string;
      message?: string;
    } | null;

    if (!resp.ok || !body?.ok || !Array.isArray(body.data)) {
      return {
        logs: localLogs,
        source: 'lokal',
        workerError:
          body?.pesan ||
          body?.message ||
          `Gagal memuat log audit dari Cloudflare D1 (HTTP ${resp.status}).`,
      };
    }

    const remoteLogs: AuditLogViewEntry[] = [];
    for (const row of body.data) {
      const normalized = normalizeWorkerAuditLogRow(row);
      if (normalized) remoteLogs.push(normalized);
    }

    const merged = mergeAuditLogs(remoteLogs, localLogs, safeLimit);
    return {
      logs: merged,
      source: localLogs.length > 0 && remoteLogs.length > 0 ? 'gabungan' : remoteLogs.length > 0 ? 'worker_d1' : 'lokal',
      workerError: null,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      logs: localLogs,
      source: 'lokal',
      workerError: isAbort
        ? 'Koneksi log audit ke Cloudflare D1 melewati batas waktu.'
        : 'Gagal terhubung ke Cloudflare D1 untuk memuat log audit terbaru.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function clearAuditLogsForTest(): void {
  auditStore.length = 0;
}
