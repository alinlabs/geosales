import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useFetcher, useRevalidator } from 'react-router';
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Globe2,
  MapPin,
  Plus,
  Route as RouteIcon,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  ActionMenu,
  AdminLayout,
  Alert,
  Button,
  Card,
  Input,
  Modal,
  Select,
  useToast,
} from '@/components';
import {
  createAdminUserWithWorkerSync,
  fetchAdminUsersDirectory,
  fetchMitraPerusahaanList,
  updateAdminUserWithWorkerSync,
} from '@/lib/cloudflare/admin-directory-client';
import {
  canPerformAdminAction,
  MIN_ADMIN_PASSWORD_LENGTH,
} from '@/lib/keamanan/admin-permissions';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminAction,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  DEFAULT_SANDBOX_CRM_RECORDS,
  DEFAULT_SANDBOX_PRICING_REQUESTS,
  DEFAULT_SANDBOX_SALES_DIRECTORY_USERS,
} from '@/data/default-enterprise-catalog';
import { isTempDevSandboxUser } from '@/lib/dev-sandbox/sandbox-config';
import { suggestUsernameFromNameAndRole } from '@/lib/keamanan/username-helpers';
import { formatTanggalSingkatWib, formatJamWib } from '@/lib/utilitas/tanggal';
import {
  listCrmForAdmin,
  listPricingRequestsForAdmin,
} from '@/services/blueprint-portal-store';
import {
  addCustomSalesArea,
  loadCustomSalesAreas,
  loadSalesAreaCoverages,
  loadSalesGpsPoints,
  loadSalesPresensiRecords,
  loadSalesVisitRecords,
  saveSalesAreaCoverage,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import { formatDistanceId, getTodayWibDateIso } from '@/services/sales-logic';
import {
  buildSalesAreaFilterOptions,
  computeSalesTeamSummaryStats,
  filterSalesTeamProfiles,
  formatSalesIdentityMeta,
  mergeSalesTeamProfiles,
  type CustomSalesAreaItem,
  type SalesAreaCoverageRecord,
  type SalesTeamMemberSummary,
} from '@/services/sales-team-logic';
import type {
  SalesGpsPointRecord,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';
import { SalesAreaSelector } from './components/sales-area-selector';

export function meta() {
  return adminNoIndexMeta('Daftar Sales — Sales Team', {
    description:
      'Direktori tim sales lapangan, ringkasan presensi harian, rute kunjungan, serta pengelolaan akun setiap sales.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'presensi:read_all');
  const canManageUsers = canPerformAdminAction(session.user, 'users:manage');

  const [dir, mitraRes] = await Promise.all([
    fetchAdminUsersDirectory({ request, session }),
    fetchMitraPerusahaanList({ request, session }),
  ]);

  const crmRes = canPerformAdminAction(session.user, 'crm:read_all')
    ? listCrmForAdmin(session, {})
    : null;
  const pricingRes = canPerformAdminAction(session.user, 'pricing:approve')
    ? listPricingRequestsForAdmin(session)
    : null;

  const isSandbox = isTempDevSandboxUser(session.user);
  const directoryUsers = isSandbox
    ? [
        ...dir.users,
        ...DEFAULT_SANDBOX_SALES_DIRECTORY_USERS.filter(
          (su) => !dir.users.some((du) => du.id === su.id || du.email === su.email),
        ),
      ]
    : dir.users;
  const baseCrm = crmRes && crmRes.ok ? crmRes.items : [];
  const crmRecords = isSandbox
    ? [
        ...baseCrm,
        ...DEFAULT_SANDBOX_CRM_RECORDS.filter(
          (sc) => !baseCrm.some((bc) => bc.id === sc.id),
        ),
      ]
    : baseCrm;
  const basePricing = pricingRes && pricingRes.ok ? pricingRes.items : [];
  const pricingRequests = isSandbox
    ? [
        ...basePricing,
        ...DEFAULT_SANDBOX_PRICING_REQUESTS.filter(
          (sp) => !basePricing.some((bp) => bp.id === sp.id),
        ),
      ]
    : basePricing;

  return {
    user: session.user,
    canManageUsers,
    directoryUsers,
    mitraList: mitraRes.mitraList,
    crmRecords,
    pricingRequests,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const gate = requireAdminAction(request, 'users:manage');
  if (!gate.ok) {
    return new Response(
      JSON.stringify({ ok: false, message: gate.message }),
      {
        status: gate.status,
        headers: adminNoIndexHeaders({
          'Content-Type': 'application/json; charset=utf-8',
        }),
      },
    );
  }

  const form = await request.formData();
  const intent = String(form.get('intent') ?? '').trim();

  if (intent === 'create_sales_user') {
    const res = await createAdminUserWithWorkerSync({
      request,
      session: gate.session,
      mitraId: String(form.get('mitraId') ?? ''),
      nama: String(form.get('nama') ?? ''),
      email: String(form.get('email') ?? ''),
      username: String(form.get('username') ?? ''),
      password: String(form.get('password') ?? ''),
      role: 'sales',
      gasUrl: String(form.get('gasUrl') ?? ''),
    });
    if (!res.ok) {
      return { ok: false, intent, message: res.message };
    }
    return {
      ok: true,
      intent,
      createdUserId: res.user.id,
      message: `Akun sales ${res.user.nama} (${res.user.username ? `@${res.user.username}` : res.user.email}) berhasil dibuat.`,
    };
  }

  if (intent === 'toggle_sales_active') {
    const targetUserId = String(form.get('targetUserId') ?? '').trim();
    const aktif = String(form.get('aktif') ?? '') === 'true';
    const res = await updateAdminUserWithWorkerSync({
      request,
      session: gate.session,
      targetUserId,
      aktif,
    });
    return { ok: res.ok, intent, message: res.message };
  }

  return { ok: false, intent, message: 'Aksi Sales Team tidak dikenali.' };
}

export default function AdminSalesTeamDirectoryPage({
  loaderData,
}: Route.ComponentProps) {
  const {
    user,
    canManageUsers,
    directoryUsers,
    mitraList,
    crmRecords,
    pricingRequests,
  } = loaderData;
  const fetcher = useFetcher<{
    ok: boolean;
    intent?: string;
    createdUserId?: string;
    message: string;
  }>();
  const revalidator = useRevalidator();
  const { pushToast } = useToast();
  const lastFeedbackRef = useRef<typeof fetcher.data>(undefined);
  const lastAutoSyncRef = useRef(0);

  useEffect(() => {
    const revalidateIfStale = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastAutoSyncRef.current < 30_000) return;
      lastAutoSyncRef.current = Date.now();
      if (revalidator.state === 'idle') revalidator.revalidate();
    };
    window.addEventListener('focus', revalidateIfStale);
    document.addEventListener('visibilitychange', revalidateIfStale);
    return () => {
      window.removeEventListener('focus', revalidateIfStale);
      document.removeEventListener('visibilitychange', revalidateIfStale);
    };
  }, [revalidator]);
  const todayIso = useMemo(() => getTodayWibDateIso(), []);

  const [filterTanggal, setFilterTanggal] = useState(todayIso);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'aktif' | 'nonaktif'>('semua');
  const [kehadiranFilter, setKehadiranFilter] = useState<'semua' | 'hadir' | 'belum'>('semua');
  const [areaFilter, setAreaFilter] = useState('semua');

  const [presensi, setPresensi] = useState<SalesPresensiRecord[]>([]);
  const [visits, setVisits] = useState<SalesVisitRecord[]>([]);
  const [gpsPoints, setGpsPoints] = useState<SalesGpsPointRecord[]>([]);
  const [areaCoverages, setAreaCoverages] = useState<SalesAreaCoverageRecord[]>([]);
  const [customAreas, setCustomAreas] = useState<CustomSalesAreaItem[]>([]);

  // Modal Tambah Akun Sales
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createMitraId, setCreateMitraId] = useState(user.mitraId || 'mitra-gmg');
  const [createNama, setCreateNama] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createUsername, setCreateUsername] = useState('');
  const [usernameManual, setUsernameManual] = useState(false);
  const [createPassword, setCreatePassword] = useState('');
  const [createGasUrl, setCreateGasUrl] = useState('');
  const [createAreas, setCreateAreas] = useState<string[]>([]);
  const [showPassword, setShowPassword] = useState(false);

  // Modal Kelola Cakupan Area
  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [editingAreaUserId, setEditingAreaUserId] = useState('');
  const [editingAreas, setEditingAreas] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => {
      setPresensi(loadSalesPresensiRecords());
      setVisits(loadSalesVisitRecords());
      setGpsPoints(loadSalesGpsPoints());
      setAreaCoverages(loadSalesAreaCoverages());
      setCustomAreas(loadCustomSalesAreas());
    };
    sync();
    return subscribePortalExtensions(
      ['presensi', 'visits', 'gpsTrail', 'salesAreas', 'customAreas'],
      sync,
    );
  }, []);

  useEffect(() => {
    if (fetcher.data?.message && fetcher.data !== lastFeedbackRef.current) {
      lastFeedbackRef.current = fetcher.data;
      pushToast({
        status: fetcher.data.ok ? 'sukses' : 'error',
        title: fetcher.data.ok ? 'Sales Team Diperbarui' : 'Aksi Gagal',
        description: fetcher.data.message,
      });
      if (fetcher.data.ok && fetcher.data.intent === 'create_sales_user') {
        if (fetcher.data.createdUserId && createAreas.length > 0) {
          setAreaCoverages(
            saveSalesAreaCoverage(
              fetcher.data.createdUserId,
              createAreas,
              user.nama,
            ),
          );
        }
        setCreateModalOpen(false);
        setCreateNama('');
        setCreateEmail('');
        setCreateUsername('');
        setUsernameManual(false);
        setCreatePassword('');
        setCreateGasUrl('');
        setCreateAreas([]);
      }
    }
  }, [fetcher.data, pushToast, createAreas, user.nama]);

  const members = useMemo(
    () =>
      mergeSalesTeamProfiles({
        directoryUsers,
        presensi,
        visits,
        gpsPoints,
        crmRecords,
        pricingRequests,
        areaCoverages,
        customAreas,
        targetDate: filterTanggal || todayIso,
      }),
    [
      directoryUsers,
      presensi,
      visits,
      gpsPoints,
      crmRecords,
      pricingRequests,
      areaCoverages,
      customAreas,
      filterTanggal,
      todayIso,
    ],
  );

  const areaFilterOptions = useMemo(
    () => buildSalesAreaFilterOptions(members, customAreas),
    [members, customAreas],
  );

  const stats = useMemo(() => computeSalesTeamSummaryStats(members), [members]);

  const filteredMembers = useMemo(
    () =>
      filterSalesTeamProfiles(members, {
        q: search,
        statusAktif: statusFilter,
        kehadiran: kehadiranFilter,
        area: areaFilter,
      }),
    [members, search, statusFilter, kehadiranFilter, areaFilter],
  );

  const mitraOptions =
    mitraList.length > 0
      ? mitraList.map((m) => ({
          value: m.id,
          label: m.kodeMitra ? `${m.kodeMitra} — ${m.namaMitra}` : m.namaMitra,
        }))
      : [{ value: 'mitra-gmg', label: 'GMG — PT Galaksi Mitra Gemilang (GMG)' }];

  const isBusy = fetcher.state !== 'idle' || revalidator.state !== 'idle';

  function handleAutoUsername(nextNama: string, nextEmail: string) {
    if (usernameManual) return;
    if (!nextNama.trim() && !nextEmail.trim()) {
      setCreateUsername('');
      return;
    }
    setCreateUsername(suggestUsernameFromNameAndRole(nextNama, 'sales', nextEmail));
  }

  function handleSubmitCreateSales(e: React.FormEvent) {
    e.preventDefault();
    fetcher.submit(
      {
        intent: 'create_sales_user',
        mitraId: createMitraId,
        nama: createNama.trim(),
        email: createEmail.trim(),
        username: createUsername.trim().toLowerCase(),
        password: createPassword,
        gasUrl: createGasUrl.trim(),
      },
      { method: 'post' },
    );
  }

  function openAreaModal(targetMember?: SalesTeamMemberSummary) {
    const fallbackTarget = targetMember ?? members[0];
    if (!fallbackTarget) return;
    setEditingAreaUserId(fallbackTarget.id);
    setEditingAreas(fallbackTarget.areas);
    setAreaModalOpen(true);
  }

  function handleSelectMemberInAreaModal(nextId: string) {
    setEditingAreaUserId(nextId);
    const found = members.find((m) => m.id === nextId);
    setEditingAreas(found ? found.areas : []);
  }

  function handleAddCustomAreaItem(label: string, region: string) {
    const next = addCustomSalesArea({ label, region });
    setCustomAreas(next);
    pushToast({
      status: 'sukses',
      title: 'Area Baru Ditambahkan',
      description: `Area "${label}" (${region}) tersedia di daftar wilayah dan filter.`,
    });
  }

  function handleSaveMemberAreas() {
    if (!editingAreaUserId) return;
    const next = saveSalesAreaCoverage(editingAreaUserId, editingAreas, user.nama);
    setAreaCoverages(next);
    const targetName =
      members.find((m) => m.id === editingAreaUserId)?.nama ?? editingAreaUserId;
    setAreaModalOpen(false);
    pushToast({
      status: 'sukses',
      title: 'Cakupan Area Disimpan',
      description: `${editingAreas.length} area tugas diperbarui untuk ${targetName}.`,
    });
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Internal', href: '/admin' },
        { label: 'Sales Team' },
        { label: 'Daftar Sales' },
      ]}
      title="Daftar Sales"
      subtitle={`${stats.totalSales} personel · ${formatTanggalSingkatWib(filterTanggal || todayIso)}`}
      headerSearch={{
        value: search,
        onChange: setSearch,
        placeholder: 'Cari nama sales, username, email, kota, atau area tugas...',
        onReset: () => {
          setSearch('');
          setStatusFilter('semua');
          setKehadiranFilter('semua');
          setAreaFilter('semua');
          setFilterTanggal(todayIso);
        },
        filters: [
          {
            id: 'sales-wilayah-area',
            label: 'Cakupan Wilayah / Area',
            value: areaFilter,
            defaultValue: 'semua',
            onChange: setAreaFilter,
            options: areaFilterOptions,
          },
          {
            id: 'sales-status-aktif',
            label: 'Status Akun',
            value: statusFilter,
            defaultValue: 'semua',
            onChange: (val) =>
              setStatusFilter(val as 'semua' | 'aktif' | 'nonaktif'),
            options: [
              { value: 'semua', label: 'Semua Status Akun' },
              { value: 'aktif', label: 'Aktif' },
              { value: 'nonaktif', label: 'Nonaktif' },
            ],
          },
          {
            id: 'sales-kehadiran',
            label: 'Kehadiran Hari Ini',
            value: kehadiranFilter,
            defaultValue: 'semua',
            onChange: (val) =>
              setKehadiranFilter(val as 'semua' | 'hadir' | 'belum'),
            options: [
              { value: 'semua', label: 'Semua Kehadiran' },
              { value: 'hadir', label: 'Sudah Presensi' },
              { value: 'belum', label: 'Belum Presensi' },
            ],
          },
        ],
      }}
      actions={
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openAreaModal()}
            disabled={members.length === 0}
            aria-label="Kelola cakupan area sales"
            title="Kelola Area"
            data-testid="btn-kelola-area-sales"
            className="h-9 w-9 p-0 sm:w-auto sm:px-3"
          >
            <Globe2 className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Kelola Area</span>
          </Button>
          {canManageUsers && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setCreateModalOpen(true)}
              aria-label="Tambah Sales"
              title="Tambah Sales"
              data-testid="btn-tambah-sales"
              className="h-9 w-9 p-0 sm:w-auto sm:px-3"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Tambah Sales</span>
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {/* Kontrol Tanggal & Tautan Lintas Tim */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="sales-team-filter-tanggal"
                className="text-xs font-medium text-[var(--warna-teks-sekunder)]"
              >
                Tanggal Pantauan
              </label>
              <input
                id="sales-team-filter-tanggal"
                type="date"
                aria-label="Tanggal pantauan sales team"
                value={filterTanggal}
                onChange={(e) => setFilterTanggal(e.target.value)}
                className="h-9 rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
              />
            </div>
            <p className="text-xs text-[var(--warna-teks-sekunder)] sm:pt-4">
              Klik nama sales untuk memeriksa <strong className="text-[var(--warna-teks-utama)]">Rute & GPS</strong>,{' '}
              <strong className="text-[var(--warna-teks-utama)]">Presensi</strong>,{' '}
              <strong className="text-[var(--warna-teks-utama)]">Data Kunjungan</strong>, dan{' '}
              <strong className="text-[var(--warna-teks-utama)]">Pengaturan Akun</strong>.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <Link
              to="/admin/rute"
              className="inline-flex items-center gap-1 font-medium text-[var(--warna-aksen-emas)] hover:underline whitespace-nowrap"
            >
              <RouteIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rute Semua Sales</span>
            </Link>
            <Link
              to="/admin/presensi"
              className="inline-flex items-center gap-1 font-medium text-[var(--warna-aksen-emas)] hover:underline whitespace-nowrap"
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Presensi Semua Sales</span>
            </Link>
          </div>
        </div>

        {/* Ringkasan KPI */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="flex items-center justify-between p-3.5">
            <div>
              <p className="text-[11px] text-[var(--warna-teks-muted)]">Total Sales</p>
              <p className="text-lg font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                {stats.totalSales}
              </p>
            </div>
            <Users className="h-5 w-5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </Card>

          <Card className="flex items-center justify-between p-3.5">
            <div>
              <p className="text-[11px] text-[var(--warna-teks-muted)]">Akun Aktif</p>
              <p className="text-lg font-semibold text-[var(--warna-sukses)] tabular-nums">
                {stats.aktifSales}
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 text-[var(--warna-sukses)]" aria-hidden="true" />
          </Card>

          <Card className="flex items-center justify-between p-3.5">
            <div>
              <p className="text-[11px] text-[var(--warna-teks-muted)]">Hadir Tanggal Ini</p>
              <p className="text-lg font-semibold text-[var(--warna-teks-utama)] tabular-nums">
                {stats.hadirHariIni}
              </p>
            </div>
            <UserCheck className="h-5 w-5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </Card>

          <Card className="flex items-center justify-between p-3.5">
            <div>
              <p className="text-[11px] text-[var(--warna-teks-muted)]">Kunjungan Selesai</p>
              <p className="text-lg font-semibold text-[var(--warna-sukses)] tabular-nums">
                {stats.totalKunjunganSelesai} / {stats.totalKunjunganHariIni}
              </p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-[var(--warna-sukses)]" aria-hidden="true" />
          </Card>
        </div>

        {/* Tabel Daftar Sales */}
        <Card className="overflow-hidden">
          {filteredMembers.length === 0 ? (
            <p className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
              Belum ada personel sales yang sesuai dengan pencarian atau filter Anda.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table
                className="w-full min-w-[780px] border-collapse text-left text-xs"
                data-testid="sales-team-table"
              >
                <thead>
                  <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                    <th className="px-4 py-3 font-semibold">Personel Sales</th>
                    <th className="px-4 py-3 font-semibold">Cakupan Area</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Status Akun</th>
                    <th className="px-4 py-3 font-semibold">Presensi</th>
                    <th className="px-4 py-3 font-semibold">Rute & Kunjungan</th>
                    <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                      Cek Detail
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--warna-border)]">
                  {filteredMembers.map((member) => {
                    const detailHref = `/admin/sales/${encodeURIComponent(member.id)}`;
                    const hasAttendance =
                      Boolean(member.presensiMasukAtIso) || member.presensiCountToday > 0;
                    const visibleAreas = member.areas.slice(0, 2);
                    const remainingAreasCount = Math.max(0, member.areas.length - visibleAreas.length);
                    return (
                      <tr
                        key={member.id}
                        data-testid={`sales-row-${member.id}`}
                        className="transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
                      >
                        <td className="px-4 py-3 align-middle">
                          <div className="min-w-0">
                            <Link
                              to={detailHref}
                              className="text-[13px] font-semibold text-[var(--warna-teks-utama)] transition-colors hover:text-[var(--warna-aksen-emas)] hover:underline"
                            >
                              {member.nama}
                            </Link>
                            <p className="mt-0.5 truncate text-[11px] text-[var(--warna-teks-muted)]">
                              {formatSalesIdentityMeta(member)}
                            </p>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          {member.areas.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => openAreaModal(member)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-dashed border-[var(--warna-border-kuat)] px-2 py-0.5 text-[11px] text-[var(--warna-teks-muted)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                              <span>Tetapkan Area</span>
                            </button>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1">
                                {visibleAreas.map((area) => (
                                  <button
                                    key={area}
                                    type="button"
                                    onClick={() => openAreaModal(member)}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded bg-[var(--warna-permukaan-sekunder)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--warna-teks-utama)] hover:text-[var(--warna-aksen-emas)]"
                                  >
                                    <Globe2 className="h-2.5 w-2.5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                                    <span>{area}</span>
                                  </button>
                                ))}
                                {remainingAreasCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openAreaModal(member)}
                                    className="cursor-pointer rounded bg-[var(--warna-aksen-emas)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warna-aksen-emas)]"
                                  >
                                    +{remainingAreasCount} area
                                  </button>
                                )}
                              </div>
                              {member.areaRegions.length > 0 && (
                                <p className="text-[10px] text-[var(--warna-teks-muted)]">
                                  {member.areaRegions.join(' · ')}
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 align-middle whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              member.aktif
                                ? 'text-[var(--warna-sukses)]'
                                : 'text-[var(--warna-error)]'
                            }`}
                          >
                            {member.aktif ? 'Aktif' : 'Nonaktif'}
                          </span>
                          {!member.hasDirectoryAccount && (
                            <p className="text-[10px] text-[var(--warna-teks-muted)]">
                              Tim Regional / Sandbox
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 align-middle tabular-nums">
                          {hasAttendance ? (
                            <div>
                              <p className="font-medium text-[var(--warna-teks-utama)]">
                                {member.presensiMasukAtIso
                                  ? `Masuk ${formatJamWib(member.presensiMasukAtIso)}`
                                  : `${member.presensiCountToday} catatan`}
                                {member.presensiPulangAtIso
                                  ? ` · Pulang ${formatJamWib(member.presensiPulangAtIso)}`
                                  : ''}
                              </p>
                              <p className="text-[11px] text-[var(--warna-teks-muted)]">
                                {member.latestLokasiRingkas || 'Lokasi GPS tercatat'}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[var(--warna-teks-muted)]">
                              Belum presensi
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 align-middle tabular-nums">
                          <p className="font-medium text-[var(--warna-teks-utama)]">
                            {member.visitsDoneToday}/{member.visitsTotalToday} kunjungan
                            {member.gpsPointCountToday > 0
                              ? ` · ${formatDistanceId(member.distanceKmToday)}`
                              : ''}
                          </p>
                          <p className="text-[11px] text-[var(--warna-teks-muted)]">
                            {member.gpsPointCountToday} titik GPS
                            {member.crmCount > 0 ? ` · ${member.crmCount} CRM` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right align-middle whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link
                              to={`${detailHref}?tab=rute`}
                              className="inline-flex h-7 items-center gap-1 rounded border border-[var(--warna-border)] px-2 text-[11px] font-medium text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
                            >
                              <RouteIcon className="h-3 w-3" aria-hidden="true" />
                              <span className="hidden xl:inline">Rute</span>
                            </Link>
                            <Link
                              to={`${detailHref}?tab=presensi`}
                              className="inline-flex h-7 items-center gap-1 rounded border border-[var(--warna-border)] px-2 text-[11px] font-medium text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
                            >
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              <span className="hidden xl:inline">Presensi</span>
                            </Link>
                            <ActionMenu
                              ariaLabel={`Opsi untuk ${member.nama}`}
                              items={[
                                {
                                  label: 'Atur Cakupan Area',
                                  icon: Globe2,
                                  onClick: () => openAreaModal(member),
                                },
                                {
                                  label: 'Cek Rute & GPS',
                                  icon: RouteIcon,
                                  href: `${detailHref}?tab=rute`,
                                },
                                {
                                  label: 'Lihat Presensi',
                                  icon: UserCheck,
                                  href: `${detailHref}?tab=presensi`,
                                },
                                {
                                  label: 'Data & Kunjungan',
                                  icon: ClipboardList,
                                  href: `${detailHref}?tab=data`,
                                },
                                {
                                  label: 'Pengaturan Akun',
                                  icon: Settings,
                                  href: `${detailHref}?tab=akun`,
                                },
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Modal Tambah Sales */}
      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Tambah Akun Sales Baru"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setCreateModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="form-create-sales-member"
              variant="primary"
              size="sm"
              isLoading={isBusy}
              data-testid="submit-create-sales"
            >
              Simpan Akun Sales
            </Button>
          </div>
        }
      >
        <form
          id="form-create-sales-member"
          onSubmit={handleSubmitCreateSales}
          className="space-y-4"
        >
          <Alert variant="info">
            Akun baru akan diberikan peran <strong>Sales Lapangan</strong> dan diarahkan ke portal lapangan saat login.
          </Alert>
          <Select
            label="Mitra Perusahaan (Tenant)"
            name="mitraId"
            value={createMitraId}
            onChange={(e) => setCreateMitraId(e.target.value)}
            options={mitraOptions}
          />
          <Input
            label="Nama Lengkap Sales"
            name="nama"
            value={createNama}
            onChange={(e) => {
              const nextNama = e.target.value;
              setCreateNama(nextNama);
              handleAutoUsername(nextNama, createEmail);
            }}
            placeholder="Contoh: Raka Pratama"
            required
          />
          <Input
            label="Email Resmi"
            name="email"
            type="email"
            value={createEmail}
            onChange={(e) => {
              const nextEmail = e.target.value;
              setCreateEmail(nextEmail);
              handleAutoUsername(createNama, nextEmail);
            }}
            placeholder="raka@pt-gmg.com"
            required
          />
          <Input
            label="Username (Login)"
            name="username"
            value={createUsername}
            onChange={(e) => {
              setUsernameManual(true);
              setCreateUsername(e.target.value.toLowerCase());
            }}
            placeholder="sales.raka"
            required
            autoCapitalize="none"
            spellCheck={false}
          />
          <div className="relative">
            <Input
              label="Kata Sandi Awal"
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={createPassword}
              onChange={(e) => setCreatePassword(e.target.value)}
              minLength={MIN_ADMIN_PASSWORD_LENGTH}
              required
              hint={`Minimal ${MIN_ADMIN_PASSWORD_LENGTH} karakter.`}
            />
            <button
              type="button"
              aria-label={
                showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
              }
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-[34px] cursor-pointer text-[var(--warna-teks-muted)] hover:text-[var(--warna-teks-utama)]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <Input
            label="URL Google Apps Script (Opsional)"
            name="gasUrl"
            type="url"
            value={createGasUrl}
            onChange={(e) => setCreateGasUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
          />
          <SalesAreaSelector
            label="Cakupan Wilayah Tugas Awal (Opsional)"
            selectedAreas={createAreas}
            onChange={setCreateAreas}
            customAreas={customAreas}
            onAddCustomArea={handleAddCustomAreaItem}
          />
        </form>
      </Modal>

      {/* Modal Kelola & Tambah Cakupan Area Sales */}
      <Modal
        open={areaModalOpen}
        onClose={() => setAreaModalOpen(false)}
        title="Kelola Cakupan Area & Wilayah Sales"
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAreaModalOpen(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSaveMemberAreas}
              data-testid="submit-save-sales-area"
            >
              Simpan Cakupan Area
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Select
            label="Personel Sales"
            value={editingAreaUserId}
            onChange={(e) => handleSelectMemberInAreaModal(e.target.value)}
            options={members.map((m) => ({
              value: m.id,
              label: `${m.nama} (${m.areas.length} area)`,
            }))}
          />
          <SalesAreaSelector
            selectedAreas={editingAreas}
            onChange={setEditingAreas}
            customAreas={customAreas}
            onAddCustomArea={handleAddCustomAreaItem}
            helperText="Pilih wilayah tugas seluruh Indonesia atau tambahkan area kota/kabupaten baru. Area langsung muncul pada filter Direktori Sales Team."
          />
        </div>
      </Modal>
    </AdminLayout>
  );
}
