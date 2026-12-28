import type { HostRole } from '@/lib/keamanan/admin-host';

export type TrafficHostKey = HostRole;
export type TrafficStatusGroup = '2xx' | '3xx' | '4xx' | '5xx' | 'other';

export interface TrafficEvent {
  id: string;
  method: string;
  path: string;
  hostRole: TrafficHostKey;
  hostname: string;
  statusCode: number;
  statusGroup: TrafficStatusGroup;
  durationMs: number;
  clientTag: string;
  timestampMs: number;
  timestampIso: string;
}

export interface TrafficControlConfig {
  trackingEnabled: boolean;
  maintenanceOfficial: boolean;
  maintenanceSales: boolean;
  maintenanceAdmin: boolean;
  maintenanceMessage: string;
  slowThresholdMs: number;
  updatedAtIso: string;
  updatedByEmail: string | null;
}

export interface TrafficHostBreakdownItem {
  hostRole: TrafficHostKey;
  label: string;
  domain: string;
  total: number;
  errors: number;
  avgLatencyMs: number;
  sharePercent: number;
}

export interface TrafficPathStat {
  path: string;
  hostRole: TrafficHostKey;
  count: number;
  errorCount: number;
  avgLatencyMs: number;
  maxLatencyMs: number;
}

export interface TrafficBucket {
  label: string;
  bucketStartIso: string;
  total: number;
  errors: number;
  avgLatencyMs: number;
}

export interface TrafficSummary {
  windowMinutes: number;
  totalRequests: number;
  requestsPerMinute: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  slowRequests: number;
  statusCounts: Record<TrafficStatusGroup, number>;
  errorRatePercent: number;
  uniqueClients: number;
  byHost: TrafficHostBreakdownItem[];
  topPaths: TrafficPathStat[];
}

export interface TrafficSnapshot {
  generatedAtIso: string;
  summary: TrafficSummary;
  series: TrafficBucket[];
  recentEvents: TrafficEvent[];
  controls: TrafficControlConfig;
  bufferCount: number;
  bufferCapacity: number;
}

export const DEFAULT_TRAFFIC_CONTROLS: TrafficControlConfig = {
  trackingEnabled: true,
  maintenanceOfficial: false,
  maintenanceSales: false,
  maintenanceAdmin: false,
  maintenanceMessage:
    'Layanan sedang menjalani pemeliharaan terjadwal oleh tim internal Geo Mitra Sales. Silakan coba kembali beberapa saat lagi.',
  slowThresholdMs: 800,
  updatedAtIso: new Date(0).toISOString(),
  updatedByEmail: null,
};

export const TRAFFIC_HOST_META: Record<
  TrafficHostKey,
  { label: string; domain: string }
> = {
  official: { label: 'Website Resmi', domain: '/' },
  sales: { label: 'Portal Sales', domain: '/sales' },
  admin: { label: 'Portal Admin Mitra', domain: '/admin' },
  developer: { label: 'Portal Developer', domain: '/developer' },
  login: { label: 'Portal Login', domain: '/auth' },
  other: { label: 'Rute Lainnya', domain: '/*' },
};

export function classifyStatusGroup(statusCode: number): TrafficStatusGroup {
  if (statusCode >= 200 && statusCode < 300) return '2xx';
  if (statusCode >= 300 && statusCode < 400) return '3xx';
  if (statusCode >= 400 && statusCode < 500) return '4xx';
  if (statusCode >= 500 && statusCode < 600) return '5xx';
  return 'other';
}

export function sanitizeTrackedPath(rawPath: string): string {
  const withoutQuery = String(rawPath ?? '').split('?')[0]?.split('#')[0] ?? '/';
  const normalized = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  // Strip duplicate slashes and redact UUID/long hex segments lightly for cleaner grouping
  const compact = normalized.replace(/\/{2,}/g, '/').slice(0, 140);
  return compact || '/';
}

const IGNORED_PATH_PREFIXES = [
  '/assets/',
  '/build/',
  '/icons/',
  '/@',
  '/node_modules/',
  '/__manifest',
  '/_root',
  '/favicon.ico',
  '/robots.txt',
  '/sw.js',
  '/admin/sw.js',
  '/sales/sw.js',
  '/developer/sw.js',
  '/api/developer/traffic',
];

const IGNORED_EXTENSIONS_RE =
  /\.(?:js|mjs|css|map|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|eot|webmanifest)$/i;

