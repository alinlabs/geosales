import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, redirect } from 'react-router';
import type { Route } from './+types/route';
import { AdminLayout, Button, Card, useToast } from '@/components';
import { BLUEPRINT_COMPANY_PROFILE } from '@/data/blueprint-catalog';
import {
  DEFAULT_SANDBOX_CRM_RECORDS,
  DEFAULT_SANDBOX_PRICING_REQUESTS,
} from '@/data/default-enterprise-catalog';
import { isTempDevSandboxUser } from '@/lib/dev-sandbox/sandbox-config';
import {
  d1RealtimeCache,
  useSqlRealtimeSubscription,
} from '@/lib/cloudflare/d1-realtime-cache';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  buildAdminLoginRedirectUrl,
  resolvePostLoginRedirectForRequest,
  resolveSafePostLoginRedirect,
  sanitizeAdminLoginTarget,
} from '@/lib/keamanan/admin-route-guard';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import {
  assertAdminPermission,
  verifyAdminSessionFromRequest,
} from '@/services/admin-auth';
import {
  formatTanggalSingkatWib,
  formatTanggalWaktuWib,
} from '@/lib/utilitas/tanggal';
import { listAuditLogs } from '@/services/audit-log';
import {
  getFinanceSnapshotForAdmin,
  listCatatanUmumForAdmin,
  listCrmForAdmin,
  listDokumenFilingForAdmin,
  listMilestonesForAdmin,
  listPricingRequestsForAdmin,
} from '@/services/blueprint-portal-store';
import {
  listDokumenPenawaranForSession,
  listProdukForSession,
} from '@/services/produk-dokumen-db.server';
import {
  computeBudgetSummary,
  computeFinanceSummary,
  computeMilestoneSummary,
  exportAllLocalPortalDataForMigration,
  formatMilestoneDeadline,
  importLocalPortalDataSnapshot,
  loadOrSeedBudgetPlans,
  loadOrSeedFilingDocs,
  loadOrSeedFinanceEntries,
  loadOrSeedMilestones,
  loadOrSeedNotes,
  loadOrSeedPrincipals,
  sortDocsLatestFirst,
  sortFinanceLatestFirst,
  sortNotesPinnedFirst,
  type CloudflareMigrationSnapshot,
} from '@/services/local-portal-db';
import type {
  BudgetPlanRow,
  CatatanUmumRecord,
  DokumenFilingRecord,
  LeanFinanceEntry,
  MilestoneChecklistItem,
  PrincipalRecord,
} from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Dashboard Pencapaian Tim Internal');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const isAuthLoginQuery = url.searchParams.get('auth') === 'login';
  const rawTarget = url.searchParams.get('target');
  const safeTarget = sanitizeAdminLoginTarget(rawTarget);
  const session = verifyAdminSessionFromRequest(request);

  if (!session) {
    throw redirect(
      buildAdminLoginRedirectUrl(
        request.url,
        request.headers.get('x-forwarded-host'),
      ),
      {
        headers: adminNoIndexHeaders(),
      },
    );
  }

  if (isAuthLoginQuery) {
    throw redirect(resolveSafePostLoginRedirect(session.user.role, safeTarget), {
      headers: adminNoIndexHeaders(),
    });
  }

  if (session.user.role === 'sales') {
    throw redirect(
      resolvePostLoginRedirectForRequest({
        role: session.user.role,
        rawTarget: null,
        requestUrl: request.url,
        forwardedHost: request.headers.get('x-forwarded-host'),
      }),
      {
        headers: adminNoIndexHeaders(),
      },
    );
  }

  const perm = assertAdminPermission(session, 'dashboard:view');
  if (!perm.ok) {
    throw new Response(perm.message, {
      status: perm.status,
      statusText: perm.status === 401 ? 'Unauthorized' : 'Forbidden',
      headers: adminNoIndexHeaders({
        'Content-Type': 'text/plain; charset=utf-8',
      }),
    });
  }
  const authedSession = perm.session;

  const milestoneRes = listMilestonesForAdmin(authedSession);
  const crmRes = listCrmForAdmin(authedSession);
  const pricingRes = listPricingRequestsForAdmin(authedSession);
  const financeRes = getFinanceSnapshotForAdmin(authedSession);
  const notesRes = listCatatanUmumForAdmin(authedSession);
  const filingRes = listDokumenFilingForAdmin(authedSession);
  const produkRes = listProdukForSession(authedSession);
  const dokumenRes = listDokumenPenawaranForSession(authedSession);

  const produkItems = produkRes.ok ? produkRes.items : [];
  const dokumenItems = dokumenRes.ok ? dokumenRes.items : [];

  const canReadAudit = canPerformAdminAction(authedSession.user, 'audit:read');
  const canManageUsers = canPerformAdminAction(authedSession.user, 'users:manage');

  const isSandbox = isTempDevSandboxUser(authedSession.user);
  const crmItems = crmRes.ok
    ? isSandbox
      ? [
          ...crmRes.items,
          ...DEFAULT_SANDBOX_CRM_RECORDS.filter(
            (sc) => !crmRes.items.some((bc) => bc.id === sc.id),
          ),
        ]
      : crmRes.items
    : null;
  const pricingItems = pricingRes.ok
    ? isSandbox
      ? [
          ...pricingRes.items,
          ...DEFAULT_SANDBOX_PRICING_REQUESTS.filter(
            (sp) => !pricingRes.items.some((bp) => bp.id === sp.id),
          ),
        ]
      : pricingRes.items
    : null;

  return {
    mode: 'dashboard' as const,
    user: authedSession.user,
    seeds: {
      milestones: milestoneRes.ok ? milestoneRes.items : [],
      financeCanView: financeRes.ok,
      financeEntries: financeRes.ok ? financeRes.entries : [],
      budgetRows: financeRes.ok ? financeRes.budgetRows : [],
      notes: notesRes.ok ? notesRes.items : [],
      filingDocs: filingRes.ok ? filingRes.items : [],
    },
    blueprintStats: {
      crmVisibleCount: crmItems ? crmItems.length : null,
      crmScope: crmRes.ok ? crmRes.scope : null,
      pricingPendingCount: pricingItems
        ? pricingItems.filter((p) => p.status === 'pending_approval').length
        : null,
      pricingTotalCount: pricingItems ? pricingItems.length : null,
    },
    stats: {
      produkTotal: produkItems.length,
      produkAktif: produkItems.filter((p) => p.aktif).length,
      dokumenTotal: dokumenItems.length,
      dokumenTerkirim: dokumenItems.filter((d) => d.status === 'terkirim').length,
      dokumenDraft: dokumenItems.filter((d) => d.status === 'draft').length,
    },
    canReadAudit,
    canManageUsers,
    recentAudit: canReadAudit ? listAuditLogs(6) : [],
  };
}

