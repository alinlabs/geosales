import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { Eye, Map as MapIcon, Trash2 } from 'lucide-react';
import type { Route } from './+types/route';
import { ActionMenu, AdminLayout, useToast } from '@/components';
import {
  d1RealtimeCache,
  useSqlRealtimeSubscription,
} from '@/lib/cloudflare/d1-realtime-cache';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { DEFAULT_SANDBOX_CRM_RECORDS } from '@/data/default-enterprise-catalog';
import { isTempDevSandboxUser } from '@/lib/dev-sandbox/sandbox-config';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import { GeoMarketingMap } from '@/pages/admin/crm/components/geomarketing-map';
import { listCrmForAdmin } from '@/services/blueprint-portal-store';
import {
  filterGeoMarketingPins,
  mergeGeoMarketingPins,
} from '@/services/geomarketing-logic';
import {
  deleteLocalGeoMarketingPin,
  deleteLocalPrincipal,
  loadOrSeedGeoMarketingPins,
  loadOrSeedPelanggan,
  loadOrSeedPrincipals,
} from '@/services/local-portal-db';
import {
  computePrincipalProfitSummary,
  filterPrincipalRecords,
  getPrincipalStatusMeta,
  resolvePrincipalSpesialisasi,
  sortPrincipalLatestFirst,
} from '@/services/principal-logic';
import { getProspekRepository } from '@/services/prospek-repository';
import type {
  GeoMarketingPin,
  KlienKategori,
  MitraSpesialisasi,
  PelangganRecord,
  PrincipalRecord,
  PrincipalStatus,
  PrincipalTier,
} from '@/types/blueprint';
import { DatabaseHeaderActions } from './components/database-header-actions';
import { LegendInfoPopover } from './components/legend-info-popover';
import { DatabaseKlienTable } from './components/database-klien-table';
import { DatabaseExtraMitraRows } from './components/database-extra-mitra-rows';
import { DatabaseDeleteModals } from './components/database-delete-modals';
import { buildDatabaseHeaderSearchConfig } from './lib/database-header-search';
import {
  importDatabaseTextFile,
  importDatabaseXlsxFile,
} from './lib/database-io-handlers';
import {
  buildKlienMapPins,
  buildMitraMapPins,
  resolveDatabaseTab,
  type DatabaseTabId,
} from './lib/database-tabs';
import { normalizeKlienKategori } from './lib/klien-kategori';

export function meta() {
  return adminNoIndexMeta('Database — Klien & Mitra');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'operations:read');
  const url = new URL(request.url);
  const requestedTab = url.searchParams.get('tab');

  const canReadCrm = canPerformAdminAction(session.user, 'crm:read_own');
  const canWriteCrm = canPerformAdminAction(session.user, 'crm:write');
  const canReadWebsiteLeads = canPerformAdminAction(session.user, 'kontak:read');
  const canWritePrincipal =
    canPerformAdminAction(session.user, 'crm:write') ||
    canPerformAdminAction(session.user, 'operations:write');

  const crmRes = canReadCrm ? listCrmForAdmin(session, {}) : null;
  const crmRecords =
    crmRes && crmRes.ok
      ? crmRes.items.length > 0
        ? crmRes.items
        : isTempDevSandboxUser(session.user)
          ? DEFAULT_SANDBOX_CRM_RECORDS
          : []
      : [];
  const websiteLeads = canReadWebsiteLeads
    ? await getProspekRepository().listProspekForAdmin()
    : [];

  const initialTab = resolveDatabaseTab({ requestedTab, canReadCrm });

  return {
    user: session.user,
    records: crmRecords,
    websiteLeads,
    canReadCrm,
    canWriteCrm,
    canReadWebsiteLeads,
    canWritePrincipal,
    initialTab,
    initialGeoPins: [] as GeoMarketingPin[],
    initialPelangganSeed: [] as PelangganRecord[],
    initialPrincipalSeed: [] as PrincipalRecord[],
  };
}