export function shouldTrackTrafficPath(rawPath: string): boolean {
  const clean = sanitizeTrackedPath(rawPath).toLowerCase();
  if (IGNORED_PATH_PREFIXES.some((prefix) => clean.startsWith(prefix))) {
    return false;
  }
  if (IGNORED_EXTENSIONS_RE.test(clean)) {
    return false;
  }
  return true;
}

export function shouldBlockForMaintenance(params: {
  hostRole: TrafficHostKey;
  pathname: string;
  controls: TrafficControlConfig;
}): boolean {
  const path = sanitizeTrackedPath(params.pathname).toLowerCase();
  // Never lock out internal developer portal, login portal, auth endpoints, or static assets
  if (params.hostRole === 'developer' || params.hostRole === 'login') return false;
  if (
    path === '/auth' ||
    path === '/login' ||
    path.startsWith('/developer') ||
    path.startsWith('/api/developer/') ||
    path.startsWith('/api/admin/') ||
    path === '/api/app-version' ||
    path.startsWith('/assets/') ||
    path.startsWith('/build/') ||
    path.startsWith('/icons/') ||
    path.startsWith('/gambar/') ||
    path === '/favicon.ico' ||
    IGNORED_EXTENSIONS_RE.test(path)
  ) {
    return false;
  }

  const isDeveloperArea =
    path === '/developer' ||
    path.startsWith('/developer/');
  const isSalesArea =
    params.hostRole === 'sales' ||
    path === '/sales' ||
    path.startsWith('/sales/');
  const isAdminArea =
    params.hostRole === 'admin' ||
    path === '/admin' ||
    path.startsWith('/admin/');

  if (isDeveloperArea) return false;
  if (isSalesArea) return Boolean(params.controls.maintenanceSales);
  if (isAdminArea) return Boolean(params.controls.maintenanceAdmin);
  return Boolean(params.controls.maintenanceOfficial);
}