type AdminDashboardData = Extract<
  Awaited<ReturnType<typeof loader>>,
  { mode: 'dashboard' }
>;

export default function AdminDashboardPage({
  loaderData,
}: Route.ComponentProps) {
  return <AdminDashboardView data={loaderData} />;
}

function AdminDashboardView({ data }: { data: AdminDashboardData }) {
  const {
    user,
    seeds,
    blueprintStats,
    stats,
    canReadAudit,
    canManageUsers,
    recentAudit,
  } = data;

  const [milestones, setMilestones] = useState<MilestoneChecklistItem[]>(
    seeds.milestones,
  );
  const [financeEntries, setFinanceEntries] = useState<LeanFinanceEntry[]>(
    seeds.financeEntries,
  );
  const [budgetRows, setBudgetRows] = useState<BudgetPlanRow[]>(
    seeds.budgetRows,
  );
  const [notesList, setNotesList] = useState<CatatanUmumRecord[]>(seeds.notes);
  const [filingList, setFilingList] = useState<DokumenFilingRecord[]>(
    seeds.filingDocs,
  );
  const [principalList, setPrincipalList] = useState<PrincipalRecord[]>([]);

  const { pushFeedback } = useToast();
  const [isExporting, setIsExporting] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [filterModul, setFilterModul] = useState<string>('semua');
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOrSeedMilestones(),
      seeds.financeCanView ? loadOrSeedFinanceEntries() : Promise.resolve([]),
      seeds.financeCanView ? loadOrSeedBudgetPlans() : Promise.resolve([]),
      loadOrSeedNotes(),
      loadOrSeedFilingDocs(),
      loadOrSeedPrincipals(),
    ]).then(([ms, fin, bud, nt, fl, prc]) => {
      if (!active) return;
      setMilestones(ms);
      if (seeds.financeCanView) {
        setFinanceEntries(fin);
        setBudgetRows(bud);
      }
      setNotesList(nt);
      setFilingList(fl);
      setPrincipalList(prc);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [seeds.financeCanView]);

  useSqlRealtimeSubscription(
    [
      'pencapaian',
      'keuangan',
      'rencana_anggaran',
      'catatan',
      'dokumen_gdrive',
      'mitra',
    ],
    (modul) => {
      if (modul === 'pencapaian') {
        const snap = d1RealtimeCache.getCachedSnapshot('pencapaian');
        if (snap) setMilestones(snap);
      } else if (modul === 'keuangan' && seeds.financeCanView) {
        const snap = d1RealtimeCache.getCachedSnapshot('keuangan');
        if (snap) setFinanceEntries(sortFinanceLatestFirst(snap));
      } else if (modul === 'rencana_anggaran' && seeds.financeCanView) {
        const snap = d1RealtimeCache.getCachedSnapshot('rencana_anggaran');
        if (snap) setBudgetRows(snap);
      } else if (modul === 'catatan') {
        const snap = d1RealtimeCache.getCachedSnapshot('catatan');
        if (snap) setNotesList(sortNotesPinnedFirst(snap));
      } else if (modul === 'dokumen_gdrive') {
        const snap = d1RealtimeCache.getCachedSnapshot('dokumen_gdrive');
        if (snap) setFilingList(sortDocsLatestFirst(snap));
      } else if (modul === 'mitra') {
        const snap = d1RealtimeCache.getCachedSnapshot('mitra');
        if (snap) setPrincipalList(snap);
      }
    },
  );

  const milestoneSummary = useMemo(
    () => computeMilestoneSummary(milestones),
    [milestones],
  );
  const normalizedQuery = searchText.trim().toLowerCase();

  const achievedMilestones = useMemo(() => {
    const base = milestones.filter((m) => m.status === 'tercapai');
    if (filterModul !== 'semua' && filterModul !== 'milestone') return [];
    if (!normalizedQuery) return base;
    return base.filter(
      (m) =>
        m.judul.toLowerCase().includes(normalizedQuery) ||
        m.fase.toLowerCase().includes(normalizedQuery) ||
        m.pic.toLowerCase().includes(normalizedQuery) ||
        m.buktiPencapaian.toLowerCase().includes(normalizedQuery),
    );
  }, [milestones, filterModul, normalizedQuery]);

  const activeMilestones = useMemo(() => {
    const base = milestones.filter((m) => m.status === 'proses');
    if (filterModul !== 'semua' && filterModul !== 'milestone') return [];
    if (!normalizedQuery) return base;
    return base.filter(
      (m) =>
        m.judul.toLowerCase().includes(normalizedQuery) ||
        m.fase.toLowerCase().includes(normalizedQuery) ||
        m.pic.toLowerCase().includes(normalizedQuery) ||
        m.targetWaktu.toLowerCase().includes(normalizedQuery),
    );
  }, [milestones, filterModul, normalizedQuery]);

  const financeSummary = useMemo(
    () => computeFinanceSummary(financeEntries),
    [financeEntries],
  );
  const recentFinanceEntries = useMemo(() => {
    if (filterModul !== 'semua' && filterModul !== 'keuangan') return [];
    const base = sortFinanceLatestFirst(financeEntries);
    const filtered = normalizedQuery
      ? base.filter((tx) =>
          tx.deskripsi.toLowerCase().includes(normalizedQuery),
        )
      : base;
    return filtered.slice(0, 4);
  }, [financeEntries, filterModul, normalizedQuery]);

  const budgetSummary = useMemo(
    () => computeBudgetSummary(budgetRows),
    [budgetRows],
  );
  const sortedNotes = useMemo(() => {
    const base = sortNotesPinnedFirst(notesList);
    if (filterModul !== 'semua' && filterModul !== 'catatan') return [];
    if (!normalizedQuery) return base;
    return base.filter(
      (n) =>
        n.judul.toLowerCase().includes(normalizedQuery) ||
        n.isi.toLowerCase().includes(normalizedQuery) ||
        n.kategori.toLowerCase().includes(normalizedQuery),
    );
  }, [notesList, filterModul, normalizedQuery]);

  const sortedFiles = useMemo(() => {
    const base = sortDocsLatestFirst(filingList);
    if (filterModul !== 'semua' && filterModul !== 'berkas') return [];
    if (!normalizedQuery) return base;
    return base.filter(
      (d) =>
        d.judul.toLowerCase().includes(normalizedQuery) ||
        d.nomorDokumen.toLowerCase().includes(normalizedQuery) ||
        d.kategoriRak.toLowerCase().includes(normalizedQuery),
    );
  }, [filingList, filterModul, normalizedQuery]);

  const filteredAudit = useMemo(() => {
    if (!normalizedQuery) return recentAudit;
    return recentAudit.filter(
      (a) =>
        a.action.toLowerCase().includes(normalizedQuery) ||
        (a.actorEmail ?? '').toLowerCase().includes(normalizedQuery) ||
        a.resourceType.toLowerCase().includes(normalizedQuery),
    );
  }, [recentAudit, normalizedQuery]);

  async function handleExportJson() {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const payload = await exportAllLocalPortalDataForMigration();
      const jsonString = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const fileName = `gmg-portal-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'Cadangan JSON Siap',
        message:
          'Cadangan data JSON siap diunduh untuk penyimpanan atau migrasi Cloudflare.',
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal mengekspor cadangan data lokal.',
      });
    } finally {
      setIsExporting(false);
    }
  }

  async function handleImportJson(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as CloudflareMigrationSnapshot;
      const ok = await importLocalPortalDataSnapshot(parsed);
      if (!ok) {
        pushFeedback({
          ok: false,
          fileName: file.name,
          message: 'Format berkas JSON cadangan tidak valid.',
        });
        return;
      }
      setMilestones(parsed.data.milestones ?? []);
      setFinanceEntries(parsed.data.financeEntries ?? []);
      setBudgetRows(parsed.data.budgetPlans ?? []);
      setNotesList(parsed.data.catatanUmum ?? []);
      setFilingList(parsed.data.dokumenFiling ?? []);
      pushFeedback({
        ok: true,
        mediaKind: 'sync',
        fileName: file.name,
        title: 'Data Dipulihkan',
        message: 'Data lokal berhasil dipulihkan dari berkas JSON cadangan.',
      });
    } catch {
      pushFeedback({
        ok: false,
        fileName: file.name,
        message: 'Berkas JSON gagal dibaca atau format tidak sesuai.',
      });
    } finally {
      if (importInputRef.current) {
        importInputRef.current.value = '';
      }
    }
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Internal' },
        { label: 'Dashboard Pencapaian' },
      ]}
      title="Dashboard"
      subtitle={`Re-Launch ${BLUEPRINT_COMPANY_PROFILE.targetReLaunching}`}
      headerSearch={{
        value: searchText,
        onChange: setSearchText,
        placeholder: 'Cari milestone, transaksi, catatan, berkas, atau audit...',
        filters: [
          {
            id: 'dashboard-modul',
            label: 'Fokus Modul',
            value: filterModul,
            defaultValue: 'semua',
            onChange: setFilterModul,
            options: [
              { value: 'semua', label: 'Semua Modul' },
              { value: 'milestone', label: 'Target & Milestone' },
              { value: 'keuangan', label: 'Transaksi Keuangan' },
              { value: 'catatan', label: 'Catatan Umum' },
              { value: 'berkas', label: 'Arsip Berkas' },
            ],
          },
        ],
      }}
    >
      {/* Kartu Utama Progres Pencapaian Keseluruhan */}
      <Card className="p-3.5 sm:p-5 bg-[var(--warna-permukaan-sekunder)] space-y-3 sm:space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-[var(--warna-aksen-emas)] sm:text-xs">
              Ringkasan Pencapaian Tim Internal · PIC:{' '}
              {BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama}
            </p>
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)] tabular-nums sm:text-lg">
              {milestoneSummary.tercapai} dari {milestoneSummary.total} Target
              Tercapai ({milestoneSummary.rataRataPersen}% Rata-rata Progres)
            </h2>
            <p className="text-[11px] text-[var(--warna-teks-sekunder)] sm:text-xs">
              {milestoneSummary.proses} target sedang berjalan ·{' '}
              {milestoneSummary.belum} target menunggu dimulai · Produk aktif:{' '}
              {stats.produkAktif} · Dokumen tersimpan: {stats.dokumenTotal}.
            </p>
          </div>
          <Link
            to="/admin/milestone"
            className="inline-flex min-h-9 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] px-3.5 text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] transition-colors hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] whitespace-nowrap shrink-0 sm:min-h-10 sm:px-4"
          >
            Buka Milestone Checklist
          </Link>
        </div>

        {/* Progress Bar Pencapaian */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--warna-latar)] sm:h-2.5">
          <div
            className="h-full rounded-full bg-[var(--warna-aksen-emas-bg)] transition-all duration-300"
            style={{ width: `${milestoneSummary.rataRataPersen}%` }}
          />
        </div>
      </Card>

      {/* Daftar Apa yang Sudah Dicapai & Sedang Berjalan */}
      <div className="grid grid-cols-1 gap-3.5 sm:gap-6 lg:grid-cols-2">
        <Card className="p-3.5 space-y-2.5 sm:p-5 sm:space-y-3">
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-sm font-semibold sm:text-base">
              Sudah Dicapai ({achievedMilestones.length})
            </h2>
            <Link
              to="/admin/milestone"
              className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Kelola Target →
            </Link>
          </div>

          {achievedMilestones.length === 0 ? (
            <p className="py-4 text-xs text-[var(--warna-teks-muted)]">
              Belum ada milestone berstatus tercapai. Tandai target selesai pada
              menu Target &amp; Milestone.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {achievedMilestones.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[var(--warna-teks-utama)]">
                      {item.judul}
                    </p>
                    <span className="shrink-0 rounded bg-[var(--warna-sukses-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warna-sukses)]">
                      Tercapai
                    </span>
                  </div>
                  {item.buktiPencapaian && (
                    <p className="mt-1 text-[var(--warna-teks-sekunder)]">
                      {item.buktiPencapaian}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
                    {item.fase} · PIC: {item.pic}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-3.5 space-y-2.5 sm:p-5 sm:space-y-3">
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-sm font-semibold sm:text-base">
              Sedang Dikerjakan ({activeMilestones.length})
            </h2>
            <Link
              to="/admin/milestone"
              className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Kelola Target →
            </Link>
          </div>

          {activeMilestones.length === 0 ? (
            <p className="py-4 text-xs text-[var(--warna-teks-muted)]">
              Saat ini belum ada target yang sedang ditandai berjalan. Buka Target
              &amp; Milestone untuk memperbarui progres tim.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {activeMilestones.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[var(--warna-teks-utama)]">
                      {item.judul}
                    </p>
                    <span className="tabular-nums shrink-0 rounded bg-[var(--warna-peringatan-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warna-peringatan)]">
                      {item.progresPersen}%
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--warna-teks-muted)]">
                    {item.fase} · Target: {formatMilestoneDeadline(item.targetWaktu)} · PIC: {item.pic}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Ringkasan Modul Inti: Keuangan Umum, Catatan Umum, Berkas Filing */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {seeds.financeCanView && (
          <Card className="p-3.5 flex flex-col justify-between sm:p-5">
            <div>
              <p className="text-xs text-[var(--warna-teks-muted)]">
                Keuangan Umum
              </p>
              <div className="mt-2 space-y-1 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--warna-teks-sekunder)]">Rencana</span>
                  <span className="font-semibold text-[var(--warna-aksen-emas)]">
                    Rp {financeSummary.totalRencanaRp.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--warna-teks-sekunder)]">Pengeluaran</span>
                  <span className="font-semibold text-[var(--warna-error)]">
                    Rp {financeSummary.totalPengeluaranRp.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--warna-teks-sekunder)]">Pemasukan</span>
                  <span className="font-semibold text-[var(--warna-sukses)]">
                    Rp {financeSummary.totalPemasukanRp.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4 pt-1">
              <Link
                to="/admin/keuangan"
                className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
              >
                Lihat Keuangan Umum →
              </Link>
            </div>
          </Card>
        )}

        <Card className="p-3.5 flex flex-col justify-between sm:p-5">
          <div>
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Catatan Umum Tim
            </p>
            <p className="tabular-nums mt-1.5 text-lg font-semibold text-[var(--warna-teks-utama)] sm:mt-2 sm:text-xl">
              {sortedNotes.length} Catatan
            </p>
            <p className="mt-0.5 text-xs text-[var(--warna-teks-sekunder)] sm:mt-1">
              {sortedNotes.filter((n) => n.disematkan).length} catatan disematkan
            </p>
          </div>
          <div className="mt-3 pt-1 sm:mt-4">
            <Link
              to="/admin/catatan"
              className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Buka Catatan Umum →
            </Link>
          </div>
        </Card>

        <Card className="p-3.5 flex flex-col justify-between sm:p-5">
          <div>
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Berkas &amp; Dokumen Filing
            </p>
            <p className="tabular-nums mt-1.5 text-lg font-semibold text-[var(--warna-teks-utama)] sm:mt-2 sm:text-xl">
              {sortedFiles.length} Berkas
            </p>
            <p className="mt-1 text-xs text-[var(--warna-teks-sekunder)]">
              Arsip legal, pajak, bank, PO &amp; SOP
            </p>
          </div>
          <div className="mt-4 pt-1">
            <Link
              to="/admin/dokumen"
              className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Kelola Berkas Filing →
            </Link>
          </div>
        </Card>
      </div>

      {/* Ringkasan Transaksi Terbaru, Catatan Terkini & Berkas Filing */}
      <div className="grid grid-cols-1 gap-3.5 sm:gap-6 lg:grid-cols-3">
        {seeds.financeCanView && (
          <Card className="p-3.5 space-y-2.5 sm:p-5 sm:space-y-3">
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-sm font-semibold">Transaksi Keuangan Terbaru</h2>
              <Link
                to="/admin/keuangan"
                className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
              >
                Semua →
              </Link>
            </div>
            {recentFinanceEntries.length === 0 ? (
              <p className="py-3 text-xs text-[var(--warna-teks-muted)]">
                Belum ada transaksi dicatat. Tambahkan pengeluaran atau pemasukan
                di Keuangan Umum.
              </p>
            ) : (
              <ul className="space-y-2 text-xs tabular-nums">
                {recentFinanceEntries.map((tx) => (
                  <li
                    key={tx.id}
                    className="flex items-start justify-between gap-2 py-0.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--warna-teks-utama)]">
                        {tx.deskripsi}
                      </p>
                      <p className="text-[11px] text-[var(--warna-teks-muted)]">
                        {formatTanggalSingkatWib(tx.tanggal)} ·{' '}
                        {tx.jenis === 'rencana'
                          ? 'Rencana (Belum realisasi)'
                          : tx.jenis === 'pemasukan'
                            ? 'Pemasukan'
                            : 'Pengeluaran'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-semibold ${
                        tx.jenis === 'rencana'
                          ? 'text-[var(--warna-aksen-emas)]'
                          : tx.jenis === 'pemasukan'
                            ? 'text-[var(--warna-sukses)]'
                            : 'text-[var(--warna-error)]'
                      }`}
                    >
                      {tx.jenis === 'rencana'
                        ? ''
                        : tx.jenis === 'pemasukan'
                          ? '+'
                          : '-'}
                      Rp {tx.nominalRp.toLocaleString('id-ID')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        <Card className="p-3.5 space-y-2.5 sm:p-5 sm:space-y-3">
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-sm font-semibold">Catatan Umum Terbaru</h2>
            <Link
              to="/admin/catatan"
              className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Semua →
            </Link>
          </div>
          {sortedNotes.length === 0 ? (
            <p className="py-3 text-xs text-[var(--warna-teks-muted)]">
              Belum ada catatan rapat atau catatan operasional. Buat catatan
              pertama di menu Catatan Umum.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {sortedNotes.slice(0, 3).map((note) => (
                <li
                  key={note.id}
                  className="py-0.5"
                >
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/admin/catatan/${note.id}`}
                      className="truncate font-semibold text-[var(--warna-teks-utama)] transition-colors hover:text-[var(--warna-aksen-emas)]"
                    >
                      {note.judul}
                    </Link>
                    {note.disematkan && (
                      <span className="shrink-0 text-[10px] font-semibold text-[var(--warna-aksen-emas)]">
                        Prioritas
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
                    {note.kategori} ·{' '}
                    {formatTanggalSingkatWib(
                      note.createdAtIso || note.updatedAtIso,
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-3.5 space-y-2.5 sm:p-5 sm:space-y-3">
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-sm font-semibold">Arsip Berkas Terbaru</h2>
            <Link
              to="/admin/dokumen"
              className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Semua →
            </Link>
          </div>
          {sortedFiles.length === 0 ? (
            <p className="py-3 text-xs text-[var(--warna-teks-muted)]">
              Belum ada berkas filing diarsipkan. Unggah atau daftarkan arsip di
              Berkas &amp; Dokumen.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {sortedFiles.slice(0, 3).map((doc) => (
                <li
                  key={doc.id}
                  className="py-0.5"
                >
                  <p className="truncate font-semibold text-[var(--warna-teks-utama)]">
                    {doc.judul}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
                    {doc.kategoriRak} · No. {doc.nomorDokumen} ({formatTanggalSingkatWib(doc.tanggalDokumen)})
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Operasional Komersial & Produk */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <Card className="p-3 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">
            Daftar Produk
          </p>
          <p className="tabular-nums mt-1 text-sm font-semibold sm:mt-2 sm:text-lg">
            {stats.produkAktif}/{stats.produkTotal} Aktif
          </p>
          <Link
            to="/admin/penawaran"
            className="mt-2 inline-block text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
          >
            Buka Penawaran →
          </Link>
        </Card>

        <Card className="p-3 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">
            Dokumen Penawaran
          </p>
          <p className="tabular-nums mt-1 text-sm font-semibold sm:mt-2 sm:text-lg">
            {stats.dokumenTotal} Dokumen · {stats.dokumenTerkirim} Terkirim
          </p>
          <Link
            to="/admin/penawaran"
            className="mt-2 inline-block text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
          >
            Buka Studio Dokumen →
          </Link>
        </Card>

        <Card className="p-3 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">
            Principal &amp; Mitra
          </p>
          <p className="tabular-nums mt-1 text-sm font-semibold sm:mt-2 sm:text-lg">
            {principalList.length} Principal ·{' '}
            {principalList.reduce((acc, p) => acc + p.produk.length, 0)} Item
          </p>
          <Link
            to="/admin/database?tab=mitra"
            className="mt-2 inline-block text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
          >
            Kelola Mitra →
          </Link>
        </Card>

        {blueprintStats.crmVisibleCount !== null && (
          <Card className="p-3 sm:p-4">
            <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">
              Database Klien
            </p>
            <p className="tabular-nums mt-1 text-sm font-semibold sm:mt-2 sm:text-lg">
              {blueprintStats.crmVisibleCount} Entitas
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Link
                to="/admin/database?tab=klien"
                className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
              >
                Buka Klien →
              </Link>
            </div>
          </Card>
        )}
      </div>

      {/* Cadangan & Persiapan Migrasi Cloudflare */}
      <Card className="p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
              Cadangan Data &amp; Persiapan Migrasi Cloudflare
            </h2>
            <p className="mt-1 text-xs text-[var(--warna-teks-sekunder)]">
              Seluruh perubahan pada portal disimpan otomatis di browser ini. Unduh cadangan JSON kapan saja untuk arsip atau pemindahan ke Cloudflare D1.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isExporting}
              onClick={handleExportJson}
            >
              Ekspor Data (.json)
            </Button>
            <label className="relative inline-flex min-h-9 items-center overflow-hidden rounded-md border border-[var(--warna-border-kuat)] px-3 text-xs font-semibold text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] cursor-pointer">
              <span>Pulihkan JSON</span>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </Card>

      {canManageUsers && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                Manajemen Pengguna &amp; Peran Tim Internal
              </h2>
              <p className="text-xs text-[var(--warna-teks-sekunder)]">
                Tambahkan akun tim internal, atur peran
                viewer/editor/admin/super_admin, dan nonaktifkan sesi secara
                langsung.
              </p>
            </div>
            <Link
              to="/admin/pengguna"
              className="inline-flex min-h-10 items-center rounded-md border border-[var(--warna-border-kuat)] px-4 text-xs font-semibold text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
            >
              Kelola Pengguna
            </Link>
          </div>
        </Card>
      )}

      {canReadAudit && (
        <section aria-labelledby="judul-aktivitas-audit" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="judul-aktivitas-audit"
              className="text-base font-semibold text-[var(--warna-teks-utama)]"
            >
              Aktivitas Audit Terbaru
            </h2>
            <Link
              to="/admin/audit-log"
              className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
            >
              Lihat Semua →
            </Link>
          </div>

          <Card className="overflow-hidden">
            {filteredAudit.length === 0 ? (
              <p className="p-5 text-sm text-[var(--warna-teks-muted)]">
                Belum ada catatan aktivitas yang sesuai dengan pencarian.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                      <th className="px-4 py-3 font-semibold">Waktu</th>
                      <th className="px-4 py-3 font-semibold">Aktor</th>
                      <th className="px-4 py-3 font-semibold">Aksi</th>
                      <th className="px-4 py-3 font-semibold">Sumber Daya</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAudit.map((entry) => (
                      <tr
                        key={entry.id}
                        className="border-b border-[var(--warna-border)] last:border-b-0"
                      >
                        <td className="px-4 py-2.5 text-[var(--warna-teks-muted)] whitespace-nowrap">
                          {formatTanggalWaktuWib(entry.createdAtIso, {
                            includeSeconds: true,
                            shortMonth: true,
                          })}
                        </td>
                        <td className="px-4 py-2.5">
                          {entry.actorEmail ?? 'Anonim'}
                          {entry.actorRole ? ` (${entry.actorRole})` : ''}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[var(--warna-teks-utama)]">
                          {entry.action}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--warna-teks-sekunder)]">
                          {entry.resourceType}
                          {entry.resourceId ? ` · ${entry.resourceId}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      )}
    </AdminLayout>
  );
}
