import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, Calendar, UserCheck, UserX } from 'lucide-react';
import type { Route } from './+types/route';
import { AdminLayout, Card } from '@/components';
import {
  fetchAdminUsersDirectory,
  fetchMitraPerusahaanList,
  updateAdminUserWithWorkerSync,
} from '@/lib/cloudflare/admin-directory-client';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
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
import { cn } from '@/lib/utilitas/cn';
import {
  listCrmForAdmin,
  listPricingRequestsForAdmin,
} from '@/services/blueprint-portal-store';
import { loadOrSeedGeoMarketingPins } from '@/services/local-portal-db';
import {
  loadCustomSalesAreas,
  loadSalesAreaCoverages,
  loadSalesDelayExplanations,
  loadSalesGpsPoints,
  loadSalesPresensiRecords,
  loadSalesVisitRecords,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import { getTodayWibDateIso } from '@/services/sales-logic';
import {
  formatSalesIdentityMeta,
  mergeSalesTeamProfiles,
  type CustomSalesAreaItem,
  type SalesAreaCoverageRecord,
} from '@/services/sales-team-logic';
import type {
  GeoMarketingPin,
  SalesDelayExplanationRecord,
  SalesGpsPointRecord,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';
import { SalesAccountSettingsPanel } from '../components/sales-account-settings-panel';
import { SalesDataKunjunganView } from '../components/sales-data-kunjungan-view';
import { SalesPresensiView } from '../components/sales-presensi-view';
import { SalesRouteMonitorView } from '../components/sales-route-monitor-view';

type DetailTabId = 'rute' | 'presensi' | 'data' | 'akun';

function resolveDetailTab(raw: string | null): DetailTabId {
  if (raw === 'presensi') return 'presensi';
  if (raw === 'data') return 'data';
  if (raw === 'akun') return 'akun';
  return 'rute';
}

export function meta() {
  return adminNoIndexMeta('Detail Sales — Sales Team', {
    description:
      'Pemeriksaan rute GPS, log presensi, data kunjungan & komersial, serta pengaturan akun per personel sales.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'presensi:read_all');
  const targetSalesId = decodeURIComponent(params.id ?? '').trim();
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
    targetSalesId,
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

  if (intent === 'update_sales_account') {
    const targetUserId = String(form.get('targetUserId') ?? '').trim();
    const mitraIdRaw = form.get('mitraId');
    const namaRaw = form.get('nama');
    const usernameRaw = form.get('username');
    const gasUrlRaw = form.get('gasUrl');
    const passwordRaw = form.get('newPassword');

    const res = await updateAdminUserWithWorkerSync({
      request,
      session: gate.session,
      targetUserId,
      mitraId: mitraIdRaw !== null ? String(mitraIdRaw) : undefined,
      nama: namaRaw !== null ? String(namaRaw) : undefined,
      username: usernameRaw !== null ? String(usernameRaw) : undefined,
      gasUrl: gasUrlRaw !== null ? String(gasUrlRaw) : undefined,
      newPassword:
        passwordRaw !== null && String(passwordRaw).length > 0
          ? String(passwordRaw)
          : undefined,
    });
    return { ok: res.ok, intent, message: res.message };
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

  return { ok: false, intent, message: 'Aksi pengaturan sales tidak dikenali.' };
}

export default function AdminSalesDetailPage({
  loaderData,
}: Route.ComponentProps) {
  const {
    user,
    targetSalesId,
    canManageUsers,
    directoryUsers,
    mitraList,
    crmRecords,
    pricingRequests,
  } = loaderData;
  const [searchParams, setSearchParams] = useSearchParams();
  const todayIso = useMemo(() => getTodayWibDateIso(), []);

  const activeTab = resolveDetailTab(searchParams.get('tab'));
  const [filterTanggal, setFilterTanggal] = useState(todayIso);

  const [presensi, setPresensi] = useState<SalesPresensiRecord[]>([]);
  const [visits, setVisits] = useState<SalesVisitRecord[]>([]);
  const [gpsPoints, setGpsPoints] = useState<SalesGpsPointRecord[]>([]);
  const [delayExplanations, setDelayExplanations] = useState<
    SalesDelayExplanationRecord[]
  >([]);
  const [pins, setPins] = useState<GeoMarketingPin[]>([]);
  const [areaCoverages, setAreaCoverages] = useState<SalesAreaCoverageRecord[]>([]);
  const [customAreas, setCustomAreas] = useState<CustomSalesAreaItem[]>([]);

  useEffect(() => {
    const sync = () => {
      setPresensi(loadSalesPresensiRecords());
      setVisits(loadSalesVisitRecords());
      setGpsPoints(loadSalesGpsPoints());
      setDelayExplanations(loadSalesDelayExplanations());
      setAreaCoverages(loadSalesAreaCoverages());
      setCustomAreas(loadCustomSalesAreas());
    };
    sync();
    void loadOrSeedGeoMarketingPins().then((loaded) => setPins(loaded));
    return subscribePortalExtensions(
      ['presensi', 'visits', 'gpsTrail', 'delayExplanations', 'salesAreas', 'customAreas'],
      sync,
    );
  }, []);

  const allMembers = useMemo(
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

  const member = useMemo(
    () => allMembers.find((m) => m.id === targetSalesId) ?? null,
    [allMembers, targetSalesId],
  );

  const memberPresensi = useMemo(() => {
    return presensi.filter((p) => {
      if (p.userId !== targetSalesId) return false;
      if (filterTanggal && p.tanggal !== filterTanggal) return false;
      return true;
    });
  }, [presensi, targetSalesId, filterTanggal]);

  const memberVisits = useMemo(() => {
    return visits.filter((v) => {
      if (v.userId !== targetSalesId) return false;
      if (filterTanggal && v.jadwalTanggal !== filterTanggal) return false;
      return true;
    });
  }, [visits, targetSalesId, filterTanggal]);

  const memberGpsCount = useMemo(() => {
    return gpsPoints.filter(
      (g) => g.userId === targetSalesId && (!filterTanggal || g.tanggal === filterTanggal),
    ).length;
  }, [gpsPoints, targetSalesId, filterTanggal]);

  const memberCrm = useMemo(
    () => crmRecords.filter((c) => c.createdByUserId === targetSalesId),
    [crmRecords, targetSalesId],
  );

  const memberPricing = useMemo(
    () => pricingRequests.filter((p) => p.submittedByUserId === targetSalesId),
    [pricingRequests, targetSalesId],
  );

  function handleSwitchTab(nextTab: DetailTabId) {
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'rute') {
      next.delete('tab');
    } else {
      next.set('tab', nextTab);
    }
    setSearchParams(next, { replace: true });
  }

  return (
    <AdminLayout
      user={user}
      backHref="/admin/sales"
      backLabel="Kembali ke Daftar Sales"
      title={member ? member.nama : 'Profil Sales'}
      subtitle={
        member
          ? `${formatSalesIdentityMeta(member)}${member.areas.length > 0 ? ` · Area: ${member.areas.join(', ')}` : ''}`
          : targetSalesId
      }
      flushContent
    >
      {!member ? (
        <div className="p-4 sm:p-6">
          <Card className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Personel sales tidak ditemukan
            </p>
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Akun dengan ID "{targetSalesId}" tidak tersedia di direktori atau rekaman aktivitas lokal.
            </p>
            <Link
              to="/admin/sales"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--warna-border-kuat)] px-3 text-xs font-medium text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembali ke Daftar Sales</span>
            </Link>
          </Card>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Bar Tab Teks Garis Bawah + Filter Tanggal */}
          <nav
            aria-label="Navigasi detail sales"
            className="shrink-0 border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-3 sm:px-6">
              <div
                role="tablist"
                aria-orientation="horizontal"
                className="no-scrollbar flex items-center gap-5 overflow-x-auto sm:gap-7"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'rute'}
                  onClick={() => handleSwitchTab('rute')}
                  data-testid="sales-detail-tab-rute"
                  className={cn(
                    'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors sm:text-sm',
                    activeTab === 'rute'
                      ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                      : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                  )}
                >
                  Rute & GPS
                  <span className="ml-1.5 text-xs tabular-nums opacity-75">
                    ({memberGpsCount})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'presensi'}
                  onClick={() => handleSwitchTab('presensi')}
                  data-testid="sales-detail-tab-presensi"
                  className={cn(
                    'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors sm:text-sm',
                    activeTab === 'presensi'
                      ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                      : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                  )}
                >
                  Presensi
                  <span className="ml-1.5 text-xs tabular-nums opacity-75">
                    ({memberPresensi.length})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'data'}
                  onClick={() => handleSwitchTab('data')}
                  data-testid="sales-detail-tab-data"
                  className={cn(
                    'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors sm:text-sm',
                    activeTab === 'data'
                      ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                      : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                  )}
                >
                  Data & Kunjungan
                  <span className="ml-1.5 text-xs tabular-nums opacity-75">
                    ({memberVisits.length})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'akun'}
                  onClick={() => handleSwitchTab('akun')}
                  data-testid="sales-detail-tab-akun"
                  className={cn(
                    'relative shrink-0 cursor-pointer whitespace-nowrap py-3 text-[13px] font-medium transition-colors sm:text-sm',
                    activeTab === 'akun'
                      ? 'border-b-2 border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                      : 'border-b-2 border-transparent text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                  )}
                >
                  Pengaturan Akun
                </button>
              </div>

              <div className="flex items-center gap-3 py-2">
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    member.aktif
                      ? 'text-[var(--warna-sukses)]'
                      : 'text-[var(--warna-error)]'
                  }`}
                >
                  {member.aktif ? (
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{member.aktif ? 'Aktif' : 'Nonaktif'}</span>
                </span>

                {activeTab !== 'akun' && (
                  <div className="flex items-center gap-1.5">
                    <Calendar
                      className="h-3.5 w-3.5 text-[var(--warna-teks-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      type="date"
                      aria-label="Filter tanggal detail sales"
                      value={filterTanggal}
                      onChange={(e) => setFilterTanggal(e.target.value)}
                      className="h-8 rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-2 text-xs text-[var(--warna-teks-utama)]"
                    />
                  </div>
                )}
              </div>
            </div>
          </nav>

          <div className="flex-1 p-3 sm:p-6">
            {activeTab === 'rute' && (
              <SalesRouteMonitorView
                user={user}
                presensi={presensi}
                visits={visits}
                gpsPoints={gpsPoints}
                delayExplanations={delayExplanations}
                onDelayExplanationsChanged={setDelayExplanations}
                pins={pins}
                filterTanggal={filterTanggal}
                lockedSalesId={member.id}
                lockedSalesNama={member.nama}
              />
            )}

            {activeTab === 'presensi' && (
              <SalesPresensiView
                records={memberPresensi}
                lockedSalesId={member.id}
                emptyMessage={`Belum ada catatan presensi ${member.nama} pada tanggal ${filterTanggal || todayIso}.`}
              />
            )}

            {activeTab === 'data' && (
              <SalesDataKunjunganView
                visits={memberVisits}
                crmRecords={memberCrm}
                pricingRequests={memberPricing}
                lockedSalesId={member.id}
              />
            )}

            {activeTab === 'akun' && (
              <SalesAccountSettingsPanel
                member={member}
                mitraList={mitraList}
                canManageUsers={canManageUsers}
              />
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