export function filterTrafficEvents(
  events: readonly TrafficEvent[],
  params: {
    windowMinutes: number;
    nowMs: number;
    hostFilter?: string;
    statusFilter?: string;
    search?: string;
  },
): TrafficEvent[] {
  const windowMs = Math.max(1, params.windowMinutes) * 60_000;
  const cutoffMs = params.nowMs - windowMs;
  const hostFilter = (params.hostFilter ?? 'semua').trim().toLowerCase();
  const statusFilter = (params.statusFilter ?? 'semua').trim().toLowerCase();
  const q = (params.search ?? '').trim().toLowerCase();

  return events.filter((ev) => {
    if (ev.timestampMs < cutoffMs) return false;
    if (hostFilter && hostFilter !== 'semua' && ev.hostRole !== hostFilter) {
      return false;
    }
    if (
      statusFilter &&
      statusFilter !== 'semua' &&
      ev.statusGroup !== statusFilter
    ) {
      return false;
    }
    if (q) {
      const hay = `${ev.method} ${ev.path} ${ev.hostname} ${ev.statusCode}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function computePercentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return Math.round(sorted[idx] ?? 0);
}

export function aggregateTrafficSummary(
  events: readonly TrafficEvent[],
  params: {
    windowMinutes: number;
    slowThresholdMs: number;
  },
): TrafficSummary {
  const safeWindowMinutes = Math.max(1, params.windowMinutes);
  const totalRequests = events.length;
  const statusCounts: Record<TrafficStatusGroup, number> = {
    '2xx': 0,
    '3xx': 0,
    '4xx': 0,
    '5xx': 0,
    other: 0,
  };
  const durations: number[] = [];
  const clientSet = new Set<string>();
  const hostAgg = new Map<
    TrafficHostKey,
    { total: number; errors: number; durationSum: number }
  >();
  const pathAgg = new Map<
    string,
    {
      path: string;
      hostRole: TrafficHostKey;
      count: number;
      errorCount: number;
      durationSum: number;
      maxLatencyMs: number;
    }
  >();

  let durationTotal = 0;
  let slowRequests = 0;

  for (const ev of events) {
    statusCounts[ev.statusGroup] = (statusCounts[ev.statusGroup] ?? 0) + 1;
    durations.push(ev.durationMs);
    durationTotal += ev.durationMs;
    if (ev.durationMs >= params.slowThresholdMs) {
      slowRequests += 1;
    }
    if (ev.clientTag) {
      clientSet.add(ev.clientTag);
    }

    const isErr = ev.statusGroup === '4xx' || ev.statusGroup === '5xx';
    const hPrev = hostAgg.get(ev.hostRole) ?? {
      total: 0,
      errors: 0,
      durationSum: 0,
    };
    hPrev.total += 1;
    if (isErr) hPrev.errors += 1;
    hPrev.durationSum += ev.durationMs;
    hostAgg.set(ev.hostRole, hPrev);

    const pKey = `${ev.hostRole}:${ev.path}`;
    const pPrev = pathAgg.get(pKey) ?? {
      path: ev.path,
      hostRole: ev.hostRole,
      count: 0,
      errorCount: 0,
      durationSum: 0,
      maxLatencyMs: 0,
    };
    pPrev.count += 1;
    if (isErr) pPrev.errorCount += 1;
    pPrev.durationSum += ev.durationMs;
    if (ev.durationMs > pPrev.maxLatencyMs) {
      pPrev.maxLatencyMs = ev.durationMs;
    }
    pathAgg.set(pKey, pPrev);
  }

  durations.sort((a, b) => a - b);
  const errorTotal = statusCounts['4xx'] + statusCounts['5xx'];
  const avgLatencyMs =
    totalRequests > 0 ? Math.round(durationTotal / totalRequests) : 0;
  const p95LatencyMs = computePercentile(durations, 95);
  const errorRatePercent =
    totalRequests > 0
      ? Number(((errorTotal / totalRequests) * 100).toFixed(1))
      : 0;
  const requestsPerMinute = Number(
    (totalRequests / safeWindowMinutes).toFixed(2),
  );

  const orderedHosts: TrafficHostKey[] = [
    'official',
    'sales',
    'admin',
    'developer',
    'login',
    'other',
  ];
  const byHost: TrafficHostBreakdownItem[] = orderedHosts.map((hostRole) => {
    const stat = hostAgg.get(hostRole) ?? {
      total: 0,
      errors: 0,
      durationSum: 0,
    };
    return {
      hostRole,
      label: TRAFFIC_HOST_META[hostRole].label,
      domain: TRAFFIC_HOST_META[hostRole].domain,
      total: stat.total,
      errors: stat.errors,
      avgLatencyMs:
        stat.total > 0 ? Math.round(stat.durationSum / stat.total) : 0,
      sharePercent:
        totalRequests > 0
          ? Number(((stat.total / totalRequests) * 100).toFixed(1))
          : 0,
    };
  });

  const topPaths: TrafficPathStat[] = Array.from(pathAgg.values())
    .sort((a, b) => b.count - a.count || b.errorCount - a.errorCount)
    .slice(0, 12)
    .map((item) => ({
      path: item.path,
      hostRole: item.hostRole,
      count: item.count,
      errorCount: item.errorCount,
      avgLatencyMs: Math.round(item.durationSum / item.count),
      maxLatencyMs: Math.round(item.maxLatencyMs),
    }));

  return {
    windowMinutes: safeWindowMinutes,
    totalRequests,
    requestsPerMinute,
    avgLatencyMs,
    p95LatencyMs,
    slowRequests,
    statusCounts,
    errorRatePercent,
    uniqueClients: clientSet.size,
    byHost,
    topPaths,
  };
}

export function buildTrafficSeries(
  events: readonly TrafficEvent[],
  params: {
    windowMinutes: number;
    bucketCount?: number;
    nowMs: number;
  },
): TrafficBucket[] {
  const bucketCount = Math.max(4, Math.min(24, params.bucketCount ?? 12));
  const windowMs = Math.max(1, params.windowMinutes) * 60_000;
  const stepMs = windowMs / bucketCount;
  const startMs = params.nowMs - windowMs;

  const acc = Array.from({ length: bucketCount }, (_, idx) => ({
    bucketStartMs: Math.round(startMs + idx * stepMs),
    total: 0,
    errors: 0,
    durationSum: 0,
  }));

  for (const ev of events) {
    if (ev.timestampMs < startMs || ev.timestampMs > params.nowMs) continue;
    const rawIdx = Math.floor((ev.timestampMs - startMs) / stepMs);
    const idx = Math.min(bucketCount - 1, Math.max(0, rawIdx));
    const slot = acc[idx];
    if (!slot) continue;
    slot.total += 1;
    slot.durationSum += ev.durationMs;
    if (ev.statusGroup === '4xx' || ev.statusGroup === '5xx') {
      slot.errors += 1;
    }
  }

  return acc.map((slot) => {
    const dt = new Date(slot.bucketStartMs);
    const label =
      params.windowMinutes >= 720
        ? dt.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Asia/Jakarta',
          })
        : dt.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Asia/Jakarta',
          });
    return {
      label,
      bucketStartIso: dt.toISOString(),
      total: slot.total,
      errors: slot.errors,
      avgLatencyMs:
        slot.total > 0 ? Math.round(slot.durationSum / slot.total) : 0,
    };
  });
}
