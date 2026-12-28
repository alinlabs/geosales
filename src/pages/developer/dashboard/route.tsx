import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Globe,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Select,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import type { TrafficSnapshot } from '@/lib/developer/traffic-metrics';
import { getTrafficSnapshot } from '@/services/traffic-monitor';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';

export function meta() {
  return adminNoIndexMeta('Ringkasan Traffic — Developer GMS');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'traffic:read');
  const url = new URL(request.url);
  const windowMinutes = Number(url.searchParams.get('window') ?? 60);
  const snapshot = getTrafficSnapshot({
    windowMinutes,
    recentLimit: 20,
  });
  return {
    user: session.user,
    initialSnapshot: snapshot,
  };
}

const WINDOW_OPTIONS = [
  { value: '15', label: '15 Menit Terakhir' },
  { value: '60', label: '1 Jam Terakhir' },
  { value: '360', label: '6 Jam Terakhir' },
  { value: '1440', label: '24 Jam Terakhir' },
];

export default function DeveloperDashboardRoute({
  loaderData,
}: Route.ComponentProps) {
  const { user, initialSnapshot } = loaderData;
  const [snapshot, setSnapshot] = useState<TrafficSnapshot>(initialSnapshot);
  const [windowMinutes, setWindowMinutes] = useState(
    String(initialSnapshot.summary.windowMinutes),
  );
  const [autoRefresh, setAutoRefresh] = useState(true);

  const refreshSnapshot = useCallback(
    async (targetWindow = windowMinutes) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      try {
        const res = await adminFetch(
          `/api/developer/traffic?window=${encodeURIComponent(targetWindow)}&limit=20`,
          { method: 'GET', cache: 'no-store' },
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          snapshot?: TrafficSnapshot;
        } | null;
        if (res.ok && data?.ok && data.snapshot) {
          setSnapshot(data.snapshot);
        }
      } catch {
        // Pertahankan snapshot terakhir saat gangguan jaringan sementara
      }
    },
    [windowMinutes],
  );

  useEffect(() => {
    const refreshOnVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        void refreshSnapshot(windowMinutes);
      }
    };
    const refreshOnOnline = () => {
      void refreshSnapshot(windowMinutes);
    };
    window.addEventListener('focus', refreshOnVisible);
    window.addEventListener('online', refreshOnOnline);
    document.addEventListener('visibilitychange', refreshOnVisible);
    if (!autoRefresh) {
      return () => {
        window.removeEventListener('focus', refreshOnVisible);
        window.removeEventListener('online', refreshOnOnline);
        document.removeEventListener('visibilitychange', refreshOnVisible);
      };
    }
    const id = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        void refreshSnapshot(windowMinutes);
      }
    }, 10_000);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', refreshOnVisible);
      window.removeEventListener('online', refreshOnOnline);
      document.removeEventListener('visibilitychange', refreshOnVisible);
    };
  }, [autoRefresh, refreshSnapshot, windowMinutes]);

  const { summary, series, controls } = snapshot;
  const maxBucketTotal = Math.max(1, ...series.map((b) => b.total));
  const anyMaintenance =
    controls.maintenanceOfficial ||
    controls.maintenanceSales ||
    controls.maintenanceAdmin;

  return (
    <AdminLayout
      user={user}
      title="Traffic"
      subtitle="Pantauan HTTP langsung"
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hidden w-40 sm:block">
            <Select
              size="sm"
              aria-label="Rentang waktu traffic"
              value={windowMinutes}
              onChange={(e) => {
                const next = e.target.value;
                setWindowMinutes(next);
                void refreshSnapshot(next);
              }}
              options={WINDOW_OPTIONS}
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className="h-9 border-white/35 bg-white/10 text-white hover:bg-white/20"
            data-testid="dev-autorefresh-toggle"
          >
            {autoRefresh ? 'Auto: Aktif' : 'Auto: Mati'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 sm:space-y-6">
        <div className="sm:hidden">
          <Select
            label="Rentang Waktu"
            size="sm"
            value={windowMinutes}
            onChange={(e) => {
              const next = e.target.value;
              setWindowMinutes(next);
              void refreshSnapshot(next);
            }}
            options={WINDOW_OPTIONS}
          />
        </div>

        {anyMaintenance && (
          <div
            data-testid="dev-maintenance-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--warna-peringatan)]/40 bg-[var(--warna-peringatan)]/10 px-4 py-3 text-xs text-[var(--warna-teks-utama)]"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[var(--warna-peringatan)]" aria-hidden="true" />
              <span>
                Mode pemeliharaan sedang aktif pada:{' '}
                <strong>
                  {[
                    controls.maintenanceOfficial ? '/ (Website Resmi)' : null,
                    controls.maintenanceSales ? '/sales (Portal Sales)' : null,
                    controls.maintenanceAdmin ? '/admin (Portal Admin)' : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </strong>
              </span>
            </div>
            <Link
              to="/developer/kontrol"
              className="font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Atur Kontrol
            </Link>
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                Total Request
              </p>
              <Activity className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--warna-teks-utama)]">
              {summary.totalRequests.toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
              {summary.requestsPerMinute.toLocaleString('id-ID')} req/menit
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                Latensi Rata-rata
              </p>
              <Clock className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--warna-teks-utama)]">
              {summary.avgLatencyMs} ms
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
              P95: {summary.p95LatencyMs} ms · Lambat: {summary.slowRequests}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                Tingkat Error
              </p>
              <AlertTriangle
                className={`h-4 w-4 ${
                  summary.errorRatePercent >= 5
                    ? 'text-[var(--warna-error)]'
                    : 'text-[var(--warna-aksen-emas)]'
                }`}
                aria-hidden="true"
              />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--warna-teks-utama)]">
              {summary.errorRatePercent}%
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
              4xx: {summary.statusCounts['4xx']} · 5xx: {summary.statusCounts['5xx']}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                Klien Unik
              </p>
              <Users className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--warna-teks-utama)]">
              {summary.uniqueClients.toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
              Buffer: {snapshot.bufferCount}/{snapshot.bufferCapacity}
            </p>
          </Card>
        </section>

        {/* Traffic Series + Domain Breakdown */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm sm:text-base">
                    Tren Traffic &amp; Error
                  </CardTitle>
                  <CardDescription>
                    Distribusi permintaan real-time per interval (WIB)
                  </CardDescription>
                </div>
                <Badge variant={controls.trackingEnabled ? 'success' : 'warning'}>
                  {controls.trackingEnabled ? 'Pencatatan Aktif' : 'Dijeda'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              {summary.totalRequests === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-[var(--warna-border)] text-center text-xs text-[var(--warna-teks-muted)]">
                  Belum ada permintaan tercatat pada rentang waktu ini.
                </div>
              ) : (
                <div className="flex h-48 items-end gap-1.5 pt-4 sm:gap-2">
                  {series.map((bucket) => {
                    const heightPct =
                      bucket.total > 0
                        ? Math.max(8, Math.round((bucket.total / maxBucketTotal) * 100))
                        : 2;
                    const errHeightPct =
                      bucket.errors > 0 && bucket.total > 0
                        ? Math.min(heightPct, Math.max(4, Math.round((bucket.errors / maxBucketTotal) * 100)))
                        : 0;
                    return (
                      <div
                        key={bucket.bucketStartIso}
                        className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                        title={`${bucket.label} WIB — ${bucket.total} req, ${bucket.errors} error, rata-rata ${bucket.avgLatencyMs} ms`}
                      >
                        <div className="relative flex w-full max-w-[36px] flex-1 items-end">
                          <div
                            className="relative w-full overflow-hidden rounded-t bg-[var(--warna-aksen-emas-bg)]/85 transition-all"
                            style={{ height: `${heightPct}%` }}
                          >
                            {errHeightPct > 0 && (
                              <div
                                className="absolute right-0 bottom-0 left-0 bg-[var(--warna-error)]"
                                style={{ height: `${Math.round((errHeightPct / heightPct) * 100)}%` }}
                              />
                            )}
                          </div>
                        </div>
                        <span className="w-full truncate text-center text-[10px] tabular-nums text-[var(--warna-teks-muted)]">
                          {bucket.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--warna-border)] pt-3 text-[11px] text-[var(--warna-teks-muted)]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[var(--warna-aksen-emas-bg)]" />
                    Request
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[var(--warna-error)]" />
                    Error (4xx/5xx)
                  </span>
                </div>
                <span className="tabular-nums">
                  Diperbarui:{' '}
                  {formatTanggalWaktuWib(snapshot.generatedAtIso, {
                    includeSeconds: true,
                    shortMonth: true,
                  })}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
                <Globe className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                <span>Distribusi Area Portal</span>
              </CardTitle>
              <CardDescription>
                Beban request per rute Geo Mitra Sales
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {summary.byHost.map((item) => (
                <div key={item.hostRole} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--warna-teks-utama)]">
                        {item.label}
                      </span>
                      <span className="ml-1.5 hidden text-[11px] text-[var(--warna-teks-muted)] sm:inline">
                        ({item.domain})
                      </span>
                    </div>
                    <span className="shrink-0 tabular-nums text-[var(--warna-teks-sekunder)]">
                      {item.total} ({item.sharePercent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--warna-permukaan-sekunder)]">
                    <div
                      className="h-full rounded-full bg-[var(--warna-aksen-emas-bg)] transition-all"
                      style={{ width: `${Math.min(100, item.sharePercent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
                    <span>Avg: {item.avgLatencyMs} ms</span>
                    <span>Error: {item.errors}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        {/* Top Endpoints */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm sm:text-base">
                  Endpoint &amp; Rute Terpadat
                </CardTitle>
                <CardDescription>
                  Jalur paling sering diakses pada rentang waktu aktif
                </CardDescription>
              </div>
              <Link
                to="/developer/log"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
              >
                <span>Lihat Log Lengkap</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {summary.topPaths.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-[var(--warna-teks-muted)]">
                Belum ada rute yang tercatat.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                      <th className="px-4 py-2.5 font-semibold">Path</th>
                      <th className="px-4 py-2.5 font-semibold">Host</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Request</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Error</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Avg</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--warna-border)]">
                    {summary.topPaths.map((row) => (
                      <tr
                        key={`${row.hostRole}:${row.path}`}
                        className="hover:bg-[var(--warna-permukaan-sekunder)]/40"
                      >
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--warna-teks-utama)]">
                          {row.path}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant="default">{row.hostRole}</Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                          {row.count}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          <span
                            className={
                              row.errorCount > 0
                                ? 'font-semibold text-[var(--warna-error)]'
                                : 'text-[var(--warna-teks-muted)]'
                            }
                          >
                            {row.errorCount}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--warna-teks-sekunder)]">
                          {row.avgLatencyMs} ms
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[var(--warna-teks-muted)]">
                          {row.maxLatencyMs} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
