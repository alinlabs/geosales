import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import {
  Eye,
  Inbox,
  Map as MapIcon,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  ActionMenu,
  AdminLayout,
  Button,
  Card,
  DisclosurePanel,
  Modal,
  useToast,
} from '@/components';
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
import { formatIndonesiaPhoneWithCode } from '@/lib/utilitas/number-input';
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
  saveLocalGeoMarketingPin,
  saveLocalPelanggan,
  saveLocalPrincipal,
} from '@/services/local-portal-db';
import {
  findMatchingPelangganRecord,
  resolvePotensialProdukKlien,
} from '@/services/pelanggan-logic';
import {
  MITRA_SPESIALISASI_OPTIONS,
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_TIER_OPTIONS,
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
import { HeaderIoMenu } from './components/header-io-menus';
import { LegendInfoPopover } from './components/legend-info-popover';
import { resolveNamaKota } from './lib/address-helpers';
import {
  triggerCsvDownload,
  triggerXlsxDownload,
  type CsvDelimiter,
} from '@/lib/utilitas/spreadsheet-io';
import { exportTablesToPdf } from '@/lib/utilitas/pdf-table-export';
import {
  buildDatabaseCombinedWorkbookBuffer,
  buildKlienTemplateWorkbookBuffer,
  buildKlienWorkbookBuffer,
  buildMitraTemplateWorkbookBuffer,
  buildMitraWorkbookBuffer,
  parseDatabaseXlsxBuffer,
} from './lib/database-excel';
import {
  buildKlienCsv,
  buildKlienJson,
  buildMitraCsv,
  buildMitraJson,
  parseKlienImportFile,
  parseMitraImportFile,
} from './lib/database-import-export';
import {
  buildKlienMapPins,
  buildMitraMapPins,
  resolveDatabaseTab,
  type DatabaseTabId,
} from './lib/database-tabs';
import {
  KLIEN_KATEGORI_LIST,
  getKlienKategoriMeta,
  normalizeKlienKategori,
} from './lib/klien-kategori';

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

  function upsertById<T extends { id: string }>(
    existing: readonly T[],
    incoming: readonly T[],
  ): T[] {
    const map = new Map<string, T>();
    for (const item of existing) map.set(item.id, item);
    for (const item of incoming) map.set(item.id, item);
    return Array.from(map.values());
  }

  function triggerDownload(content: string, fileName: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleDownloadCsv(delimiter: CsvDelimiter = ',') {
    const stamp = new Date().toISOString().slice(0, 10);
    const suffix = delimiter === ';' ? '-excel-id' : '';
    const sepLabel = delimiter === ';' ? 'titik koma ;' : 'koma ,';
    if (activeTab === 'mitra') {
      const fileName = `database-mitra-gmg-${stamp}${suffix}.csv`;
      const csv = buildMitraCsv(filteredPrincipals, {
        delimiter,
        includeBom: true,
      });
      triggerCsvDownload(csv, fileName, { addBom: false });
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'CSV Mitra Diunduh',
        message: `Berhasil mengunduh ${filteredPrincipals.length} data mitra (CSV ${sepLabel}).`,
      });
      return;
    }
    const fileName = `database-klien-gmg-${stamp}${suffix}.csv`;
    const csv = buildKlienCsv(filteredKlienPins, {
      delimiter,
      includeBom: true,
    });
    triggerCsvDownload(csv, fileName, { addBom: false });
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      fileName,
      title: 'CSV Klien Diunduh',
      message: `Berhasil mengunduh ${filteredKlienPins.length} data klien (CSV ${sepLabel}).`,
    });
  }

  async function handleDownloadXlsx() {
    const stamp = new Date().toISOString().slice(0, 10);
    try {
      if (activeTab === 'mitra') {
        const fileName = `database-mitra-gmg-${stamp}.xlsx`;
        const buffer = await buildMitraWorkbookBuffer(filteredPrincipals);
        triggerXlsxDownload(buffer, fileName);
        pushFeedback({
          ok: true,
          mediaKind: 'download',
          fileName,
          title: 'Excel Mitra Diunduh',
          message: `Berhasil mengunduh ${filteredPrincipals.length} mitra lengkap dengan produk, rumus margin, riwayat & dokumen.`,
        });
        return;
      }
      const fileName = `database-klien-gmg-${stamp}.xlsx`;
      const buffer = await buildKlienWorkbookBuffer(
        filteredKlienPins,
        pelangganRecords,
      );
      triggerXlsxDownload(buffer, fileName);
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'Excel Klien Diunduh',
        message: `Berhasil mengunduh ${filteredKlienPins.length} klien lengkap dengan riwayat, dokumen & ${pelangganRecords.length} layanan pelanggan.`,
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal membuat berkas Excel (.xlsx). Silakan coba lagi.',
      });
    }
  }

  async function handleDownloadCombinedXlsx() {
    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `database-lengkap-gmg-${stamp}.xlsx`;
    try {
      const buffer = await buildDatabaseCombinedWorkbookBuffer(
        allKlienPins,
        principalRecords,
        pelangganRecords,
      );
      triggerXlsxDownload(buffer, fileName);
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'Excel Gabungan Diunduh',
        message: `Berhasil mengunduh ${allKlienPins.length} klien, ${pelangganRecords.length} layanan pelanggan & ${principalRecords.length} mitra dalam satu file Excel.`,
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal membuat berkas Excel gabungan (.xlsx).',
      });
    }
  }

  async function handleDownloadTemplateXlsx() {
    try {
      if (activeTab === 'mitra') {
        const fileName = 'template-impor-mitra-gmg.xlsx';
        const buffer = await buildMitraTemplateWorkbookBuffer();
        triggerXlsxDownload(buffer, fileName);
        pushFeedback({
          ok: true,
          mediaKind: 'download',
          fileName,
          title: 'Template Excel Mitra Diunduh',
          message: 'Template siap diisi manual lengkap dengan dropdown & rumus otomatis.',
        });
        return;
      }
      const fileName = 'template-impor-klien-gmg.xlsx';
      const buffer = await buildKlienTemplateWorkbookBuffer();
      triggerXlsxDownload(buffer, fileName);
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'Template Excel Klien Diunduh',
        message: 'Template siap diisi manual lengkap dengan dropdown & format teks aman.',
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal membuat template Excel (.xlsx).',
      });
    }
  }

  function handleDownloadJson() {
    const stamp = new Date().toISOString().slice(0, 10);
    if (activeTab === 'mitra') {
      const fileName = `database-mitra-gmg-${stamp}.json`;
      const json = buildMitraJson(filteredPrincipals);
      triggerDownload(json, fileName, 'application/json;charset=utf-8;');
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'JSON Mitra Diunduh',
        message: `Berhasil mengunduh ${filteredPrincipals.length} data mitra (JSON).`,
      });
      return;
    }
    const fileName = `database-klien-gmg-${stamp}.json`;
    const json = buildKlienJson(filteredKlienPins, pelangganRecords);
    triggerDownload(json, fileName, 'application/json;charset=utf-8;');
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      fileName,
      title: 'JSON Klien Diunduh',
      message: `Berhasil mengunduh ${filteredKlienPins.length} data klien (JSON).`,
    });
  }

  async function handleDownloadPdf() {
    const stamp = new Date().toISOString().slice(0, 10);
    try {
      if (activeTab === 'mitra') {
        const fileName = `database-mitra-gmg-${stamp}.pdf`;
        await exportTablesToPdf({
          title: 'Database Mitra',
          subtitle: `${filteredPrincipals.length} data mitra`,
          fileName,
          sections: [
            {
              title: 'Daftar Mitra',
              headers: ['Nama Mitra', 'Kategori', 'Kota / Negara', 'PIC', 'Tier', 'Status'],
              rows: filteredPrincipals.map((p) => [
                p.namaPrincipal,
                p.kategoriUtama,
                resolveNamaKota(p.alamatLengkap, p.kotaNegara),
                p.namaPic,
                p.tierKemitraan,
                getPrincipalStatusMeta(p.statusKerjasama).label,
              ]),
            },
          ],
        });
        pushFeedback({
          ok: true,
          mediaKind: 'download',
          fileName,
          title: 'PDF Mitra Diunduh',
          message: `Berhasil mengunduh ${filteredPrincipals.length} data mitra (PDF).`,
        });
        return;
      }
      const fileName = `database-klien-gmg-${stamp}.pdf`;
      await exportTablesToPdf({
        title: 'Database Klien',
        subtitle: `${filteredKlienPins.length} data klien`,
        fileName,
        sections: [
          {
            title: 'Daftar Klien',
            headers: ['Nama Klien', 'Kategori', 'Industri', 'Kota', 'PIC', 'Est. Nilai (Jt)'],
            rows: filteredKlienPins.map((pin) => [
              pin.namaLokasi,
              getKlienKategoriMeta(pin.kategori).label,
              pin.industri || '-',
              resolveNamaKota(pin.alamatLengkap, pin.kotaProvinsi),
              pin.kontakPic || '-',
              pin.estimasiNilaiJutaRp,
            ]),
          },
        ],
      });
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        fileName,
        title: 'PDF Klien Diunduh',
        message: `Berhasil mengunduh ${filteredKlienPins.length} data klien (PDF).`,
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal mengekspor PDF.',
      });
    }
  }

  async function handleImportXlsxFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const buffer = await file.arrayBuffer();
    const parsed = await parseDatabaseXlsxBuffer(file.name, buffer, user.nama, {
      preferEntity: activeTab === 'mitra' ? 'mitra' : 'klien',
    });
    if (!parsed.ok) {
      pushFeedback({ ok: false, fileName: file.name, message: parsed.message });
      return;
    }

    const summaryParts: string[] = [];

    if (parsed.pins.length > 0) {
      await Promise.all(parsed.pins.map((pin) => saveLocalGeoMarketingPin(pin)));
      setSavedGeoPins((prev) => upsertById(prev, parsed.pins));
      const totalRiwayat = parsed.pins.reduce(
        (s, p) => s + (p.riwayat?.length ?? 0),
        0,
      );
      const totalDoc = parsed.pins.reduce(
        (s, p) => s + (p.berkasTerkirim?.length ?? 0),
        0,
      );
      summaryParts.push(
        `${parsed.pins.length} klien` +
          (totalRiwayat > 0 ? ` (${totalRiwayat} riwayat)` : '') +
          (totalDoc > 0 ? ` (${totalDoc} dokumen)` : ''),
      );
    }

    if (parsed.pelanggan.length > 0) {
      await Promise.all(parsed.pelanggan.map((p) => saveLocalPelanggan(p)));
      setPelangganRecords((prev) => upsertById(prev, parsed.pelanggan));
      summaryParts.push(`${parsed.pelanggan.length} layanan pelanggan`);
    }

    if (parsed.principals.length > 0) {
      await Promise.all(parsed.principals.map((item) => saveLocalPrincipal(item)));
      setPrincipalRecords((prev) =>
        sortPrincipalLatestFirst(upsertById(prev, parsed.principals)),
      );
      const totalProduk = parsed.principals.reduce(
        (s, m) => s + m.produk.length,
        0,
      );
      const totalRiwayat = parsed.principals.reduce(
        (s, m) => s + m.riwayat.length,
        0,
      );
      summaryParts.push(
        `${parsed.principals.length} mitra` +
          (totalProduk > 0 ? ` (${totalProduk} produk)` : '') +
          (totalRiwayat > 0 ? ` (${totalRiwayat} riwayat)` : ''),
      );
    }

    pushFeedback({
      ok: true,
      mediaKind: 'upload',
      fileName: file.name,
      title: 'Impor Excel Berhasil',
      message: `Berhasil mengimpor ${summaryParts.join(', ')} dari ${file.name}.`,
    });
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const text = await file.text();
    if (activeTab === 'mitra') {
      const parsed = parseMitraImportFile(file.name, text, user.nama);
      if (!parsed.ok) {
        pushFeedback({ ok: false, fileName: file.name, message: parsed.message });
        return;
      }
      await Promise.all(parsed.principals.map((item) => saveLocalPrincipal(item)));
      setPrincipalRecords((prev) =>
        sortPrincipalLatestFirst(upsertById(prev, parsed.principals)),
      );
      pushFeedback({
        ok: true,
        mediaKind: 'upload',
        fileName: file.name,
        title: 'Impor Mitra Berhasil',
        message: `Berhasil mengimpor ${parsed.principals.length} data mitra dari ${file.name}.`,
      });
      return;
    }

    const parsed = parseKlienImportFile(file.name, text, user.nama);
    if (!parsed.ok) {
      pushFeedback({ ok: false, fileName: file.name, message: parsed.message });
      return;
    }
    await Promise.all(parsed.pins.map((pin) => saveLocalGeoMarketingPin(pin)));
    setSavedGeoPins((prev) => upsertById(prev, parsed.pins));
    const importedPelanggan = parsed.pelanggan ?? [];
    if (importedPelanggan.length > 0) {
      await Promise.all(importedPelanggan.map((p) => saveLocalPelanggan(p)));
      setPelangganRecords((prev) => upsertById(prev, importedPelanggan));
    }
    pushFeedback({
      ok: true,
      mediaKind: 'upload',
      fileName: file.name,
      title: 'Impor Klien Berhasil',
      message:
        `Berhasil mengimpor ${parsed.pins.length} data klien` +
        (importedPelanggan.length > 0
          ? ` & ${importedPelanggan.length} layanan pelanggan`
          : '') +
        ` dari ${file.name}.`,
    });
  }

  const headerSearchConfig =
    activeTab === 'mitra'
      ? {
          value: mitraSearch,
          onChange: setMitraSearch,
          placeholder: 'Cari nama mitra, spesialisasi, produk, kota, atau industri...',
          onReset: () => {
            setMitraSearch('');
            setMitraSpesialisasiFilter('semua');
            setMitraTierFilter('semua');
            setMitraStatusFilter('semua');
          },
          filters: [
            {
              id: 'mitra-spesialisasi',
              label: 'Filter Spesialisasi',
              value: mitraSpesialisasiFilter,
              defaultValue: 'semua',
              onChange: (val: string) =>
                setMitraSpesialisasiFilter(val as MitraSpesialisasi | 'semua'),
              options: [
                { value: 'semua', label: 'Semua Spesialisasi' },
                ...MITRA_SPESIALISASI_OPTIONS.map((s) => ({
                  value: s.value,
                  label: s.label,
                })),
              ],
            },
            {
              id: 'mitra-status',
              label: 'Filter Kategori Mitra',
              value: mitraStatusFilter,
              defaultValue: 'semua',
              onChange: (val: string) =>
                setMitraStatusFilter(val as PrincipalStatus | 'semua'),
              options: [
                { value: 'semua', label: 'Semua Kategori' },
                ...PRINCIPAL_STATUS_OPTIONS.map((s) => ({
                  value: s.value,
                  label: s.label,
                })),
              ],
            },
            {
              id: 'mitra-tier',
              label: 'Filter Tier Kemitraan',
              value: mitraTierFilter,
              defaultValue: 'semua',
              onChange: (val: string) =>
                setMitraTierFilter(val as PrincipalTier | 'semua'),
              options: [
                { value: 'semua', label: 'Semua Tier Kemitraan' },
                ...PRINCIPAL_TIER_OPTIONS.map((t) => ({
                  value: t.value,
                  label: t.label,
                })),
              ],
            },
          ],
        }
      : {
          value: klienSearch,
          onChange: setKlienSearch,
          placeholder: 'Cari nama klien, kota, atau industri...',
          onReset: () => {
            setKlienSearch('');
            setKlienKategoriFilter('semua');
          },
          filters: [
            {
              id: 'klien-kategori',
              label: 'Filter Status Klien',
              value: klienKategoriFilter,
              defaultValue: 'semua',
              onChange: (val: string) =>
                setKlienKategoriFilter(val as 'semua' | KlienKategori),
              options: [
                { value: 'semua', label: 'Semua Klien' },
                ...KLIEN_KATEGORI_LIST.map((item) => ({
                  value: item.value,
                  label: item.label,
                })),
              ],
            },
          ],
        };

  const canUploadActive = activeTab === 'mitra' ? canWritePrincipal : canWriteCrm;
  const entityLabel = activeTab === 'mitra' ? 'Mitra' : 'Klien';
  const addHref =
    activeTab === 'mitra'
      ? '/admin/database/mitra/tambah'
      : '/admin/database/klien/tambah';

  const headerActions = (
    <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
      {canUploadActive && (
        <HeaderIoMenu
          mode="upload"
          entityLabel={entityLabel}
          testId="header-upload-menu"
          onSelectXlsx={() => xlsxInputRef.current?.click()}
          onSelectCsv={() => csvInputRef.current?.click()}
          onSelectJson={() => jsonInputRef.current?.click()}
        />
      )}

      <HeaderIoMenu
        mode="download"
        entityLabel={entityLabel}
        testId="header-download-menu"
        onSelectXlsx={() => void handleDownloadXlsx()}
        onSelectCombinedXlsx={() => void handleDownloadCombinedXlsx()}
        onSelectTemplateXlsx={() => void handleDownloadTemplateXlsx()}
        onSelectCsv={() => handleDownloadCsv(',')}
        onSelectCsvSemicolon={() => handleDownloadCsv(';')}
        onSelectJson={handleDownloadJson}
        onSelectPdf={() => void handleDownloadPdf()}
      />

      {canUploadActive && (
        <Link
          to={addHref}
          aria-label={`Tambah ${entityLabel}`}
          title={`Tambah ${entityLabel}`}
          data-testid={activeTab === 'mitra' ? 'btn-tambah-mitra' : 'btn-tambah-klien'}
          className="ml-0.5 inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] p-0 text-[var(--warna-aksen-emas-teks-atas)] transition-colors hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </div>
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
          <div className="space-y-5">
            <div className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
              <table
                className="w-full min-w-[720px] border-collapse text-left text-xs"
                data-testid="database-klien-list"
              >
                <thead>
                  <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Kategori
                    </th>
                    <th className="px-4 py-3 font-semibold">Identitas Klien</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Potensial
                    </th>
                    <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                      Est. Anggaran
                    </th>
                    <th className="w-16 px-4 py-3 text-right font-semibold whitespace-nowrap">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredKlienPins.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-xs text-[var(--warna-teks-muted)]"
                      >
                        Belum ada data klien yang sesuai. Klik tombol Tambah untuk menambahkan klien beserta koordinat lokasinya.
                      </td>
                    </tr>
                  ) : (
                    filteredKlienPins.map((pin) => {
                      const isSelected = pin.id === selectedPinId;
                      const katMeta = getKlienKategoriMeta(pin.kategori);
                      const matchedCustomer = findMatchingPelangganRecord(
                        pelangganRecords,
                        pin.namaLokasi,
                      );
                      const potensialProduk =
                        resolvePotensialProdukKlien(matchedCustomer);

                      return (
                        <tr
                          key={pin.id}
                          data-testid={`klien-row-${pin.id}`}
                          className={`border-b border-[var(--warna-border)] last:border-b-0 transition-colors ${
                            isSelected
                              ? 'bg-[var(--warna-aksen-emas-halus)]/40'
                              : 'hover:bg-[var(--warna-permukaan-sekunder)]/40'
                          }`}
                        >
                          <td className="px-4 py-3 whitespace-nowrap align-middle">
                            <span
                              className={`font-semibold ${katMeta.textClass}`}
                            >
                              {katMeta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="min-w-0">
                              <p className="text-[11px] font-normal leading-tight text-[var(--warna-teks-muted)]">
                                {pin.industri}
                              </p>
                              <button
                                type="button"
                                onClick={() => handleFocusPin(pin.id)}
                                className="mt-0.5 text-left text-[13px] font-semibold leading-snug text-[var(--warna-teks-utama)] transition-colors hover:text-[var(--warna-aksen-emas)] cursor-pointer"
                              >
                                {pin.namaLokasi}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap align-middle">
                            {potensialProduk ? (
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                                  {potensialProduk.label}
                                </p>
                                <p className="mt-0.5 text-[11px] font-normal text-[var(--warna-teks-muted)]">
                                  {potensialProduk.interactionCount} interaksi · {potensialProduk.statusLabel}
                                </p>
                              </div>
                            ) : (
                              <span className="text-[var(--warna-teks-muted)]">
                                Belum ada riwayat
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-medium tabular-nums whitespace-nowrap align-middle text-[var(--warna-teks-utama)]">
                            {pin.estimasiNilaiJutaRp > 0
                              ? `Rp ${pin.estimasiNilaiJutaRp.toLocaleString('id-ID')} Juta`
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                            <ActionMenu
                              ariaLabel={`Opsi untuk ${pin.namaLokasi}`}
                              items={[
                                {
                                  label: 'Lihat Detail',
                                  icon: Eye,
                                  href: `/admin/database/klien/${pin.id}`,
                                },
                                ...(canWriteCrm && pin.source === 'geomarketing'
                                  ? [
                                      {
                                        label: 'Hapus',
                                        icon: Trash2,
                                        variant: 'danger' as const,
                                        onClick: () => setPinDeleteTarget(pin),
                                      },
                                    ]
                                  : []),
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {canReadWebsiteLeads && websiteLeads.length > 0 && (
              <DisclosurePanel
                expandLabel={`Lihat Prospek Masuk dari Website (${websiteLeads.length})`}
                collapseLabel="Tutup Prospek Masuk dari Website"
              >
                <div className="space-y-2.5 pt-2">
                  {websiteLeads.map((lead) => (
                    <Card key={lead.id} className="p-4 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--warna-teks-utama)]">
                          <Inbox
                            className="h-3.5 w-3.5 text-[var(--warna-aksen-emas)]"
                            aria-hidden="true"
                          />
                          <span>
                            {lead.nama}
                            {lead.organisasi ? ` · ${lead.organisasi}` : ''}
                          </span>
                        </p>
                        <span className="font-semibold text-[var(--warna-aksen-emas)]">
                          {lead.layananNama}
                        </span>
                      </div>
                      <p className="text-[var(--warna-teks-sekunder)] tabular-nums">
                        {lead.email ?? '-'} ·{' '}
                        {formatIndonesiaPhoneWithCode(lead.telepon) || '-'}
                      </p>
                      <p className="text-[var(--warna-teks-utama)]">
                        {lead.ringkasanKebutuhan}
                      </p>
                    </Card>
                  ))}
                </div>
              </DisclosurePanel>
            )}
          </div>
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

                      {extraMitraGeoPins.map((pin) => {
                        const isSelected = pin.id === selectedPinId;
                        return (
                          <tr
                            key={pin.id}
                            data-testid={`mitra-row-${pin.id}`}
                            className={`border-b border-[var(--warna-border)] last:border-b-0 transition-colors ${
                              isSelected
                                ? 'bg-[var(--warna-aksen-emas-halus)]/40'
                                : 'hover:bg-[var(--warna-permukaan-sekunder)]/40'
                            }`}
                          >
                            <td className="px-4 py-3 whitespace-nowrap align-middle">
                              <span className="font-semibold text-sky-600 dark:text-sky-400">
                                Aktif
                              </span>
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <div className="min-w-0">
                                <p className="text-[11px] font-normal leading-tight text-[var(--warna-teks-muted)]">
                                  {pin.industri}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleFocusPin(pin.id)}
                                  className="mt-0.5 text-left text-[13px] font-semibold leading-snug text-[var(--warna-teks-utama)] transition-colors hover:text-[var(--warna-aksen-emas)] cursor-pointer"
                                >
                                  {pin.namaLokasi}
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap align-middle">
                              <span className="text-[var(--warna-teks-muted)]">
                                —
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap align-middle">
                              <span className="tabular-nums text-[var(--warna-teks-muted)]">
                                0 produk
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap align-middle">
                              <span className="text-[var(--warna-teks-muted)]">
                                —
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                              <ActionMenu
                                ariaLabel={`Opsi untuk ${pin.namaLokasi}`}
                                items={[
                                  {
                                    label: 'Lihat Detail',
                                    icon: Eye,
                                    href: `/admin/database/mitra/${pin.id}`,
                                  },
                                  ...(canWriteCrm && pin.source === 'geomarketing'
                                    ? [
                                        {
                                          label: 'Hapus',
                                          icon: Trash2,
                                          variant: 'danger' as const,
                                          onClick: () => setPinDeleteTarget(pin),
                                        },
                                      ]
                                    : []),
                                ]}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(pinDeleteTarget)}
        onClose={() => setPinDeleteTarget(null)}
        title="Hapus Data?"
        description={
          pinDeleteTarget
            ? `Apakah Anda yakin ingin menghapus "${pinDeleteTarget.namaLokasi}" dari peta dan database?`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isDeletingPin}
          onClick={handleConfirmDeletePin}
        >
          Ya, Hapus
        </Button>
      </Modal>

      <Modal
        open={Boolean(principalDeleteTarget)}
        onClose={() => setPrincipalDeleteTarget(null)}
        title="Hapus Data Mitra?"
        description={
          principalDeleteTarget
            ? `Anda akan menghapus "${principalDeleteTarget.namaPrincipal}" beserta daftar produk, harga, dan riwayat aktivitasnya.`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isDeletingPrincipal}
          onClick={handleConfirmDeletePrincipal}
        >
          Ya, Hapus Permanen
        </Button>
      </Modal>
    </AdminLayout>
  );
}
