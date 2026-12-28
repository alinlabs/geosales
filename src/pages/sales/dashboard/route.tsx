import { useEffect, useMemo, useState } from 'react';
import { Link, useRouteLoaderData } from 'react-router';
import {
  Building2,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  MapPin,
  Navigation,
  Route as RouteIcon,
  Settings,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Badge,
  buttonVariants,
  Card,
  useToast,
} from '@/components';
import {
  resolveSalesPortalPath,
  type HostRole,
} from '@/lib/keamanan/admin-host';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { formatTanggalSingkatWib, formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import { loadOrSeedGeoMarketingPins } from '@/services/local-portal-db';
import {
  loadSalesAreaCoverages,
  loadSalesPresensiRecords,
  loadSalesVisitRecords,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import {
  DEFAULT_SALES_AREA_COVERAGES,
  inferAreaRegionFromLabel,
  normalizeSalesAreaList,
  type SalesAreaCoverageRecord,
} from '@/services/sales-team-logic';
import {
  computeTodayPresensiStatus,
  formatDurasiKerja,
  getTodayWibDateIso,
  STATUS_KERJA_LABELS,
  VISIT_STATUS_LABELS,
} from '@/services/sales-logic';
import type {
  GeoMarketingPin,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Dashboard Sales — Geo Mitra Sales');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'sales:access');
  return { user: session.user };
}

export default function SalesDashboardPage({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
  const hostRole = useRouteLoaderData<{ hostRole?: HostRole }>('root')?.hostRole;
  const isCleanSalesHost = hostRole === 'sales';
  const salesPath = (path: string) => resolveSalesPortalPath(path, hostRole);
  const { pushFeedback } = useToast();
  const todayIso = useMemo(() => getTodayWibDateIso(), []);

  const [presensi, setPresensi] = useState<SalesPresensiRecord[]>([]);
  const [visits, setVisits] = useState<SalesVisitRecord[]>([]);
  const [pins, setPins] = useState<GeoMarketingPin[]>([]);
  const [areaCoverages, setAreaCoverages] = useState<SalesAreaCoverageRecord[]>([]);

  useEffect(() => {
    const syncLocal = () => {
      setPresensi(loadSalesPresensiRecords());
      setVisits(loadSalesVisitRecords());
      setAreaCoverages(loadSalesAreaCoverages());
    };
    syncLocal();
    void loadOrSeedGeoMarketingPins().then((loaded) => setPins(loaded));
    return subscribePortalExtensions(
      ['presensi', 'visits', 'salesAreas'],
      syncLocal,
    );
  }, []);

  const myAreas = useMemo(() => {
    const saved = areaCoverages.find((c) => c.userId === user.id);
    if (saved) return saved.areas;
    return normalizeSalesAreaList(DEFAULT_SALES_AREA_COVERAGES[user.id] ?? []);
  }, [areaCoverages, user.id]);

  const myAreaRegions = useMemo(() => {
    const set = new Set<string>();
    for (const area of myAreas) set.add(inferAreaRegionFromLabel(area));
    return Array.from(set);
  }, [myAreas]);

  const myPresensiStatus = useMemo(
    () => computeTodayPresensiStatus(presensi, user.id, todayIso),
    [presensi, user.id, todayIso],
  );

  const myTodayVisits = useMemo(
    () =>
      visits
        .filter((v) => v.userId === user.id && v.jadwalTanggal === todayIso)
        .sort((a, b) => a.urutan - b.urutan),
    [visits, user.id, todayIso],
  );

  const myVisitHistory = useMemo(
    () =>
      visits
        .filter((v) => v.userId === user.id)
        .sort((a, b) => {
          const byDate = b.jadwalTanggal.localeCompare(a.jadwalTanggal);
          if (byDate !== 0) return byDate;
          return (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '');
        })
        .slice(0, 6),
    [visits, user.id],
  );

  const completedCount = myTodayVisits.filter((v) => v.status === 'selesai').length;
  const activeVisit = myTodayVisits.find((v) => v.status === 'check_in');
  const nextVisits = myTodayVisits.filter(
    (v) => v.status === 'direncanakan' || v.status === 'check_in',
  );

  const myRecentPresensi = useMemo(
    () => presensi.filter((p) => p.userId === user.id).slice(0, 5),
    [presensi, user.id],
  );

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[{ label: 'Portal Sales' }, { label: 'Dashboard' }]}
      title={`Halo, ${user.nama.split(' ')[0]}`}
      subtitle={formatTanggalSingkatWib(todayIso)}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (typeof navigator === 'undefined' || !navigator.geolocation) {
                pushFeedback({
                  ok: false,
                  message: 'Browser ini tidak mendukung akses lokasi GPS.',
                });
                return;
              }
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  window.dispatchEvent(
                    new CustomEvent('gmg:gps-tracking-activate'),
                  );
                  pushFeedback({
                    ok: true,
                    message: `Lokasi aktif (akurasi ±${Math.round(pos.coords.accuracy)} m).`,
                  });
                },
                () => {
                  pushFeedback({
                    ok: false,
                    message: 'Izin lokasi ditolak atau sinyal GPS belum tersedia.',
                  });
                },
                { enableHighAccuracy: true, timeout: 10000 },
              );
            }}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>Aktifkan Lokasi</span>
          </button>
          <Link
            to={salesPath('/sales/presensi')}
            reloadDocument={isCleanSalesHost}
            className={buttonVariants({ variant: 'primary', size: 'sm' })}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>{myPresensiStatus.sudahMasuk ? 'Presensi Pulang' : 'Presensi Masuk'}</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--warna-teks-muted)]">Presensi Hari Ini</p>
              <Clock className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-semibold text-[var(--warna-teks-utama)]">
              {myPresensiStatus.sudahPulang
                ? 'Selesai'
                : myPresensiStatus.sudahMasuk
                  ? 'Sudah Masuk'
                  : 'Belum Absen'}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
              Durasi: {formatDurasiKerja(myPresensiStatus.durasiMenit)}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--warna-teks-muted)]">Kunjungan Hari Ini</p>
              <RouteIcon className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-semibold text-[var(--warna-teks-utama)] tabular-nums">
              {completedCount} / {myTodayVisits.length}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
              {activeVisit
                ? `Sedang di: ${activeVisit.klienNama}`
                : 'Belum ada kunjungan aktif'}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--warna-teks-muted)]">Database Klien</p>
              <Building2 className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-semibold text-[var(--warna-teks-utama)] tabular-nums">
              {pins.length}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
              Tersinkron dengan Admin
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--warna-teks-muted)]">Riwayat Presensi</p>
              <CheckCircle2 className="h-4 w-4 text-[var(--warna-sukses)]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-semibold text-[var(--warna-teks-utama)] tabular-nums">
              {presensi.filter((p) => p.userId === user.id).length}
            </p>
            <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
              Total catatan GPS & foto
            </p>
          </Card>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Link
            to={salesPath('/sales/presensi')}
            reloadDocument={isCleanSalesHost}
            className="flex flex-col gap-2 rounded-xl border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 transition hover:border-[var(--warna-aksen-emas)]"
          >
            <Camera className="h-5 w-5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Presensi GPS
            </span>
            <span className="text-[11px] text-[var(--warna-teks-muted)]">
              Check-in/out dengan koordinat &amp; foto
            </span>
          </Link>
          <Link
            to={salesPath('/sales/rute')}
            reloadDocument={isCleanSalesHost}
            className="flex flex-col gap-2 rounded-xl border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 transition hover:border-[var(--warna-aksen-emas)]"
          >
            <Navigation className="h-5 w-5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Rute Kunjungan
            </span>
            <span className="text-[11px] text-[var(--warna-teks-muted)]">
              Atur urutan titik &amp; check-in klien
            </span>
          </Link>
          <Link
            to={salesPath('/sales/klien')}
            reloadDocument={isCleanSalesHost}
            className="flex flex-col gap-2 rounded-xl border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 transition hover:border-[var(--warna-aksen-emas)]"
          >
            <MapPin className="h-5 w-5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Database Klien
            </span>
            <span className="text-[11px] text-[var(--warna-teks-muted)]">
              Prospek &amp; catatan kunjungan bersama
            </span>
          </Link>
          <Link
            to={salesPath('/sales/penawaran')}
            reloadDocument={isCleanSalesHost}
            className="flex flex-col gap-2 rounded-xl border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 transition hover:border-[var(--warna-aksen-emas)]"
          >
            <FileSpreadsheet className="h-5 w-5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Penawaran Harga
            </span>
            <span className="text-[11px] text-[var(--warna-teks-muted)]">
              Hitung margin dari katalog produk
            </span>
          </Link>
          <Link
            to={salesPath('/sales/pengaturan')}
            reloadDocument={isCleanSalesHost}
            className="col-span-2 flex flex-col gap-2 rounded-xl border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 transition hover:border-[var(--warna-aksen-emas)] sm:col-span-1"
          >
            <Settings className="h-5 w-5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Pengaturan
            </span>
            <span className="text-[11px] text-[var(--warna-teks-muted)]">
              Profil akun, tampilan &amp; preferensi GPS
            </span>
          </Link>
        </div>

        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                Wilayah Tugas Anda
              </h2>
            </div>
            <Link
              to={salesPath('/sales/klien')}
              reloadDocument={isCleanSalesHost}
              className="text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline"
            >
              Filter Klien di Wilayah Ini
            </Link>
          </div>
          {myAreas.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--warna-teks-muted)]">
              Belum ada area wilayah tugas spesifik yang ditetapkan untuk akun ini. Hubungi Admin untuk penugasan area.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {myAreaRegions.map((reg) => (
                <Badge key={reg} variant="accent">
                  {reg}
                </Badge>
              ))}
              {myAreas.map((area) => (
                <Badge key={area} variant="default">
                  {area}
                </Badge>
              ))}
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                  Jadwal &amp; Riwayat Kunjungan Anda
                </h2>
              </div>
              <Link
                to={salesPath('/sales/rute')}
                reloadDocument={isCleanSalesHost}
                className="text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline"
              >
                Kelola Rute
              </Link>
            </div>
            {nextVisits.length === 0 && myVisitHistory.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--warna-teks-muted)]">
                Belum ada kunjungan tersisa untuk hari ini. Tambahkan titik kunjungan di menu Rute Kunjungan.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--warna-border)]">
                {(nextVisits.length > 0 ? nextVisits : myVisitHistory).slice(0, 6).map((visit) => (
                  <li key={visit.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {visit.fotoUrl && (
                        <img
                          src={visit.fotoUrl}
                          alt={`Dokumentasi ${visit.klienNama}`}
                          className="h-10 w-12 shrink-0 rounded-lg border border-[var(--warna-border)] object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--warna-teks-utama)]">
                          #{visit.urutan} · {visit.klienNama}
                        </p>
                        <p className="truncate text-xs text-[var(--warna-teks-muted)]">
                          {visit.jadwalTanggal} · {visit.jamRencana} WIB · {visit.alamat || 'Alamat belum diisi'}
                        </p>
                        {visit.hasilKunjungan && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--warna-teks-sekunder)]">
                            {visit.hasilKunjungan}
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge
                      variant={
                        visit.status === 'selesai'
                          ? 'success'
                          : visit.status === 'check_in'
                            ? 'warning'
                            : 'default'
                      }
                    >
                      {VISIT_STATUS_LABELS[visit.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                  Presensi Terakhir Anda
                </h2>
              </div>
              <Link
                to={salesPath('/sales/presensi')}
                reloadDocument={isCleanSalesHost}
                className="text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline"
              >
                Lihat Semua
              </Link>
            </div>
            {myRecentPresensi.length === 0 ? (
              <p className="mt-4 text-xs text-[var(--warna-teks-muted)]">
                Belum ada catatan presensi. Lakukan Presensi Masuk pertama Anda dengan GPS dan foto.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--warna-border)]">
                {myRecentPresensi.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {item.fotoUrl && (
                        <img
                          src={item.fotoUrl}
                          alt={`Foto ${item.tipe} ${item.userNama}`}
                          className="h-10 w-10 shrink-0 rounded-lg border border-[var(--warna-border)] object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--warna-teks-utama)]">
                          {item.tipe === 'masuk' ? 'Masuk' : 'Pulang'} · {STATUS_KERJA_LABELS[item.statusKerja]}
                        </p>
                        <p className="truncate text-xs text-[var(--warna-teks-muted)]">
                          {formatTanggalWaktuWib(item.timestampIso)}
                        </p>
                      </div>
                    </div>
                    <Badge variant={item.tipe === 'masuk' ? 'success' : 'accent'}>
                      {item.tipe === 'masuk' ? 'Masuk' : 'Pulang'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
