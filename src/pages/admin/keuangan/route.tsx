import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams, Link } from 'react-router';
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Route } from './+types/route';
import {
  ActionMenu,
  AdminLayout,
  Badge,
  Button,
  Card,
  DataIoMenu,
  Modal,
  useToast,
  type RichFeedbackPayload,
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
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import { deleteImageKitAsset } from '@/lib/utilitas/imagekit-client';
import { downloadMultiSheetXlsx } from '@/lib/utilitas/spreadsheet-io';
import {
  exportTablesToPdf,
  triggerJsonDownload,
} from '@/lib/utilitas/pdf-table-export';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import { getFinanceSnapshotForAdmin } from '@/services/blueprint-portal-store';
import {
  computeBalanceSheet,
  computeCashFlowSummary,
  computeInvoiceTotals,
  computeProfitAndLoss,
  createEmptyBalanceSheetManualBalances,
  INVOICE_STATUS_LABELS,
  resolveEffectiveInvoiceStatus,
} from '@/services/keuangan-accounting';
import {
  computeFinanceSummary,
  computeRencanaRealisasiMap,
  deleteLocalFinanceEntry,
  extractUniqueFinanceCategories,
  filterFinanceEntries,
  loadOrSeedFinanceEntries,
  loadOrSeedGeoMarketingPins,
  loadSavedFinanceCategories,
  sanitizeSafeImageUrl,
  sortFinanceLatestFirst,
} from '@/services/local-portal-db';
import {
  loadBalanceSheetManualBalances,
  loadInvoiceRecords,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import { getTodayWibDateIso } from '@/services/sales-logic';
import type {
  BalanceSheetManualBalances,
  GeoMarketingPin,
  InvoiceRecord,
  LeanFinanceEntry,
} from '@/types/blueprint';
import { BuktiTransaksiPreviewModal } from './components/pengeluaran-extras';
import { InvoicePanel } from './components/invoice-panel';
import { NeracaPanel } from './components/neraca-panel';
import { LaporanLabaRugiPanel } from './components/laporan-laba-rugi-panel';

export function meta() {
  return adminNoIndexMeta('Keuangan Umum, Invoice & Neraca');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'finance:read');
  const snap = getFinanceSnapshotForAdmin(session);
  return {
    user: session.user,
    canWrite: canPerformAdminAction(session.user, 'finance:write'),
    entries: snap.ok ? snap.entries : [],
  };
}

type KeuanganTab = 'transaksi' | 'invoice' | 'neraca' | 'laba_rugi';

const KEUANGAN_VIEW_META: Record<KeuanganTab, { title: string; subtitle: string }> = {
  transaksi: { title: 'Transaksi', subtitle: 'Buku kas' },
  invoice: { title: 'Invoice', subtitle: 'Tagihan & piutang' },
  neraca: { title: 'Neraca', subtitle: 'Posisi keuangan' },
  laba_rugi: { title: 'Laba Rugi', subtitle: 'Arus kas' },
};

function resolveKeuanganTab(raw: string | null): KeuanganTab {
  if (raw === 'invoice' || raw === 'neraca' || raw === 'laba_rugi') {
    return raw;
  }
  return 'transaksi';
}

export default function AdminKeuanganPage({ loaderData }: Route.ComponentProps) {
  const { user, canWrite, entries: initialSeed } = loaderData;
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { pushFeedback } = useToast();
  const todayIso = useMemo(() => getTodayWibDateIso(), []);

  const activeTab = resolveKeuanganTab(searchParams.get('tab'));
  const activeViewMeta = KEUANGAN_VIEW_META[activeTab];
  const [entries, setEntries] = useState<LeanFinanceEntry[]>(() =>
    sortFinanceLatestFirst(initialSeed),
  );
  const [savedCategories, setSavedCategories] = useState<string[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [pins, setPins] = useState<GeoMarketingPin[]>([]);
  const [manualBalances, setManualBalances] = useState<BalanceSheetManualBalances>(() =>
    createEmptyBalanceSheetManualBalances(),
  );
  const [isSaving, setIsSaving] = useState(false);

  const [filterJenis, setFilterJenis] = useState<string>('semua');
  const [filterKategori, setFilterKategori] = useState<string>('semua');
  const [searchText, setSearchText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<LeanFinanceEntry | null>(null);
  const [buktiPreviewTarget, setBuktiPreviewTarget] =
    useState<LeanFinanceEntry | null>(null);

  useEffect(() => {
    const state = location.state as {
      feedback?: RichFeedbackPayload;
    } | null;
    if (state?.feedback) {
      pushFeedback(state.feedback);
      if (window.history.state) {
        window.history.replaceState(
          { ...window.history.state, usr: null },
          '',
        );
      }
    }
  }, [location.state, pushFeedback]);

  const reloadFinance = () => {
    Promise.all([
      loadOrSeedFinanceEntries(),
      loadSavedFinanceCategories(),
    ]).then(([loaded, categories]) => {
      setEntries(loaded);
      setSavedCategories(categories);
    }).catch(() => {});
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOrSeedFinanceEntries(),
      loadSavedFinanceCategories(),
      loadOrSeedGeoMarketingPins(),
    ]).then(([loaded, categories, loadedPins]) => {
      if (active) {
        setEntries(loaded);
        setSavedCategories(categories);
        setPins(loadedPins);
      }
    }).catch(() => {});
    const syncExt = () => {
      setInvoices(loadInvoiceRecords());
      setManualBalances(loadBalanceSheetManualBalances());
    };
    syncExt();
    const unsub = subscribePortalExtensions(['invoices', 'balanceSheet'], syncExt);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useSqlRealtimeSubscription(['keuangan'], () => {
    const snap = d1RealtimeCache.getCachedSnapshot('keuangan');
    if (snap) {
      const sorted = sortFinanceLatestFirst(snap);
      setEntries(sorted);
      setSavedCategories(extractUniqueFinanceCategories(sorted));
    }
  });

  const categoryOptions = useMemo(
    () => extractUniqueFinanceCategories(entries, savedCategories),
    [entries, savedCategories],
  );

  const summary = useMemo(() => computeFinanceSummary(entries), [entries]);
  const rencanaMap = useMemo(
    () => computeRencanaRealisasiMap(entries),
    [entries],
  );
  const pnl = useMemo(
    () => computeProfitAndLoss(entries, invoices),
    [entries, invoices],
  );
  const cashFlow = useMemo(() => computeCashFlowSummary(entries), [entries]);
  const balanceSheet = useMemo(
    () => computeBalanceSheet(entries, invoices, manualBalances, todayIso),
    [entries, invoices, manualBalances, todayIso],
  );

  const filteredEntries = useMemo(
    () =>
      filterFinanceEntries(entries, {
        jenis: filterJenis,
        kategori: filterKategori,
        search: searchText,
      }),
    [entries, filterJenis, filterKategori, searchText],
  );

  async function handleConfirmDelete() {
    if (!canWrite || !deleteTarget || isSaving) return;
    setIsSaving(true);
    let remoteWarning = '';
    if (deleteTarget.buktiFileId || deleteTarget.buktiUrl) {
      const delRes = await deleteImageKitAsset('/api/admin/keuangan-bukti', {
        fileId: deleteTarget.buktiFileId,
        url: deleteTarget.buktiUrl,
      });
      if (!delRes.ok) {
        remoteWarning = ` (${delRes.message || 'Bukti transaksi di ImageKit.io gagal dihapus.'})`;
      }
    }
    try {
      await deleteLocalFinanceEntry(deleteTarget.id);
      const removedTitle = deleteTarget.deskripsi;
      setEntries((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      pushFeedback({
        ok: !remoteWarning,
        mediaKind: 'delete',
        message: `Transaksi "${removedTitle}" dihapus dari SQL D1.${remoteWarning}`,
      });
    } catch (err) {
      setDeleteTarget(null);
      pushFeedback({
        ok: false,
        mediaKind: 'delete',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menghapus transaksi dari SQL D1.',
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleExportExcel() {
    try {
      await downloadMultiSheetXlsx(`laporan-keuangan-gmg-${todayIso}.xlsx`, [
        {
          name: 'Transaksi Kas',
          columns: [
            { header: 'Tanggal', key: 'tanggal', width: 14 },
            { header: 'Jenis', key: 'jenis', width: 16 },
            { header: 'Kategori', key: 'kategori', width: 24 },
            { header: 'Keterangan', key: 'deskripsi', width: 38 },
            { header: 'Referensi', key: 'ref', width: 22 },
            { header: 'Nominal (Rp)', key: 'nominal', width: 18 },
            { header: 'Pencatat', key: 'pencatat', width: 20 },
          ],
          rows: entries.map((e) => ({
            tanggal: e.tanggal,
            jenis: e.jenis,
            kategori: e.kategoriPos,
            deskripsi: e.deskripsi,
            ref: e.referensiDokumen || '-',
            nominal: e.nominalRp,
            pencatat: e.recordedByNama,
          })),
        },
        {
          name: 'Invoice & Piutang',
          columns: [
            { header: 'Nomor Invoice', key: 'nomor', width: 22 },
            { header: 'Klien', key: 'klien', width: 28 },
            { header: 'Tgl Terbit', key: 'terbit', width: 14 },
            { header: 'Jatuh Tempo', key: 'tempo', width: 14 },
            { header: 'Status', key: 'status', width: 18 },
            { header: 'DPP (Rp)', key: 'dpp', width: 18 },
            { header: 'PPN (Rp)', key: 'ppn', width: 16 },
            { header: 'Total (Rp)', key: 'total', width: 18 },
          ],
          rows: invoices.map((inv) => {
            const tot = computeInvoiceTotals(
              inv.items,
              inv.diskonPersen,
              inv.ppnPersen,
            );
            return {
              nomor: inv.nomorInvoice,
              klien: inv.klienNama,
              terbit: inv.tanggalTerbit,
              tempo: inv.jatuhTempo,
              status: INVOICE_STATUS_LABELS[resolveEffectiveInvoiceStatus(inv, todayIso)],
              dpp: tot.dppRp,
              ppn: tot.ppnRp,
              total: tot.totalRp,
            };
          }),
        },
        {
          name: 'Neraca',
          columns: [
            { header: 'Kelompok', key: 'kelompok', width: 24 },
            { header: 'Akun', key: 'akun', width: 34 },
            { header: 'Saldo (Rp)', key: 'saldo', width: 20 },
          ],
          rows: [
            { kelompok: 'Aset Lancar', akun: 'Kas & Bank', saldo: balanceSheet.asetLancar.kasDanBankRp },
            { kelompok: 'Aset Lancar', akun: 'Piutang Usaha', saldo: balanceSheet.asetLancar.piutangUsahaRp },
            { kelompok: 'Aset Lancar', akun: 'Persediaan', saldo: balanceSheet.asetLancar.persediaanRp },
            { kelompok: 'Aset Lancar', akun: 'Piutang Lain', saldo: balanceSheet.asetLancar.piutangLainRp },
            { kelompok: 'Aset Tidak Lancar', akun: 'Aset Tetap Bersih', saldo: balanceSheet.asetTidakLancar.nilaiBukuBersihRp },
            { kelompok: 'Total', akun: 'TOTAL ASET', saldo: balanceSheet.totalAsetRp },
            { kelompok: 'Liabilitas', akun: 'Hutang Usaha', saldo: balanceSheet.liabilitas.hutangUsahaRp },
            { kelompok: 'Liabilitas', akun: 'Liabilitas Jangka Panjang', saldo: balanceSheet.liabilitas.liabilitasJangkaPanjangRp },
            { kelompok: 'Ekuitas', akun: 'Modal Disetor', saldo: balanceSheet.ekuitas.modalDisetorRp },
            { kelompok: 'Ekuitas', akun: 'Laba Ditahan', saldo: balanceSheet.ekuitas.labaDitahanRp },
            { kelompok: 'Ekuitas', akun: 'Laba Berjalan', saldo: balanceSheet.ekuitas.labaBerjalanRp },
            { kelompok: 'Total', akun: 'TOTAL LIABILITAS & EKUITAS', saldo: balanceSheet.totalLiabilitasDanEkuitasRp },
          ],
        },
        {
          name: 'Arus Kas Bulanan',
          columns: [
            { header: 'Periode', key: 'bulan', width: 16 },
            { header: 'Arus Masuk (Rp)', key: 'masuk', width: 20 },
            { header: 'Arus Keluar (Rp)', key: 'keluar', width: 20 },
            { header: 'Arus Kas Bersih (Rp)', key: 'bersih', width: 20 },
          ],
          rows: cashFlow.perBulan.map((r) => ({
            bulan: r.bulan,
            masuk: r.masukRp,
            keluar: r.keluarRp,
            bersih: r.bersihRp,
          })),
        },
      ]);
      pushFeedback({
        ok: true,
        message: 'Laporan Keuangan lengkap (4 sheet) berhasil diekspor ke Excel.',
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal mengekspor laporan keuangan ke Excel.',
      });
    }
  }

  function handleExportJson() {
    triggerJsonDownload(
      {
        exportedAt: new Date().toISOString(),
        transaksi: entries,
        invoices,
        neraca: balanceSheet,
        labaRugi: pnl,
        arusKas: cashFlow,
      },
      `laporan-keuangan-gmg-${todayIso}.json`,
    );
    pushFeedback({
      ok: true,
      mediaKind: 'download',
      title: 'JSON Diekspor',
      message: 'Laporan Keuangan berhasil diekspor ke JSON.',
    });
  }

  async function handleExportPdf() {
    try {
      await exportTablesToPdf({
        title: `Keuangan — ${activeViewMeta.title}`,
        subtitle: `Saldo kas bersih Rp ${cashFlow.arusKasBersihRp.toLocaleString('id-ID')}`,
        fileName: `laporan-keuangan-gmg-${todayIso}.pdf`,
        sections: [
          {
            title: 'Transaksi Kas',
            headers: ['Tanggal', 'Jenis', 'Kategori', 'Deskripsi', 'Nominal (Rp)'],
            rows: entries.map((e) => [
              e.tanggal,
              e.jenis,
              e.kategoriPos,
              e.deskripsi,
              e.nominalRp.toLocaleString('id-ID'),
            ]),
          },
          {
            title: 'Invoice & Piutang',
            headers: ['Nomor', 'Klien', 'Jatuh Tempo', 'Total (Rp)', 'Status'],
            rows: invoices.map((inv) => {
              const totals = computeInvoiceTotals(
                inv.items,
                inv.diskonPersen,
                inv.ppnPersen,
              );
              const eff = resolveEffectiveInvoiceStatus(inv, todayIso);
              return [
                inv.nomorInvoice,
                inv.klienNama,
                inv.jatuhTempo,
                totals.totalRp.toLocaleString('id-ID'),
                INVOICE_STATUS_LABELS[eff],
              ];
            }),
          },
        ],
      });
      pushFeedback({
        ok: true,
        mediaKind: 'download',
        title: 'PDF Diekspor',
        message: 'Laporan Keuangan berhasil diekspor ke PDF.',
      });
    } catch {
      pushFeedback({
        ok: false,
        message: 'Gagal mengekspor laporan keuangan ke PDF.',
      });
    }
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Manajemen', href: '/admin' },
        { label: 'Keuangan' },
        { label: activeViewMeta.title },
      ]}
      title={activeViewMeta.title}
      subtitle={activeViewMeta.subtitle}
      headerSearch={
        activeTab === 'transaksi'
          ? {
              value: searchText,
              onChange: setSearchText,
              placeholder: 'Cari keterangan, kategori, tanggal, atau pencatat...',
              filters: [
                {
                  id: 'keuangan-jenis',
                  label: 'Filter Jenis',
                  value: filterJenis,
                  defaultValue: 'semua',
                  onChange: setFilterJenis,
                  options: [
                    { value: 'semua', label: 'Semua Jenis' },
                    { value: 'rencana', label: 'Rencana (Belum Realisasi)' },
                    { value: 'pengeluaran', label: 'Pengeluaran' },
                    { value: 'pemasukan', label: 'Pemasukan' },
                  ],
                },
                {
                  id: 'keuangan-kategori',
                  label: 'Filter Kategori',
                  value: filterKategori,
                  defaultValue: 'semua',
                  onChange: setFilterKategori,
                  options: [
                    { value: 'semua', label: 'Semua Kategori' },
                    ...categoryOptions.map((kategori) => ({
                      value: kategori,
                      label: kategori,
                    })),
                  ],
                },
              ],
              onReset: () => {
                setSearchText('');
                setFilterJenis('semua');
                setFilterKategori('semua');
              },
            }
          : undefined
      }
      actions={
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <DataIoMenu
            mode="export"
            tone="onRed"
            label="Ekspor"
            testId="keuangan-export-menu"
            onSelectExcel={() => void handleExportExcel()}
            onSelectJson={handleExportJson}
            onSelectPdf={() => void handleExportPdf()}
          />
          {canWrite && (
            <Link
              to="/admin/keuangan/tambah"
              data-testid="btn-tambah-transaksi"
              aria-label="Tambah transaksi"
              title="Tambah transaksi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] whitespace-nowrap transition-colors duration-150 hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] sm:h-9 sm:w-auto sm:gap-2 sm:px-3"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Tambah</span>
            </Link>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {activeTab === 'transaksi' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4 tabular-nums">
              <Card className="p-3.5 sm:p-4">
                <p className="text-xs text-[var(--warna-teks-muted)]">Saldo Kas Bersih</p>
                <p className="mt-1 text-sm font-semibold text-[var(--warna-teks-utama)] sm:text-xl">
                  Rp {cashFlow.arusKasBersihRp.toLocaleString('id-ID')}
                </p>
              </Card>
              <Card className="p-3.5 sm:p-4">
                <p className="text-xs text-[var(--warna-teks-muted)]">Pemasukan</p>
                <p className="mt-1 text-sm font-semibold text-[var(--warna-sukses)] sm:text-xl">
                  Rp {summary.totalPemasukanRp.toLocaleString('id-ID')}
                </p>
              </Card>
              <Card className="p-3.5 sm:p-4">
                <p className="text-xs text-[var(--warna-teks-muted)]">Pengeluaran</p>
                <p className="mt-1 text-sm font-semibold text-[var(--warna-error)] sm:text-xl">
                  Rp {summary.totalPengeluaranRp.toLocaleString('id-ID')}
                </p>
              </Card>
              <Card className="p-3.5 sm:p-4">
                <p className="text-xs text-[var(--warna-teks-muted)]">Rencana</p>
                <p className="mt-1 text-sm font-semibold text-[var(--warna-aksen-emas)] sm:text-xl">
                  Rp {summary.totalRencanaRp.toLocaleString('id-ID')}
                </p>
              </Card>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
              <table
                className="w-full min-w-[680px] border-collapse text-left text-xs tabular-nums"
                data-testid="keuangan-table"
              >
                <thead>
                  <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                    <th className="px-2.5 py-2 font-semibold whitespace-nowrap sm:px-4 sm:py-3">
                      Tanggal
                    </th>
                    <th className="px-2.5 py-2 font-semibold whitespace-nowrap sm:px-4 sm:py-3">
                      Jenis
                    </th>
                    <th className="px-2.5 py-2 font-semibold whitespace-nowrap sm:px-4 sm:py-3">
                      Kategori
                    </th>
                    <th className="px-2.5 py-2 font-semibold sm:px-4 sm:py-3">Keterangan</th>
                    <th className="px-2.5 py-2 font-semibold text-right whitespace-nowrap sm:px-4 sm:py-3">
                      Nominal
                    </th>
                    <th className="w-12 px-2 py-2 font-semibold text-right whitespace-nowrap sm:w-16 sm:px-4 sm:py-3">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-xs text-[var(--warna-teks-muted)]"
                      >
                        Belum ada catatan keuangan yang cocok. Klik tombol Tambah untuk mencatat rencana, pengeluaran, atau pemasukan baru.
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((item) => {
                      const isPemasukan = item.jenis === 'pemasukan';
                      const isRencana = item.jenis === 'rencana';
                      const hasBukti =
                        (item.jenis === 'pengeluaran' ||
                          item.jenis === 'pemasukan') &&
                        Boolean(sanitizeSafeImageUrl(item.buktiUrl));
                      const rencanaInfo = isRencana ? rencanaMap[item.id] : undefined;
                      const displayNominal = isRencana
                        ? (rencanaInfo?.sisaRp ?? item.nominalRp)
                        : item.nominalRp;
                      const actionItems = [
                        ...(isRencana
                          ? [
                              {
                                label: 'Lihat Detail',
                                href: `/admin/keuangan/${item.id}`,
                                icon: Eye,
                              },
                            ]
                          : []),
                        ...(canWrite
                          ? [
                              {
                                label: 'Ubah',
                                href: `/admin/keuangan/ubah/${item.id}`,
                                icon: Pencil,
                              },
                              {
                                label: 'Hapus',
                                icon: Trash2,
                                variant: 'danger' as const,
                                onClick: () => setDeleteTarget(item),
                              },
                            ]
                          : []),
                      ];
                      return (
                        <tr
                          key={item.id}
                          className="border-b border-[var(--warna-border)] last:border-b-0 hover:bg-[var(--warna-permukaan-sekunder)]/40 transition-colors"
                        >
                          <td className="px-2.5 py-2 whitespace-nowrap text-[var(--warna-teks-sekunder)] sm:px-4 sm:py-3">
                            {formatTanggalSingkatWib(item.tanggal)}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap sm:px-4 sm:py-3">
                            <Badge
                              variant={
                                isRencana
                                  ? 'accent'
                                  : isPemasukan
                                    ? 'success'
                                    : 'danger'
                              }
                            >
                              {isRencana
                                ? 'Rencana'
                                : isPemasukan
                                  ? 'Pemasukan'
                                  : 'Pengeluaran'}
                            </Badge>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap text-[var(--warna-teks-sekunder)] sm:px-4 sm:py-3">
                            {item.kategoriPos || '-'}
                          </td>
                          <td className="px-2.5 py-2 sm:px-4 sm:py-3">
                            <p className="font-semibold text-[var(--warna-teks-utama)]">
                              {isRencana ? (
                                <Link
                                  to={`/admin/keuangan/${item.id}`}
                                  className="hover:text-[var(--warna-aksen-emas)] transition-colors"
                                >
                                  {item.deskripsi}
                                </Link>
                              ) : (
                                item.deskripsi
                              )}
                            </p>
                            {hasBukti && (
                              <button
                                type="button"
                                onClick={() => setBuktiPreviewTarget(item)}
                                className="mt-0.5 inline-block cursor-pointer text-[11px] font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:text-[var(--warna-teks-utama)] hover:underline"
                              >
                                Lihat Bukti Transaksi
                              </button>
                            )}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-right font-semibold whitespace-nowrap sm:px-4 sm:py-3 ${
                              isRencana
                                ? 'text-[var(--warna-aksen-emas)]'
                                : isPemasukan
                                  ? 'text-[var(--warna-sukses)]'
                                  : 'text-[var(--warna-error)]'
                            }`}
                          >
                            {isRencana ? '' : isPemasukan ? '+ ' : '- '}Rp{' '}
                            {displayNominal.toLocaleString('id-ID')}
                          </td>
                          <td className="px-2 py-2 text-right whitespace-nowrap sm:px-4 sm:py-3">
                            {actionItems.length > 0 && (
                              <ActionMenu
                                ariaLabel={`Aksi untuk ${item.deskripsi}`}
                                items={actionItems}
                              />
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'invoice' && (
          <InvoicePanel
            invoices={invoices}
            pins={pins}
            canWrite={canWrite}
            userNama={user.nama}
            onInvoicesChanged={setInvoices}
            onFinanceEntryAdded={reloadFinance}
          />
        )}

        {activeTab === 'neraca' && (
          <NeracaPanel
            report={balanceSheet}
            manualBalances={manualBalances}
            canWrite={canWrite}
            userNama={user.nama}
            onBalancesSaved={setManualBalances}
          />
        )}

        {activeTab === 'laba_rugi' && (
          <LaporanLabaRugiPanel pnl={pnl} cashFlow={cashFlow} />
        )}
      </div>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Konfirmasi Hapus Transaksi"
        description={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus transaksi "${deleteTarget.deskripsi}"?`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isSaving}
          onClick={handleConfirmDelete}
        >
          Ya, Hapus Transaksi
        </Button>
      </Modal>

      <BuktiTransaksiPreviewModal
        entry={buktiPreviewTarget}
        onClose={() => setBuktiPreviewTarget(null)}
      />
    </AdminLayout>
  );
}
