import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Users } from 'lucide-react';
import type { Route } from './+types/route';
import { AdminLayout, DataIoMenu, useToast } from '@/components';
import { fetchAdminUsersDirectory } from '@/lib/cloudflare/admin-directory-client';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  ROAD_CLASS_LABELS,
  ROUTE_SOURCE_LABELS,
  type ResolvedSalesRoute,
} from '@/lib/peta/road-routing';
import {
  DEFAULT_GPS_ROUTE_PREFS,
  readGpsRoutePrefs,
  subscribeGpsRoutePrefs,
  type GpsRoutePreferences,
} from '@/lib/utilitas/portal-preferences';
import { downloadMultiSheetXlsx } from '@/lib/utilitas/spreadsheet-io';
import {
  exportTablesToPdf,
  triggerJsonDownload,
} from '@/lib/utilitas/pdf-table-export';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import { loadOrSeedGeoMarketingPins } from '@/services/local-portal-db';
import {
  loadSalesDelayExplanations,
  loadSalesGpsPoints,
  loadSalesPresensiRecords,
  loadSalesVisitRecords,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import {
  analyzeGpsRoute,
  formatDurasiKerja,
  getTodayWibDateIso,
  isValidLatitudeLongitude,
  PRESENSI_TIPE_LABELS,
  ROUTE_STOP_STATUS_LABELS,
  VISIT_STATUS_LABELS,
} from '@/services/sales-logic';
import { mergeSalesTeamProfiles } from '@/services/sales-team-logic';
import type {
  GeoMarketingPin,
  SalesDelayExplanationRecord,
  SalesGpsPointRecord,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';
import { SalesRouteMonitorView } from '../sales/components/sales-route-monitor-view';

export function meta() {
  return adminNoIndexMeta('Rute Sales — Sales Team', {
    description:
      'Pemantauan rute perjalanan, jejak GPS, verifikasi titik singgah, kemacetan, dan ketepatan waktu tim sales.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'rute:read');
  const dir = await fetchAdminUsersDirectory({ request, session });
  return { user: session.user, directoryUsers: dir.users };
}

export default function ManagementRuteSalesPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, directoryUsers } = loaderData;
  const { pushFeedback } = useToast();
  const todayIso = useMemo(() => getTodayWibDateIso(), []);

  const [search, setSearch] = useState('');
  const [filterTanggal, setFilterTanggal] = useState(todayIso);
  const [selectedSalesId, setSelectedSalesId] = useState<string>('semua');
  const [gpsPrefs, setGpsPrefs] = useState<GpsRoutePreferences>(DEFAULT_GPS_ROUTE_PREFS);
  const [resolvedRouteSnapshot, setResolvedRouteSnapshot] =
    useState<ResolvedSalesRoute | null>(null);

  const [presensi, setPresensi] = useState<SalesPresensiRecord[]>([]);
  const [visits, setVisits] = useState<SalesVisitRecord[]>([]);
  const [gpsPoints, setGpsPoints] = useState<SalesGpsPointRecord[]>([]);
  const [delayExplanations, setDelayExplanations] = useState<
    SalesDelayExplanationRecord[]
  >([]);
  const [pins, setPins] = useState<GeoMarketingPin[]>([]);

  useEffect(() => {
    setGpsPrefs(readGpsRoutePrefs());
    const unsubPrefs = subscribeGpsRoutePrefs(setGpsPrefs);
    const sync = () => {
      setPresensi(loadSalesPresensiRecords());
      setVisits(loadSalesVisitRecords());
      setGpsPoints(loadSalesGpsPoints());
      setDelayExplanations(loadSalesDelayExplanations());
    };
    sync();
    void loadOrSeedGeoMarketingPins().then((loaded) => setPins(loaded));
    const unsubData = subscribePortalExtensions(
      ['presensi', 'visits', 'gpsTrail', 'delayExplanations'],
      sync,
    );
    return () => {
      unsubPrefs();
      unsubData();
    };
  }, []);

  const salesOptions = useMemo(
    () =>
      mergeSalesTeamProfiles({
        directoryUsers,
        presensi,
        visits,
        gpsPoints,
        targetDate: filterTanggal || todayIso,
      }).map((m) => ({ id: m.id, nama: m.nama })),
    [directoryUsers, presensi, visits, gpsPoints, filterTanggal, todayIso],
  );

  const filteredGpsPoints = useMemo(() => {
    return gpsPoints.filter((g) => {
      if (filterTanggal && g.tanggal !== filterTanggal) return false;
      if (selectedSalesId !== 'semua' && g.userId !== selectedSalesId) return false;
      return true;
    });
  }, [gpsPoints, filterTanggal, selectedSalesId]);

  const filteredVisits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits.filter((v) => {
      if (filterTanggal && v.jadwalTanggal !== filterTanggal) return false;
      if (selectedSalesId !== 'semua' && v.userId !== selectedSalesId) return false;
      if (!q) return true;
      return (
        v.userNama.toLowerCase().includes(q) ||
        v.klienNama.toLowerCase().includes(q) ||
        v.alamat.toLowerCase().includes(q)
      );
    });
  }, [visits, filterTanggal, selectedSalesId, search]);

  async function handleExportExcel() {
    try {
      const updateLocations = presensi
        .filter((p) => {
          if (filterTanggal && p.tanggal !== filterTanggal) return false;
          if (selectedSalesId !== 'semua' && p.userId !== selectedSalesId) return false;
          return isValidLatitudeLongitude(p.latitude, p.longitude);
        })
        .map((p) => ({
          id: p.id,
          label: `Lokasi ${PRESENSI_TIPE_LABELS[p.tipe]}`,
          latitude: p.latitude,
          longitude: p.longitude,
        }));
      const analysis = analyzeGpsRoute(
        filteredGpsPoints,
        filteredVisits,
        pins,
        updateLocations,
        {
          mangkirRadiusMeters: gpsPrefs.mangkirRadiusMeters,
          mangkirMinutes: gpsPrefs.mangkirMinutes,
          existingClientRadiusMeters: gpsPrefs.existingClientRadiusMeters,
          newCustomerRadiusMeters: gpsPrefs.newCustomerRadiusMeters,
          minDwellMinutes: gpsPrefs.minDwellMinutes,
          trafficMaxSpeedKmh: gpsPrefs.trafficMaxSpeedKmh,
        },
      );
      await downloadMultiSheetXlsx(`rute-sales-${filterTanggal || todayIso}.xlsx`, [
        {
          name: 'Jejak GPS & Stop',
          columns: [
            { header: 'Urutan Stop', key: 'urutan', width: 12 },
            { header: 'Lokasi / Kesesuaian', key: 'lokasi', width: 32 },
            { header: 'Status Verifikasi', key: 'status', width: 26 },
            { header: 'Mulai (WIB)', key: 'mulai', width: 22 },
            { header: 'Selesai (WIB)', key: 'selesai', width: 22 },
            { header: 'Durasi (Menit)', key: 'durasi', width: 16 },
            { header: 'Jumlah Titik GPS', key: 'points', width: 16 },
            { header: 'Latitude', key: 'lat', width: 14 },
            { header: 'Longitude', key: 'lon', width: 14 },
          ],
          rows: analysis.stops.map((s) => ({
            urutan: s.urutan,
            lokasi: s.matchedLabel,
            status: ROUTE_STOP_STATUS_LABELS[s.matchStatus],
            mulai: formatTanggalWaktuWib(s.startIso),
            selesai: formatTanggalWaktuWib(s.endIso),
            durasi: s.durasiMenit,
            points: s.pointCount,
            lat: s.latitude,
            lon: s.longitude,
          })),
        },
        {
          name: 'Rute Jalan Terdeteksi',
          columns: [
            { header: 'Urutan', key: 'urutan', width: 10 },
            { header: 'Nama Ruas Jalan', key: 'nama', width: 34 },
            { header: 'Referensi', key: 'ref', width: 14 },
            { header: 'Jenis Jalan', key: 'kelas', width: 24 },
            { header: 'Jarak (km)', key: 'jarak', width: 14 },
            { header: 'Estimasi (Menit)', key: 'durasi', width: 16 },
            { header: 'Sumber Deteksi', key: 'sumber', width: 30 },
          ],
          rows: (resolvedRouteSnapshot?.roads ?? []).map((r, idx) => ({
            urutan: idx + 1,
            nama: r.name,
            ref: r.ref || '-',
            kelas: ROAD_CLASS_LABELS[r.roadClass],
            jarak: r.distanceKm,
            durasi: r.durationMinutes,
            sumber: resolvedRouteSnapshot
              ? ROUTE_SOURCE_LABELS[resolvedRouteSnapshot.source]
              : '-',
          })),
        },
        {
          name: 'Rute Kunjungan',
          columns: [
            { header: 'Tanggal', key: 'tanggal', width: 14 },
            { header: 'Urutan', key: 'urutan', width: 10 },
            { header: 'Jam Rencana', key: 'jam', width: 14 },
            { header: 'Nama Sales', key: 'sales', width: 24 },
            { header: 'Nama Klien', key: 'klien', width: 28 },
            { header: 'Status', key: 'status', width: 18 },
            { header: 'Alamat', key: 'alamat', width: 32 },
          ],
          rows: filteredVisits.map((v) => ({
            tanggal: v.jadwalTanggal,
            urutan: v.urutan,
            jam: v.jamRencana,
            sales: v.userNama,
            klien: v.klienNama,
            status: VISIT_STATUS_LABELS[v.status],
            alamat: v.alamat || '-',
          })),
        },
      ]);
      pushFeedback({
        ok: true,
        message: 'Rekap Rute Sales & Jejak GPS berhasil diekspor ke Excel.',
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal mengekspor data Rute Sales.',
      });
    }
  }

  function handleExportJson() {
    triggerJsonDownload(
      {
        exportedAt: new Date().toISOString(),
        tanggal: filterTanggal,
        gpsPoints: filteredGpsPoints,
        kunjungan: filteredVisits,
        rute: resolvedRouteSnapshot,
      },
      `rute-sales-${filterTanggal}.json`,
    );
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      title: 'JSON Diekspor',
      message: 'Rekap Rute Sales berhasil diekspor ke JSON.',
    });
  }

  async function handleExportPdf() {
    try {
      await exportTablesToPdf({
        title: 'Rute & Jejak GPS Sales',
        subtitle: `Tanggal ${filterTanggal}`,
        fileName: `rute-sales-${filterTanggal}.pdf`,
        sections: [
          {
            title: 'Rute Kunjungan',
            headers: ['Urut', 'Jam', 'Sales', 'Klien', 'Status'],
            rows: filteredVisits.map((v) => [
              v.urutan,
              v.jamRencana,
              v.userNama,
              v.klienNama,
              VISIT_STATUS_LABELS[v.status],
            ]),
          },
          ...(resolvedRouteSnapshot?.roads.length
            ? [
                {
                  title: 'Ruas Jalan Terdeteksi',
                  headers: ['#', 'Nama Jalan', 'Jenis', 'Jarak', 'Estimasi'],
                  rows: resolvedRouteSnapshot.roads.map((r, i) => [
                    i + 1,
                    r.name,
                    ROAD_CLASS_LABELS[r.roadClass],
                    `${r.distanceKm} km`,
                    formatDurasiKerja(r.durationMinutes),
                  ]),
                },
              ]
            : []),
        ],
      });
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        title: 'PDF Diekspor',
        message: 'Rekap Rute Sales berhasil diekspor ke PDF.',
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal mengekspor PDF Rute Sales.',
      });
    }
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Internal', href: '/admin' },
        { label: 'Sales Team' },
        { label: 'Rute Sales' },
      ]}
      title="Rute Sales"
      subtitle="Peta jejak GPS & kunjungan"
      headerSearch={{
        value: search,
        onChange: setSearch,
        placeholder: 'Cari nama sales, klien, atau alamat kunjungan...',
        onReset: () => {
          setSearch('');
          setSelectedSalesId('semua');
          setFilterTanggal(todayIso);
        },
      }}
      actions={
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            to="/admin/sales"
            aria-label="Daftar Sales"
            title="Daftar Sales"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/45 p-0 text-xs font-medium text-white transition-colors hover:bg-white/10 sm:w-auto sm:gap-1.5 sm:px-3 whitespace-nowrap"
          >
            <Users className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Daftar Sales</span>
          </Link>
          <DataIoMenu
            mode="export"
            tone="onRed"
            label="Ekspor"
            testId="rute-export-menu"
            onSelectExcel={() => void handleExportExcel()}
            onSelectJson={handleExportJson}
            onSelectPdf={() => void handleExportPdf()}
          />
        </div>
      }
    >
      <SalesRouteMonitorView
        user={user}
        presensi={presensi}
        visits={visits}
        gpsPoints={gpsPoints}
        delayExplanations={delayExplanations}
        onDelayExplanationsChanged={setDelayExplanations}
        pins={pins}
        filterTanggal={filterTanggal}
        onChangeTanggal={setFilterTanggal}
        selectedSalesId={selectedSalesId}
        onChangeSalesId={setSelectedSalesId}
        salesOptions={salesOptions}
        searchQuery={search}
        onSnapshotChange={(snap) => setResolvedRouteSnapshot(snap.resolvedRoute)}
      />
    </AdminLayout>
  );
}
