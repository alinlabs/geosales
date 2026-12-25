import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Gauge,
  MapPinCheck,
  Navigation,
  Radar,
  RotateCcw,
  WifiOff,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  useToast,
} from '@/components';
import {
  DEFAULT_GPS_ROUTE_PREFS,
  GPS_INTERVAL_OPTIONS,
  readGpsRoutePrefs,
  saveGpsRoutePrefs,
  type GpsRoutePreferences,
  type GpsUpdateIntervalMinutes,
} from '@/lib/utilitas/portal-preferences';
import {
  clearOfflineGpsQueue,
  loadOfflineGpsQueue,
  saveSalesGpsPointsBatch,
} from '@/services/portal-extensions-db';
import { buildSyncedGpsPoints } from '@/services/sales-logic';
import { cn } from '@/lib/utilitas/cn';
import { SettingsRow, SettingsSwitch } from './settings-switch';

const EXISTING_CLIENT_RADIUS_OPTIONS = [50, 100, 150, 200, 300, 500] as const;
const NEW_CUSTOMER_RADIUS_OPTIONS = [35, 50, 75, 100, 150, 200, 300] as const;
const MANGKIR_RADIUS_OPTIONS = [25, 35, 50, 75, 100, 150] as const;
const MANGKIR_MINUTES_OPTIONS = [10, 15, 20, 30, 45, 60] as const;
const DWELL_MINUTES_OPTIONS = [3, 5, 10, 15, 20] as const;
const TRAFFIC_SPEED_OPTIONS = [8, 12, 15, 20] as const;
const NORMAL_SPEED_OPTIONS = [20, 25, 30, 40, 50] as const;
const DELAY_TOLERANCE_OPTIONS = [5, 10, 15, 20, 30, 45] as const;

