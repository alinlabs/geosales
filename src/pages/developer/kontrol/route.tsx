import { useState, type FormEvent } from 'react';
import { ShieldAlert, Sliders } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Textarea,
  useToast,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import type { TrafficControlConfig } from '@/lib/developer/traffic-metrics';
import { getTrafficControls } from '@/services/traffic-monitor';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';

export function meta() {
  return adminNoIndexMeta('Kontrol & Akses — Developer GMS');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'traffic:manage');
  return {
    user: session.user,
    initialControls: getTrafficControls(),
  };
}

export default function DeveloperKontrolRoute({
  loaderData,
}: Route.ComponentProps) {
  const { user, initialControls } = loaderData;
  const { pushToast } = useToast();
  const [controls, setControls] = useState<TrafficControlConfig>(initialControls);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminFetch('/api/developer/traffic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: 'update_controls',
          trackingEnabled: controls.trackingEnabled,
          maintenanceOfficial: controls.maintenanceOfficial,
          maintenanceSales: controls.maintenanceSales,
          maintenanceAdmin: controls.maintenanceAdmin,
          maintenanceMessage: controls.maintenanceMessage,
          slowThresholdMs: controls.slowThresholdMs,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        controls?: TrafficControlConfig;
      } | null;
      if (!res.ok || !data?.ok || !data.controls) {
        pushToast({
          status: 'error',
          title: 'Gagal Menyimpan Kontrol',
          description: data?.message || 'Pengaturan gagal diperbarui.',
        });
        return;
      }
      setControls(data.controls);
      pushToast({
        status: 'sukses',
        title: 'Kontrol Diperbarui',
        description: data.message || 'Pengaturan kontrol domain dan traffic disimpan.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminLayout
      user={user}
      title="Kontrol Akses"
      subtitle="Traffic & maintenance"
    >
      <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
        <Alert variant="info">
          Perubahan mode pemeliharaan langsung berlaku pada server aktif. Rute{' '}
          <strong>/developer</strong>, halaman <strong>/auth</strong>, dan API
          internal tetap dapat diakses agar tim IT tidak terkunci.
        </Alert>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
              <ShieldAlert className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>Mode Pemeliharaan Area Portal</span>
            </CardTitle>
            <CardDescription>
              Aktifkan sementara saat migrasi atau perbaikan pada masing-masing rute portal.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--warna-border)] p-0">
            {(
              [
                {
                  key: 'maintenanceOfficial' as const,
                  title: '/ (Website Resmi)',
                  desc: 'Website resmi profil perusahaan & katalog PT Galaksi Mitra Gemilang.',
                },
                {
                  key: 'maintenanceSales' as const,
                  title: '/sales (Portal Sales)',
                  desc: 'Portal kerja tim sales lapangan (presensi, rute, klien, penawaran).',
                },
                {
                  key: 'maintenanceAdmin' as const,
                  title: '/admin (Portal Manajemen)',
                  desc: 'Portal manajemen / admin mitra Geo Mitra Sales.',
                },
              ] as const
            ).map((item) => {
              const active = controls[item.key];
              return (
                <div
                  key={item.key}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-mono text-xs font-semibold text-[var(--warna-teks-utama)]">
                        {item.title}
                      </p>
                      <Badge variant={active ? 'danger' : 'success'}>
                        {active ? 'Pemeliharaan' : 'Normal'}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--warna-teks-muted)]">
                      {item.desc}
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) =>
                        setControls((prev) => ({
                          ...prev,
                          [item.key]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-[var(--warna-aksen-emas-bg)]"
                    />
                    <span>{active ? 'Aktif' : 'Nonaktif'}</span>
                  </label>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
              <Sliders className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>Telemetri &amp; Pesan Pemeliharaan</span>
            </CardTitle>
            <CardDescription>
              Atur sensitivitas latensi lambat dan teks informasi untuk pengunjung.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] px-4 py-3 text-xs">
              <div>
                <p className="font-semibold text-[var(--warna-teks-utama)]">
                  Aktifkan Pencatatan Traffic HTTP
                </p>
                <p className="text-[var(--warna-teks-muted)]">
                  Simpan ringkasan permintaan non-aset ke buffer memori server (maks 2.000 entri).
                </p>
              </div>
              <input
                type="checkbox"
                checked={controls.trackingEnabled}
                onChange={(e) =>
                  setControls((prev) => ({
                    ...prev,
                    trackingEnabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[var(--warna-aksen-emas-bg)]"
              />
            </label>

            <Input
              label="Ambang Latensi Lambat (ms)"
              type="number"
              min={100}
              max={10000}
              step={50}
              value={String(controls.slowThresholdMs)}
              onChange={(e) =>
                setControls((prev) => ({
                  ...prev,
                  slowThresholdMs: Number(e.target.value) || 800,
                }))
              }
              hint="Request dengan durasi melebihi angka ini dihitung sebagai request lambat."
            />

            <Textarea
              label="Pesan Pemeliharaan (HTTP 503)"
              value={controls.maintenanceMessage}
              onChange={(e) =>
                setControls((prev) => ({
                  ...prev,
                  maintenanceMessage: e.target.value,
                }))
              }
              rows={3}
              maxLength={320}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-[var(--warna-teks-muted)]">
                {controls.updatedByEmail
                  ? `Terakhir diubah oleh ${controls.updatedByEmail} (${formatTanggalWaktuWib(controls.updatedAtIso, { includeSeconds: false, shortMonth: true })})`
                  : 'Menggunakan pengaturan awal server.'}
              </p>
              <Button
                type="submit"
                size="sm"
                isLoading={saving}
                data-testid="dev-save-controls-btn"
              >
                Simpan Pengaturan
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </AdminLayout>
  );
}
