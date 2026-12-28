import { Cpu, Globe, HardDrive, Server } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components';
import {
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  getConfiguredAdminHostname,
  getConfiguredDeveloperHostname,
  getConfiguredOfficialHostname,
  getConfiguredSalesHostname,
} from '@/lib/keamanan/admin-host';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { validateGoogleAppsScriptUrl } from '@/lib/utilitas/google-workspace';

export function meta() {
  return adminNoIndexMeta('Status Layanan — Developer GMS');
}

export function headers() {
  return adminNoIndexHeaders();
}

function formatUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const parts: string[] = [];
  if (d > 0) parts.push(`${d} hari`);
  if (h > 0) parts.push(`${h} jam`);
  parts.push(`${m} menit`);
  return parts.join(' ');
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'developer:access');
  const workerUrl = getCloudflareWorkerUrl();
  const workerHealth = workerUrl
    ? await fetchWorkerHealthStatus().catch(() => null)
    : null;
  const mem = process.memoryUsage();
  const hasEnvGasUrl = Boolean(
    validateGoogleAppsScriptUrl(process.env.GOOGLE_APPS_SCRIPT_URL),
  );
  const hasAccountGasUrl = Boolean(
    validateGoogleAppsScriptUrl(session.user.gasUrl),
  );

  return {
    user: session.user,
    runtime: {
      nodeVersion: process.version,
      uptimeLabel: formatUptime(process.uptime()),
      rssMb: formatMb(mem.rss),
      heapUsedMb: formatMb(mem.heapUsed),
      heapTotalMb: formatMb(mem.heapTotal),
      env: process.env.NODE_ENV || 'development',
    },
    domains: [
      { label: 'Website Resmi', host: getConfiguredOfficialHostname(), target: '/' },
      { label: 'Portal Sales', host: getConfiguredSalesHostname(), target: '/sales' },
      { label: 'Portal Admin Mitra', host: getConfiguredAdminHostname(), target: '/admin' },
      { label: 'Portal Developer GMS', host: getConfiguredDeveloperHostname(), target: '/developer' },
    ],
    services: {
      workerConfigured: Boolean(workerUrl),
      workerOk: Boolean(workerHealth?.ok),
      d1Ready: Boolean(workerHealth?.ok),
      gdriveReady: Boolean(workerHealth?.gdriveSiap),
      imagekitReady: Boolean(workerHealth?.imagekitSiap),
      hasEnvGasUrl,
      hasAccountGasUrl,
    },
  };
}

export default function DeveloperSistemRoute({
  loaderData,
}: Route.ComponentProps) {
  const { user, runtime, domains, services } = loaderData;

  return (
    <AdminLayout
      user={user}
      title="Status Layanan"
      subtitle="Runtime & integrasi"
    >
      <div className="space-y-4 sm:space-y-6">
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                Uptime Server
              </p>
              <Server className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-bold text-[var(--warna-teks-utama)]">
              {runtime.uptimeLabel}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
              Mode: {runtime.env}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                Runtime Node.js
              </p>
              <Cpu className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-bold font-mono text-[var(--warna-teks-utama)]">
              {runtime.nodeVersion}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
              Express + React Router
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                Heap Memory
              </p>
              <HardDrive className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-bold tabular-nums text-[var(--warna-teks-utama)]">
              {runtime.heapUsedMb}
            </p>
            <p className="mt-1 text-[11px] tabular-nums text-[var(--warna-teks-muted)]">
              Total Heap: {runtime.heapTotalMb}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
                RSS Memory
              </p>
              <HardDrive className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-bold tabular-nums text-[var(--warna-teks-utama)]">
              {runtime.rssMb}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
              Memori proses aktif
            </p>
          </Card>
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
                <Globe className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                <span>Pemetaan Domain Ekosistem</span>
              </CardTitle>
              <CardDescription>
                Routing otomatis berdasarkan subdomain aktif
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-[var(--warna-border)] p-0">
              {domains.map((item) => (
                <div
                  key={item.host}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[var(--warna-teks-utama)]">
                      {item.label}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--warna-teks-muted)]">
                      {item.host}
                    </p>
                  </div>
                  <Badge variant="accent">{item.target}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm sm:text-base">
                Kesiapan Integrasi Eksternal
              </CardTitle>
              <CardDescription>
                Pemeriksaan langsung layanan yang terhubung pada server ini
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-[var(--warna-border)] p-0">
              <div className="flex items-center justify-between px-5 py-3 text-xs">
                <span className="font-medium">Cloudflare Worker API</span>
                <Badge
                  variant={
                    services.workerOk
                      ? 'success'
                      : services.workerConfigured
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {services.workerOk
                    ? 'Online'
                    : services.workerConfigured
                      ? 'Tidak Merespons'
                      : 'Belum Dikonfigurasi'}
                </Badge>
              </div>
              <div className="flex items-center justify-between px-5 py-3 text-xs">
                <span className="font-medium">ImageKit CDN</span>
                <Badge variant={services.imagekitReady ? 'success' : 'default'}>
                  {services.imagekitReady ? 'Siap' : 'Tidak Aktif'}
                </Badge>
              </div>
              <div className="flex items-center justify-between px-5 py-3 text-xs">
                <span className="font-medium">Google Drive (Worker)</span>
                <Badge variant={services.gdriveReady ? 'success' : 'default'}>
                  {services.gdriveReady ? 'Siap' : 'Tidak Aktif'}
                </Badge>
              </div>
              <div className="flex items-center justify-between px-5 py-3 text-xs">
                <span className="font-medium">URL GAS Server (.env)</span>
                <Badge variant={services.hasEnvGasUrl ? 'success' : 'default'}>
                  {services.hasEnvGasUrl ? 'Terpasang' : 'Kosong'}
                </Badge>
              </div>
              <div className="flex items-center justify-between px-5 py-3 text-xs">
                <span className="font-medium">URL GAS Akun Anda</span>
                <Badge variant={services.hasAccountGasUrl ? 'success' : 'default'}>
                  {services.hasAccountGasUrl ? 'Aktif' : 'Belum Diatur'}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </AdminLayout>
  );
}