export default function AdminDatabasePage({ loaderData }: Route.ComponentProps) {
  const {
    user,
    records,
    websiteLeads,
    canReadCrm,
    canWriteCrm,
    canReadWebsiteLeads,
    canWritePrincipal,
    initialTab,
    initialGeoPins,
    initialPelangganSeed,
    initialPrincipalSeed,
  } = loaderData;

  const location = useLocation();
  const [searchParams] = useSearchParams();

  const tabFromUrl = searchParams.get('tab');
  const resolvedUrlTab = useMemo(
    () =>
      resolveDatabaseTab({
        requestedTab: tabFromUrl ?? initialTab,
        canReadCrm,
      }),
    [tabFromUrl, initialTab, canReadCrm],
  );

  const [activeTab, setActiveTab] = useState<DatabaseTabId>(resolvedUrlTab);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [showTopMap, setShowTopMap] = useState(true);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const xlsxInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setActiveTab(resolvedUrlTab);
    setSelectedPinId(null);
  }, [resolvedUrlTab]);

  // ---- Shared feedback ----
  const { pushFeedback } = useToast();

  useEffect(() => {
    const state = location.state as {
      feedback?: {
        ok: boolean;
        message: string;
        title?: string;
        mediaKind?:
          | 'create'
          | 'update'
          | 'delete'
          | 'upload'
          | 'download'
          | 'sync';
        fileName?: string;
        mimeType?: string;
        imageUrl?: string | null;
      };
      focusPinId?: string;
    } | null;
    if (state?.feedback) {
      pushFeedback(state.feedback);
    }
    if (state?.focusPinId) {
      setSelectedPinId(state.focusPinId);
    }
    if ((state?.feedback || state?.focusPinId) && window.history.state) {
      window.history.replaceState(
        { ...window.history.state, usr: null },
        '',
      );
    }
  }, [location.state, pushFeedback]);

  // ---- Klien state ----
  const [savedGeoPins, setSavedGeoPins] = useState<GeoMarketingPin[]>([
    ...initialGeoPins,
  ]);
  const [pelangganRecords, setPelangganRecords] = useState<PelangganRecord[]>([
    ...initialPelangganSeed,
  ]);
  const [klienSearch, setKlienSearch] = useState('');
  const [klienKategoriFilter, setKlienKategoriFilter] = useState<
    'semua' | KlienKategori
  >('semua');
  const [pinDeleteTarget, setPinDeleteTarget] =
    useState<GeoMarketingPin | null>(null);
  const [isDeletingPin, setIsDeletingPin] = useState(false);

  // ---- Mitra (Principal) state ----
  const [principalRecords, setPrincipalRecords] = useState<PrincipalRecord[]>(
    () => [...initialPrincipalSeed],
  );
  const [mitraSearch, setMitraSearch] = useState('');
  const [mitraSpesialisasiFilter, setMitraSpesialisasiFilter] = useState<
    MitraSpesialisasi | 'semua'
  >('semua');
  const [mitraTierFilter, setMitraTierFilter] = useState<
    PrincipalTier | 'semua'
  >('semua');
  const [mitraStatusFilter, setMitraStatusFilter] = useState<
    PrincipalStatus | 'semua'
  >('semua');
  const [principalDeleteTarget, setPrincipalDeleteTarget] =
    useState<PrincipalRecord | null>(null);
  const [isDeletingPrincipal, setIsDeletingPrincipal] = useState(false);

  // ---- Hydrate from Cloudflare D1 SQL ----
  useEffect(() => {
    let active = true;
    loadOrSeedPrincipals().then((items) => {
      if (!active) return;
      setPrincipalRecords(sortPrincipalLatestFirst(items));
    });
    loadOrSeedGeoMarketingPins().then((loaded) => {
      if (!active) return;
      setSavedGeoPins(loaded);
    });
    loadOrSeedPelanggan().then((customers) => {
      if (!active) return;
      setPelangganRecords(customers);
    });
    return () => {
      active = false;
    };
  }, [initialPrincipalSeed, initialGeoPins, initialPelangganSeed]);

  useSqlRealtimeSubscription(
    ['mitra', 'klien', 'layanan_pelanggan'],
    (modul) => {
      if (modul === 'mitra') {
        const snap = d1RealtimeCache.getCachedSnapshot('mitra');
        if (snap) setPrincipalRecords(sortPrincipalLatestFirst(snap));
      } else if (modul === 'klien') {
        const snap = d1RealtimeCache.getCachedSnapshot('klien');
        if (snap) setSavedGeoPins(snap);
      } else if (modul === 'layanan_pelanggan') {
        const snap = d1RealtimeCache.getCachedSnapshot('layanan_pelanggan');
        if (snap) setPelangganRecords(snap);
      }
    },
  );

  // ---- Unified pins ----
  const allUnifiedPins = useMemo(
    () =>
      mergeGeoMarketingPins({
        savedPins: savedGeoPins,
        crmRecords: records,
      }),
    [savedGeoPins, records],
  );

  const allKlienPins = useMemo(
    () => buildKlienMapPins(allUnifiedPins),
    [allUnifiedPins],
  );

  const filteredKlienPins = useMemo(
    () =>
      filterGeoMarketingPins(allKlienPins, {
        kategori: klienKategoriFilter,
        q: klienSearch,
      }),
    [allKlienPins, klienKategoriFilter, klienSearch],
  );

  const allMitraPins = useMemo(
    () =>
      buildMitraMapPins({
        principals: principalRecords,
        allPins: allUnifiedPins,
      }),
    [principalRecords, allUnifiedPins],
  );

  const filteredPrincipals = useMemo(
    () =>
      filterPrincipalRecords(principalRecords, {
        q: mitraSearch,
        tier: mitraTierFilter,
        status: mitraStatusFilter,
        spesialisasi: mitraSpesialisasiFilter,
      }),
    [
      principalRecords,
      mitraSearch,
      mitraTierFilter,
      mitraStatusFilter,
      mitraSpesialisasiFilter,
    ],
  );

  const filteredMitraPins = useMemo(() => {
    const q = mitraSearch.trim().toLowerCase();
    const visiblePrincipalIds = new Set(filteredPrincipals.map((p) => p.id));
    return allMitraPins.filter((pin) => {
      if (pin.principalId) return visiblePrincipalIds.has(pin.principalId);
      if (mitraSpesialisasiFilter !== 'semua') return false;
      if (!q) return true;
      return `${pin.namaLokasi} ${pin.kotaProvinsi} ${pin.industri} ${pin.kontakPic}`
        .toLowerCase()
        .includes(q);
    });
  }, [allMitraPins, filteredPrincipals, mitraSearch, mitraSpesialisasiFilter]);

  const extraMitraGeoPins = useMemo(
    () => filteredMitraPins.filter((pin) => !pin.principalId),
    [filteredMitraPins],
  );

  const activeMapPins =
    activeTab === 'mitra' ? filteredMitraPins : filteredKlienPins;

  const activeLegendCounts = useMemo(() => {
    const counts = {
      lead: 0,
      prospek: 0,
      qualified: 0,
      klien: 0,
      dormant: 0,
      mitra: 0,
      mitraLead: 0,
      mitraAktif: 0,
      mitraPrioritas: 0,
    };
    const principalStatusMap = new Map<string, PrincipalStatus>();
    for (const prc of principalRecords) {
      principalStatusMap.set(prc.id, prc.statusKerjasama);
    }
    for (const p of activeMapPins) {
      if (p.kategori === 'mitra_strategis') {
        counts.mitra += 1;
        const principalId = 'principalId' in p ? p.principalId : undefined;
        const st =
          typeof principalId === 'string'
            ? (principalStatusMap.get(principalId) ?? 'aktif')
            : 'aktif';
        if (st === 'prioritas') counts.mitraPrioritas += 1;
        else if (st === 'aktif') counts.mitraAktif += 1;
        else counts.mitraLead += 1;
      } else {
        const normalized = normalizeKlienKategori(p.kategori);
        counts[normalized] += 1;
      }
    }
    return counts;
  }, [activeMapPins, principalRecords]);

  function handleFocusPin(pinId: string) {
    setShowTopMap(true);
    setSelectedPinId(pinId);
    const scroller = document.querySelector('.gmg-layout-scroll');
    if (scroller) {
      scroller.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function handleConfirmDeletePin() {
    if (!pinDeleteTarget || isDeletingPin) return;
    setIsDeletingPin(true);
    await deleteLocalGeoMarketingPin(pinDeleteTarget.id);
    setSavedGeoPins((prev) =>
      prev.filter((item) => item.id !== pinDeleteTarget.id),
    );
    if (selectedPinId === pinDeleteTarget.id) {
      setSelectedPinId(null);
    }
    pushFeedback({
      ok: true,
      mediaKind: 'delete',
      message: `Data "${pinDeleteTarget.namaLokasi}" telah dihapus.`,
    });
    setPinDeleteTarget(null);
    setIsDeletingPin(false);
  }

  async function handleConfirmDeletePrincipal() {
    if (!principalDeleteTarget || isDeletingPrincipal) return;
    setIsDeletingPrincipal(true);
    await deleteLocalPrincipal(principalDeleteTarget.id);
    setPrincipalRecords((prev) =>
      prev.filter((item) => item.id !== principalDeleteTarget.id),
    );
    if (selectedPinId === `mitra-pin-${principalDeleteTarget.id}`) {
      setSelectedPinId(null);
    }
    pushFeedback({
      ok: true,
      mediaKind: 'delete',
      message: `Data mitra "${principalDeleteTarget.namaPrincipal}" telah dihapus.`,
    });
    setPrincipalDeleteTarget(null);
    setIsDeletingPrincipal(false);
  }

  async function handleImportXlsxFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await importDatabaseXlsxFile({
      file,
      activeTab,
      actorName: user.nama,
      setSavedGeoPins,
      setPelangganRecords,
      setPrincipalRecords,
      pushFeedback,
    });
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await importDatabaseTextFile({
      file,
      activeTab,
      actorName: user.nama,
      setSavedGeoPins,
      setPelangganRecords,
      setPrincipalRecords,
      pushFeedback,
    });
  }

  const headerSearchConfig = buildDatabaseHeaderSearchConfig({
    activeTab,
    mitraSearch,
    setMitraSearch,
    mitraSpesialisasiFilter,
    setMitraSpesialisasiFilter,
    mitraTierFilter,
    setMitraTierFilter,
    mitraStatusFilter,
    setMitraStatusFilter,
    klienSearch,
    setKlienSearch,
    klienKategoriFilter,
    setKlienKategoriFilter,
  });

  const canUploadActive = activeTab === 'mitra' ? canWritePrincipal : canWriteCrm;
  const entityLabel = activeTab === 'mitra' ? 'Mitra' : 'Klien';
  const addHref =
    activeTab === 'mitra'
      ? '/admin/database/mitra/tambah'
      : '/admin/database/klien/tambah';

  const headerActions = (
    <DatabaseHeaderActions
      activeTab={activeTab}
      entityLabel={entityLabel}
      addHref={addHref}
      canUploadActive={canUploadActive}
      xlsxInputRef={xlsxInputRef}
      csvInputRef={csvInputRef}
      jsonInputRef={jsonInputRef}
      filteredPrincipals={filteredPrincipals}
      filteredKlienPins={filteredKlienPins}
      allKlienPins={allKlienPins}
      principalRecords={principalRecords}
      pelangganRecords={pelangganRecords}
      pushFeedback={pushFeedback}
    />
  );

  const activeCount =
    activeTab === 'mitra' ? allMitraPins.length : allKlienPins.length;

  return (
    <AdminLayout
      user={user}
      fullWidth
      breadcrumbs={[
        { label: 'Portal Internal', href: '/admin' },
        { label: 'Database' },
        { label: entityLabel },
      ]}
      title={entityLabel}
      subtitle={`${activeCount} data`}
      headerSearch={headerSearchConfig}
      actions={headerActions}
    >
      <input
        ref={xlsxInputRef}
        type="file"
        accept=".xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        onChange={(e) => void handleImportXlsxFile(e)}
        className="hidden"
        aria-hidden="true"
        data-testid="database-import-xlsx-input"
      />
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,.tsv,text/csv,text/tab-separated-values"
        onChange={(e) => void handleImportFile(e)}
        className="hidden"
        aria-hidden="true"
        data-testid="database-import-csv-input"
      />
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleImportFile(e)}
        className="hidden"
        aria-hidden="true"
        data-testid="database-import-json-input"
      />
      {/* Full-bleed edge-to-edge simple map */}
      {showTopMap && (
        <div className="-mx-3 -mt-3.5 sm:-mx-6 sm:-mt-6" data-testid="database-top-map">
          <GeoMarketingMap
            pins={activeMapPins}
            selectedPinId={selectedPinId}
            onSelectPin={setSelectedPinId}
            pickCoordinateMode={false}
            onTogglePickMode={() => undefined}
            draftCoords={null}
            onPickCoordinates={() => undefined}
            canWrite={false}
            fitKey={activeTab}
            fullBleed
            heightClassName="aspect-[4/3] sm:aspect-[3/1]"
            legendMode={activeTab}
            showLegend={false}
            showPickButton={false}
          />
        </div>
      )}

      <div
        aria-label={entityLabel}
        className="space-y-4"
      >
        <div className="relative flex items-center justify-between gap-3">
          <div className="relative flex min-w-0 items-center gap-1.5">
            <h2
              data-testid="database-list-heading"
              className="text-base font-semibold tracking-tight text-[var(--warna-teks-utama)]"
            >
              {activeTab === 'mitra' ? 'Daftar Mitra' : 'Daftar Klien'}
            </h2>
            <LegendInfoPopover
              activeTab={activeTab}
              counts={activeLegendCounts}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowTopMap((prev) => !prev)}
            aria-expanded={showTopMap}
            data-testid="btn-toggle-database-map"
            className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)] whitespace-nowrap cursor-pointer"
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showTopMap ? 'Tutup Peta' : 'Tampilkan Peta'}</span>
          </button>
        </div>
        {activeTab === 'klien' && canReadCrm && (
          <DatabaseKlienTable
            filteredKlienPins={filteredKlienPins}
            pelangganRecords={pelangganRecords}
            selectedPinId={selectedPinId}
            canWriteCrm={canWriteCrm}
            canReadWebsiteLeads={canReadWebsiteLeads}
            websiteLeads={websiteLeads}
            onFocusPin={handleFocusPin}
            onRequestDeletePin={setPinDeleteTarget}
          />
        )}

        {activeTab === 'mitra' && (
          <div className="space-y-5" data-testid="database-mitra-section">
            <div className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
              <table
                className="w-full min-w-[780px] border-collapse text-left text-xs"
                data-testid="database-mitra-list"
              >
                <thead>
                  <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                    <th className="w-32 px-4 py-3 font-semibold whitespace-nowrap">
                      Kategori
                    </th>
                    <th className="px-4 py-3 font-semibold">Identitas Mitra</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Spesialisasi
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Produk
                    </th>
                    <th className="w-44 px-4 py-3 text-right font-semibold whitespace-nowrap">
                      Est. Keuntungan
                    </th>
                    <th className="w-16 px-4 py-3 text-right font-semibold whitespace-nowrap">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPrincipals.length === 0 &&
                  extraMitraGeoPins.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-xs text-[var(--warna-teks-muted)]"
                      >
                        Belum ada data mitra yang sesuai. Klik tombol Tambah untuk menambahkan mitra baru.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {filteredPrincipals.map((item) => {
                        const pinId = `mitra-pin-${item.id}`;
                        const isSelected = pinId === selectedPinId;
                        const statusMeta = getPrincipalStatusMeta(
                          item.statusKerjasama,
                        );
                        const profitSummary = computePrincipalProfitSummary(
                          item.produk,
                        );
                        const specSummary = resolvePrincipalSpesialisasi(
                          item.produk,
                        );
                        return (
                          <tr
                            key={item.id}
                            data-testid={`mitra-row-${item.id}`}
                            className={`border-b border-[var(--warna-border)] last:border-b-0 transition-colors ${
                              isSelected
                                ? 'bg-[var(--warna-aksen-emas-halus)]/40'
                                : 'hover:bg-[var(--warna-permukaan-sekunder)]/40'
                            }`}
                          >
                            <td className="px-4 py-3 whitespace-nowrap align-middle">
                              <span
                                className={`font-semibold ${statusMeta.textClass}`}
                              >
                                {statusMeta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <div className="min-w-0">
                                <p className="text-[11px] font-normal leading-tight text-[var(--warna-teks-muted)]">
                                  {item.kategoriUtama}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleFocusPin(pinId)}
                                  className="mt-0.5 text-left text-[13px] font-semibold leading-snug text-[var(--warna-teks-utama)] transition-colors hover:text-[var(--warna-aksen-emas)] cursor-pointer"
                                >
                                  {item.namaPrincipal}
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap align-middle">
                              {specSummary ? (
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                                    {specSummary.label}
                                  </p>
                                  {specSummary.distinctCount > 1 && (
                                    <p className="mt-0.5 text-[11px] font-normal text-[var(--warna-teks-muted)]">
                                      Dominan ({specSummary.count}/
                                      {specSummary.totalProduk} produk)
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[var(--warna-teks-muted)]">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap align-middle">
                              <span
                                className={
                                  profitSummary.totalProduk > 0
                                    ? 'font-medium tabular-nums text-[var(--warna-teks-utama)]'
                                    : 'tabular-nums text-[var(--warna-teks-muted)]'
                                }
                              >
                                {profitSummary.totalProduk} produk
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap align-middle">
                              {profitSummary.rataRataMarginPersen !== null &&
                              profitSummary.rataRataUntungRp !== null ? (
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-[var(--warna-teks-utama)]">
                                    {profitSummary.rataRataUntungRp < 0
                                      ? '-'
                                      : ''}
                                    Rp{' '}
                                    {Math.abs(
                                      profitSummary.rataRataUntungRp,
                                    ).toLocaleString('id-ID')}
                                  </p>
                                  <p className="mt-0.5 text-[11px] font-light text-[var(--warna-teks-sekunder)]">
                                    Margin{' '}
                                    {String(
                                      profitSummary.rataRataMarginPersen,
                                    ).replace('.', ',')}
                                    %
                                  </p>
                                </div>
                              ) : (
                                <span className="text-[var(--warna-teks-muted)]">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                              <ActionMenu
                                ariaLabel={`Opsi untuk ${item.namaPrincipal}`}
                                items={[
                                  {
                                    label: 'Lihat Detail',
                                    icon: Eye,
                                    href: `/admin/database/mitra/${item.id}`,
                                  },
                                  ...(canWritePrincipal
                                    ? [
                                        {
                                          label: 'Hapus',
                                          icon: Trash2,
                                          variant: 'danger' as const,
                                          onClick: () =>
                                            setPrincipalDeleteTarget(item),
                                        },
                                      ]
                                    : []),
                                ]}
                              />
                            </td>
                          </tr>
                        );
                      })}

                      <DatabaseExtraMitraRows
                        extraMitraGeoPins={extraMitraGeoPins}
                        selectedPinId={selectedPinId}
                        canWriteCrm={canWriteCrm}
                        onFocusPin={handleFocusPin}
                        onRequestDeletePin={setPinDeleteTarget}
                      />
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <DatabaseDeleteModals
        pinDeleteTarget={pinDeleteTarget}
        setPinDeleteTarget={setPinDeleteTarget}
        isDeletingPin={isDeletingPin}
        onConfirmDeletePin={handleConfirmDeletePin}
        principalDeleteTarget={principalDeleteTarget}
        setPrincipalDeleteTarget={setPrincipalDeleteTarget}
        isDeletingPrincipal={isDeletingPrincipal}
        onConfirmDeletePrincipal={handleConfirmDeletePrincipal}
      />
    </AdminLayout>
  );
}