export function TabGps({ isAdminView = false }: { isAdminView?: boolean }) {
  const { pushToast } = useToast();
  const [prefs, setPrefs] = useState<GpsRoutePreferences>(DEFAULT_GPS_ROUTE_PREFS);
  const [offlineCount, setOfflineCount] = useState(0);

  useEffect(() => {
    setPrefs(readGpsRoutePrefs());
    setOfflineCount(loadOfflineGpsQueue().length);
  }, []);

  function updatePrefs(patch: Partial<GpsRoutePreferences>, toastTitle?: string) {
    const saved = saveGpsRoutePrefs(patch);
    setPrefs(saved);
    if (toastTitle) {
      pushToast({
        status: 'sukses',
        title: toastTitle,
        description: `Pengaturan disimpan (interval ${saved.intervalMinutes} mnt, mangkir ${saved.mangkirMinutes} mnt / ${saved.mangkirRadiusMeters} m).`,
      });
    }
  }

  function handleReset() {
    const saved = saveGpsRoutePrefs(DEFAULT_GPS_ROUTE_PREFS);
    setPrefs(saved);
    pushToast({
      status: 'info',
      title: 'Pengaturan GPS Direset',
      description: 'Seluruh parameter kembali ke standar (klien 150 m, baru 100 m, mangkir 30 mnt / 50 m).',
    });
  }

  function handleFlushQueue() {
    const queued = loadOfflineGpsQueue();
    if (queued.length === 0) {
      pushToast({
        status: 'info',
        title: 'Antrean Kosong',
        description: 'Tidak ada titik GPS offline yang menunggu sinkronisasi.',
      });
      return;
    }
    try {
      const synced = buildSyncedGpsPoints(queued, new Date().toISOString());
      saveSalesGpsPointsBatch(synced);
      clearOfflineGpsQueue(new Set(queued.map((p) => p.id)));
      setOfflineCount(loadOfflineGpsQueue().length);
      pushToast({
        status: 'sukses',
        title: 'Riwayat Offline Disinkronkan',
        description: `${queued.length} titik GPS berhasil dikirim dengan waktu perekaman asli tetap utuh.`,
      });
    } catch {
      pushToast({
        status: 'error',
        title: 'Gagal Menyinkronkan',
        description: 'Coba lagi saat koneksi internet sudah stabil.',
      });
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
      {/* Interval Perekaman GPS */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            Interval Pembaruan Rute GPS
          </CardTitle>
          <CardDescription>
            Atur seberapa sering lokasi perangkat direkam untuk membentuk jejak perjalanan dan riwayat waktu sales.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SettingsRow
            title="Aktifkan perekaman rute otomatis"
            description="Merekam titik koordinat berkala selama sesi aplikasi aktif dan izin lokasi diberikan."
            control={
              <SettingsSwitch
                checked={prefs.enabled}
                onCheckedChange={(enabled) => {
                  updatePrefs({ enabled }, enabled ? 'Pelacakan GPS Aktif' : 'Pelacakan GPS Dijeda');
                  if (enabled && typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('gmg:gps-tracking-activate'));
                  }
                }}
                ariaLabel="Aktifkan perekaman rute otomatis"
                testId="gps-pref-enabled"
              />
            }
          />

          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
              Frekuensi Pengiriman Titik GPS
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {GPS_INTERVAL_OPTIONS.map((opt) => {
                const selected = prefs.intervalMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`gps-interval-${opt.value}`}
                    onClick={() =>
                      updatePrefs(
                        { intervalMinutes: opt.value as GpsUpdateIntervalMinutes },
                        `Interval Diubah: ${opt.label}`,
                      )
                    }
                    className={cn(
                      'flex cursor-pointer items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors',
                      selected
                        ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas)]/10 text-[var(--warna-teks-utama)]'
                        : 'border-[var(--warna-border)] bg-[var(--warna-permukaan)] text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-border-kuat)] hover:text-[var(--warna-teks-utama)]',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                        {opt.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
                        {opt.description}
                      </p>
                    </div>
                    {selected && (
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[var(--warna-border)] pt-3">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Perubahan langsung berlaku pada perangkat ini tanpa memuat ulang halaman.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
              className="shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Antrean Offline & Riwayat Waktu Asli */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            Antrean Offline & Waktu Asli
          </CardTitle>
          <CardDescription>
            Saat kuota habis atau sinyal putus, koordinat satelit disimpan beserta waktu perekaman aslinya lalu disinkronkan ketika kembali online.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SettingsRow
            title="Simpan riwayat GPS saat offline"
            description="Menahan koordinat di antrean lokal lengkap dengan jam rekam asli, bukan jam saat kirim ulang."
            control={
              <SettingsSwitch
                checked={prefs.offlineQueueEnabled}
                onCheckedChange={(offlineQueueEnabled) =>
                  updatePrefs(
                    { offlineQueueEnabled },
                    offlineQueueEnabled ? 'Antrean Offline Aktif' : 'Antrean Offline Dimatikan',
                  )
                }
                ariaLabel="Simpan riwayat GPS saat offline"
                testId="gps-pref-offline-queue"
              />
            }
          />

          <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--warna-teks-sekunder)]">Titik menunggu sinkronisasi</span>
              <Badge variant={offlineCount > 0 ? 'warning' : 'success'}>
                {offlineCount} titik
              </Badge>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--warna-teks-muted)]">
              Catatan perangkat: jika HP dimatikan atau aplikasi ditutup paksa, browser/PWA tidak dapat merekam GPS di latar belakang karena batasan sistem Android/iOS.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleFlushQueue}
              className="mt-3 w-full"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sinkronkan Antrean Sekarang</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Radius Checkpoint Customer Lama vs Customer Baru */}
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPinCheck className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            Radius Checkpoint Klien & Customer Baru
          </CardTitle>
          <CardDescription>
            Bedakan toleransi jarak check-in untuk kunjungan ke klien yang sudah terdaftar dan prospek / customer baru.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="gps-existing-client-radius"
              className="block text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Radius Customer Sudah Ada
            </label>
            <select
              id="gps-existing-client-radius"
              value={prefs.existingClientRadiusMeters}
              onChange={(e) =>
                updatePrefs(
                  { existingClientRadiusMeters: Number(e.target.value) },
                  'Radius Klien Lama Diperbarui',
                )
              }
              className="h-10 w-full rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            >
              {EXISTING_CLIENT_RADIUS_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m} meter{m === 150 ? ' (Standar)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Titik diam dalam radius ini dari pin klien atau presensi dianggap kunjungan sah.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gps-new-customer-radius"
              className="block text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Radius Customer Baru / Prospek
            </label>
            <select
              id="gps-new-customer-radius"
              value={prefs.newCustomerRadiusMeters}
              onChange={(e) =>
                updatePrefs(
                  { newCustomerRadiusMeters: Number(e.target.value) },
                  'Radius Customer Baru Diperbarui',
                )
              }
              className="h-10 w-full rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            >
              {NEW_CUSTOMER_RADIUS_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m} meter{m === 100 ? ' (Standar)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Lebih ketat untuk memastikan posisi canvassing atau checkpoint prospek baru akurat.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Standar Estimasi Waktu Tempuh & Keterlambatan */}
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            Estimasi Waktu Tempuh & Keterlambatan
          </CardTitle>
          <CardDescription>
            Digunakan untuk membandingkan estimasi seharusnya terhadap waktu tempuh real dan memicu kolom alasan sales.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="gps-normal-speed"
              className="block text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Kecepatan Normal Referensi
            </label>
            <select
              id="gps-normal-speed"
              value={prefs.normalAvgSpeedKmh}
              onChange={(e) =>
                updatePrefs(
                  { normalAvgSpeedKmh: Number(e.target.value) },
                  'Kecepatan Referensi Diperbarui',
                )
              }
              className="h-10 w-full rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            >
              {NORMAL_SPEED_OPTIONS.map((spd) => (
                <option key={spd} value={spd}>
                  {spd} km/jam{spd === 30 ? ' (Standar Kota)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Acuan estimasi bila durasi rute jalan online (OSRM) tidak tersedia.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gps-delay-tolerance"
              className="block text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Toleransi Keterlambatan
            </label>
            <select
              id="gps-delay-tolerance"
              value={prefs.delayToleranceMinutes}
              onChange={(e) =>
                updatePrefs(
                  { delayToleranceMinutes: Number(e.target.value) },
                  'Toleransi Keterlambatan Diperbarui',
                )
              }
              className="h-10 w-full rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            >
              {DELAY_TOLERANCE_OPTIONS.map((mnt) => (
                <option key={mnt} value={mnt}>
                  Maks. +{mnt} menit{mnt === 15 ? ' (Standar)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Melewati selisih ini, sistem meminta alasan keterlambatan dari sales.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Aturan Deteksi Mangkir & Macet */}
      <Card className="lg:col-span-12">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Radar className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            Aturan Deteksi Mangkir & Macet
          </CardTitle>
          <CardDescription>
            {isAdminView
              ? `Contoh aktif: berhenti ${prefs.mangkirMinutes} menit dalam radius ${prefs.mangkirRadiusMeters} meter di luar checkpoint klien (${prefs.existingClientRadiusMeters} m) atau customer baru (${prefs.newCustomerRadiusMeters} m) dianggap mangkir.`
              : `Berhenti ≥ ${prefs.mangkirMinutes} menit dalam radius ${prefs.mangkirRadiusMeters} meter di luar titik kunjungan klien/prospek akan ditandai sebagai indikasi mangkir.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <label
              htmlFor="gps-stationary-radius"
              className="block text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Radius Waktu Tunggu Mangkir
            </label>
            <select
              id="gps-stationary-radius"
              value={prefs.mangkirRadiusMeters}
              onChange={(e) =>
                updatePrefs(
                  { mangkirRadiusMeters: Number(e.target.value) },
                  'Radius Mangkir Diperbarui',
                )
              }
              className="h-10 w-full rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            >
              {MANGKIR_RADIUS_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m} meter{m === 50 ? ' (Standar)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Sebaran titik diam di lokasi yang sama di luar checkpoint resmi.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gps-mangkir-minutes"
              className="block text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Durasi Ambang Mangkir
            </label>
            <select
              id="gps-mangkir-minutes"
              value={prefs.mangkirMinutes}
              onChange={(e) =>
                updatePrefs(
                  { mangkirMinutes: Number(e.target.value) },
                  'Durasi Ambang Mangkir Diperbarui',
                )
              }
              className="h-10 w-full rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            >
              {MANGKIR_MINUTES_OPTIONS.map((mnt) => (
                <option key={mnt} value={mnt}>
                  ≥ {mnt} menit{mnt === 30 ? ' (Standar)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Melewati durasi ini di luar titik klien/customer baru ditandai mangkir.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gps-dwell-minutes"
              className="block text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Peringatan Diam Singkat
            </label>
            <select
              id="gps-dwell-minutes"
              value={prefs.minDwellMinutes}
              onChange={(e) =>
                updatePrefs(
                  { minDwellMinutes: Number(e.target.value) },
                  'Peringatan Diam Singkat Diperbarui',
                )
              }
              className="h-10 w-full rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            >
              {DWELL_MINUTES_OPTIONS.map((mnt) => (
                <option key={mnt} value={mnt}>
                  Minimal {mnt} menit{mnt === 5 ? ' (Standar)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Berhenti singkat sebelum ambang mangkir tetap dicatat untuk dicek.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gps-traffic-speed"
              className="block text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Batas Kecepatan Macet
            </label>
            <select
              id="gps-traffic-speed"
              value={prefs.trafficMaxSpeedKmh}
              onChange={(e) =>
                updatePrefs(
                  { trafficMaxSpeedKmh: Number(e.target.value) },
                  'Batas Kecepatan Macet Diperbarui',
                )
              }
              className="h-10 w-full rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            >
              {TRAFFIC_SPEED_OPTIONS.map((spd) => (
                <option key={spd} value={spd}>
                  ≤ {spd} km/jam{spd === 12 ? ' (Standar)' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Selama GPS terus maju lambat, sistem mengenalinya sebagai macet.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
