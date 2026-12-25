import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Route as RouteIcon, Users } from 'lucide-react';
import type { Route } from './+types/route';
import { AdminLayout, DataIoMenu, Select, useToast } from '@/components';
import { fetchAdminUsersDirectory } from '@/lib/cloudflare/admin-directory-client';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  exportTablesToPdf,
  triggerJsonDownload,
} from '@/lib/utilitas/pdf-table-export';
import { downloadMultiSheetXlsx } from '@/lib/utilitas/spreadsheet-io';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import {
  loadSalesPresensiRecords,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import {
  getTodayWibDateIso,
  PRESENSI_TIPE_LABELS,
  STATUS_KERJA_LABELS,
} from '@/services/sales-logic';
import { mergeSalesTeamProfiles } from '@/services/sales-team-logic';
import type { SalesPresensiRecord } from '@/types/blueprint';
import { SalesPresensiView } from '../sales/components/sales-presensi-view';

export function meta() {
  return adminNoIndexMeta('Presensi Sales — Sales Team', {
    description:
      'Pemantauan kehadiran masuk dan pulang, verifikasi foto lapangan, dan koordinat presensi tim sales.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'presensi:read_all');
  const dir = await fetchAdminUsersDirectory({ request, session });
  return { user: session.user, directoryUsers: dir.users };
}

export default function ManagementPresensiSalesPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, directoryUsers } = loaderData;
  const { pushFeedback } = useToast();
  const todayIso = useMemo(() => getTodayWibDateIso(), []);

  const [search, setSearch] = useState('');
  const [filterTanggal, setFilterTanggal] = useState(todayIso);
  const [selectedSalesId, setSelectedSalesId] = useState<string>('semua');
  const [filterTipe, setFilterTipe] = useState<'semua' | 'masuk' | 'pulang'>('semua');

  const [presensi, setPresensi] = useState<SalesPresensiRecord[]>([]);

  useEffect(() => {
    const sync = () => {
      setPresensi(loadSalesPresensiRecords());
    };
    sync();
    return subscribePortalExtensions(['presensi'], sync);
  }, []);

  const salesOptions = useMemo(
    () =>
      mergeSalesTeamProfiles({
        directoryUsers,
        presensi,
        visits: [],
        gpsPoints: [],
        targetDate: filterTanggal || todayIso,
      }).map((m) => ({ id: m.id, nama: m.nama })),
    [directoryUsers, presensi, filterTanggal, todayIso],
  );

  const filteredPresensi = useMemo(() => {
    const q = search.trim().toLowerCase();
    return presensi.filter((item) => {
      if (filterTanggal && item.tanggal !== filterTanggal) return false;
      if (selectedSalesId !== 'semua' && item.userId !== selectedSalesId) return false;
      if (filterTipe !== 'semua' && item.tipe !== filterTipe) return false;
      if (!q) return true;
      return (
        item.userNama.toLowerCase().includes(q) ||
        item.userEmail.toLowerCase().includes(q) ||
        item.alamatRingkas.toLowerCase().includes(q) ||
        item.catatan.toLowerCase().includes(q)
      );
    });
  }, [presensi, filterTanggal, selectedSalesId, filterTipe, search]);

  async function handleExportExcel() {
    try {
      await downloadMultiSheetXlsx(`presensi-sales-${filterTanggal || todayIso}.xlsx`, [
        {
          name: 'Presensi Sales',
          columns: [
            { header: 'Tanggal', key: 'tanggal', width: 14 },
            { header: 'Waktu (WIB)', key: 'waktu', width: 22 },
            { header: 'Nama Sales', key: 'nama', width: 24 },
            { header: 'Email', key: 'email', width: 26 },
            { header: 'Jenis', key: 'tipe', width: 16 },
            { header: 'Status Kerja', key: 'status', width: 20 },
            { header: 'Latitude', key: 'lat', width: 14 },
            { header: 'Longitude', key: 'lon', width: 14 },
            { header: 'Lokasi', key: 'lokasi', width: 28 },
            { header: 'Catatan', key: 'catatan', width: 32 },
            { header: 'URL Foto', key: 'foto', width: 42 },
          ],
          rows: filteredPresensi.map((r) => ({
            tanggal: r.tanggal,
            waktu: formatTanggalWaktuWib(r.timestampIso),
            nama: r.userNama,
            email: r.userEmail,
            tipe: PRESENSI_TIPE_LABELS[r.tipe],
            status: STATUS_KERJA_LABELS[r.statusKerja],
            lat: r.latitude,
            lon: r.longitude,
            lokasi: r.alamatRingkas || '-',
            catatan: r.catatan || '-',
            foto: r.fotoUrl,
          })),
        },
      ]);
      pushFeedback({
        ok: true,
        message: 'Data Presensi Sales berhasil diekspor ke Excel.',
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal mengekspor data Presensi Sales.',
      });
    }
  }

  function handleExportJson() {
    triggerJsonDownload(
      {
        exportedAt: new Date().toISOString(),
        tanggal: filterTanggal,
        presensi: filteredPresensi,
      },
      `presensi-sales-${filterTanggal}.json`,
    );
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      title: 'JSON Diekspor',
      message: 'Data Presensi Sales berhasil diekspor ke JSON.',
    });
  }

  async function handleExportPdf() {
    try {
      await exportTablesToPdf({
        title: 'Laporan Presensi Sales',
        subtitle: `Tanggal ${filterTanggal}`,
        fileName: `presensi-sales-${filterTanggal}.pdf`,
        sections: [
          {
            title: 'Presensi Sales',
            headers: ['Waktu (WIB)', 'Sales', 'Jenis', 'Status', 'Lokasi'],
            rows: filteredPresensi.map((r) => [
              formatTanggalWaktuWib(r.timestampIso),
              r.userNama,
              PRESENSI_TIPE_LABELS[r.tipe],
              STATUS_KERJA_LABELS[r.statusKerja],
              r.alamatRingkas || '-',
            ]),
          },
        ],
      });
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        title: 'PDF Diekspor',
        message: 'Laporan Presensi Sales berhasil diekspor ke PDF.',
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal mengekspor PDF Presensi Sales.',
      });
    }
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Internal', href: '/admin' },
        { label: 'Sales Team' },
        { label: 'Presensi Sales' },
      ]}
      title="Presensi Sales"
      subtitle="Kehadiran & bukti foto"
      headerSearch={{
        value: search,
        onChange: setSearch,
        placeholder: 'Cari nama sales, email, lokasi, atau catatan...',
        onReset: () => {
          setSearch('');
          setSelectedSalesId('semua');
          setFilterTipe('semua');
          setFilterTanggal(todayIso);
        },
        filters: [
          {
            id: 'presensi-tipe',
            label: 'Jenis Presensi',
            value: filterTipe,
            defaultValue: 'semua',
            onChange: (val) =>
              setFilterTipe(val as 'semua' | 'masuk' | 'pulang'),
            options: [
              { value: 'semua', label: 'Masuk & Pulang' },
              { value: 'masuk', label: 'Presensi Masuk' },
              { value: 'pulang', label: 'Presensi Pulang' },
            ],
          },
        ],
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
            testId="presensi-export-menu"
            onSelectExcel={() => void handleExportExcel()}
            onSelectJson={handleExportJson}
            onSelectPdf={() => void handleExportPdf()}
          />
        </div>
      }
    >
      <div className="space-y-5">
        {/* Kontrol Tanggal & Filter Sales */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="presensi-filter-tanggal"
                className="text-xs font-medium text-[var(--warna-teks-sekunder)]"
              >
                Tanggal
              </label>
              <input
                id="presensi-filter-tanggal"
                type="date"
                aria-label="Filter tanggal presensi"
                value={filterTanggal}
                onChange={(e) => setFilterTanggal(e.target.value)}
                className="h-10 rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
              />
            </div>

            <div className="min-w-[200px] sm:w-64">
              <Select
                label="Pilih Sales"
                value={selectedSalesId}
                onChange={(e) => setSelectedSalesId(e.target.value)}
                options={[
                  { value: 'semua', label: 'Semua Sales' },
                  ...salesOptions.map((s) => ({ value: s.id, label: s.nama })),
                ]}
              />
            </div>
          </div>

          <Link
            to="/admin/rute"
            className="inline-flex h-9 items-center gap-1.5 text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline whitespace-nowrap"
          >
            <RouteIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lihat Peta Rute Sales</span>
          </Link>
        </div>

        <SalesPresensiView records={filteredPresensi} />
      </div>
    </AdminLayout>
  );
}
