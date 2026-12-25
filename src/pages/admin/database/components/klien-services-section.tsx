import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  Alert,
  Button,
  Card,
  CurrencyInput,
  DateInput,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components';
import { cn } from '@/lib/utilitas/cn';
import { getTodayIsoDate } from '@/lib/utilitas/date-input';
import { formatMilestoneDate } from '@/services/local-portal-db';
import {
  PELANGGAN_HISTORY_KEGIATAN_OPTIONS,
  PELANGGAN_PROJECT_COLUMNS,
  PELANGGAN_STATUS_OPTIONS,
  formatCompetitorPriceRp,
  getPelangganHistoryKegiatanLabel,
  getPelangganStatusLabel,
  hasPelangganCompetitorInfo,
  resolveOfferDateIso,
} from '@/services/pelanggan-logic';
import type {
  PelangganHistoryKegiatan,
  PelangganProjectKey,
  PelangganProjectProgressLog,
  PelangganProjectStatus,
  PelangganRecord,
} from '@/types/blueprint';

interface HistoryActionMenuProps {
  onEdit: () => void;
  onDelete: () => void;
  rowLabel: string;
  testId?: string;
}

function HistoryActionMenu({
  onEdit,
  onDelete,
  rowLabel,
  testId,
}: HistoryActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number }>({
    top: 0,
    right: 0,
  });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function updatePosition() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estimatedMenuHeight = 88;
    const fitsBelow = window.innerHeight - rect.bottom >= estimatedMenuHeight + 12;
    setCoords({
      top: fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - estimatedMenuHeight - 4),
      right: Math.max(8, window.innerWidth - rect.right),
    });
  }

  useEffect(() => {
    if (!open) return;
    updatePosition();

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (
        target &&
        !buttonRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    function handleScrollOrResize() {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect || rect.bottom < 0 || rect.top > window.innerHeight) {
        setOpen(false);
        return;
      }
      updatePosition();
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!open) updatePosition();
          setOpen((prev) => !prev);
        }}
        aria-label={`Aksi untuk ${rowLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--warna-teks-muted)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Opsi untuk ${rowLabel}`}
            data-floating-popup="true"
            style={{ top: coords.top, right: coords.right }}
            className="fixed z-[1100] w-max max-w-[calc(100vw-16px)] overflow-hidden rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] p-1 shadow-[var(--bayangan-elevated)]"
          >
            <button
              type="button"
              role="menuitem"
              data-testid="menu-item-edit-history"
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
              className="flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-xs font-medium text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              role="menuitem"
              data-testid="menu-item-delete-history"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
              className="flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-xs font-medium text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Hapus</span>
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

export interface KlienServicesSectionProps {
  customerName: string;
  customer: PelangganRecord | null;
  canWrite: boolean;
  onSaveCompetitor: (payload: {
    projectKey: PelangganProjectKey;
    namaProduk: string;
    provider: string;
    lamaKontrak: string;
    estHargaRp?: number;
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
  onSaveService: (payload: {
    projectKey: PelangganProjectKey;
    kegiatan: PelangganHistoryKegiatan;
    status: PelangganProjectStatus;
    detailProgress: string;
    tanggalPenawaran?: string;
    respon?: string;
    estimasiNilaiRp?: number;
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
  onUpdateHistory: (payload: {
    projectKey: PelangganProjectKey;
    logId: string;
    kegiatan: PelangganHistoryKegiatan;
    status: PelangganProjectStatus;
    detailProgress: string;
    tanggalPenawaran?: string;
    respon?: string;
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
  onDeleteHistory: (payload: {
    projectKey: PelangganProjectKey;
    logId: string;
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
}

const RESPON_STATUS_TONE: Record<PelangganProjectStatus, string> = {
  belum: 'text-[var(--warna-teks-muted)]',
  ditawarkan: 'text-[var(--warna-aksen-emas)]',
  proses: 'text-[var(--warna-peringatan)]',
  disetujui: 'text-[var(--warna-sukses)]',
  ditolak: 'text-[var(--warna-error)]',
};

export function KlienServicesSection({
  customerName,
  customer,
  canWrite,
  onSaveCompetitor,
  onSaveService,
  onUpdateHistory,
  onDeleteHistory,
}: KlienServicesSectionProps) {
  const baseId = useId();
  const [activeKey, setActiveKey] = useState<PelangganProjectKey>(
    PELANGGAN_PROJECT_COLUMNS[0]?.key ?? 'crm',
  );

  // Informasi Pengguna (kompetitor benchmark) edit state
  const [editingInfo, setEditingInfo] = useState(false);
  const [namaProduk, setNamaProduk] = useState('');
  const [provider, setProvider] = useState('');
  const [lamaKontrak, setLamaKontrak] = useState('');
  const [estHargaDigits, setEstHargaDigits] = useState('');
  const [infoError, setInfoError] = useState<string | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);

  // History Penawaran add/edit/delete state
  const [addingOffer, setAddingOffer] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [deletingLog, setDeletingLog] =
    useState<PelangganProjectProgressLog | null>(null);
  const [deletingOffer, setDeletingOffer] = useState(false);
  const [tanggalPenawaran, setTanggalPenawaran] = useState(() =>
    getTodayIsoDate(),
  );
  const [offerKegiatan, setOfferKegiatan] =
    useState<PelangganHistoryKegiatan>('penawaran');
  const [offerStatus, setOfferStatus] =
    useState<PelangganProjectStatus>('ditawarkan');
  const [offerDetail, setOfferDetail] = useState('');
  const [offerRespon, setOfferRespon] = useState('');
  const [offerError, setOfferError] = useState<string | null>(null);
  const [savingOffer, setSavingOffer] = useState(false);

  const activeCol = useMemo(
    () =>
      PELANGGAN_PROJECT_COLUMNS.find((c) => c.key === activeKey) ??
      PELANGGAN_PROJECT_COLUMNS[0]!,
    [activeKey],
  );

  const activeItem = customer?.projects?.[activeKey] ?? null;
  const competitorInfo = activeItem?.informasiPengguna ?? null;
  const hasCompetitor = hasPelangganCompetitorInfo(competitorInfo);
  const historyLogs = activeItem?.riwayat ?? [];

  function resetFormsForTabSwitch() {
    setEditingInfo(false);
    setInfoError(null);
    setAddingOffer(false);
    setEditingLogId(null);
    setDeletingLog(null);
    setOfferError(null);
  }

  function handleSelectTab(key: PelangganProjectKey) {
    if (key === activeKey) return;
    setActiveKey(key);
    resetFormsForTabSwitch();
  }

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const total = PELANGGAN_PROJECT_COLUMNS.length;
    if (total === 0) return;

    let nextIndex = index;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % total;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + total) % total;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = total - 1;
    } else {
      return;
    }

    event.preventDefault();
    const target = PELANGGAN_PROJECT_COLUMNS[nextIndex];
    if (target) {
      setActiveKey(target.key);
      resetFormsForTabSwitch();
      const nextBtn = document.getElementById(`${baseId}-tab-${target.key}`);
      nextBtn?.focus();
    }
  }

  function openEditCompetitor() {
    setNamaProduk(competitorInfo?.namaProduk ?? '');
    setProvider(competitorInfo?.provider ?? '');
    setLamaKontrak(competitorInfo?.lamaKontrak ?? '');
    setEstHargaDigits(
      competitorInfo?.estHargaRp && competitorInfo.estHargaRp > 0
        ? String(competitorInfo.estHargaRp)
        : '',
    );
    setInfoError(null);
    setEditingInfo(true);
  }

  function openAddOffer() {
    setEditingLogId(null);
    setTanggalPenawaran(getTodayIsoDate());
    setOfferKegiatan('penawaran');
    setOfferStatus(
      activeItem?.status && activeItem.status !== 'belum'
        ? activeItem.status
        : 'ditawarkan',
    );
    setOfferDetail('');
    setOfferRespon('');
    setOfferError(null);
    setAddingOffer(true);
  }

  function openEditOffer(log: PelangganProjectProgressLog) {
    setEditingLogId(log.id);
    setTanggalPenawaran(resolveOfferDateIso(log) || getTodayIsoDate());
    setOfferKegiatan(log.kegiatan ?? 'penawaran');
    setOfferStatus(log.status);
    setOfferDetail(log.detail);
    setOfferRespon(log.respon ?? '');
    setOfferError(null);
    setAddingOffer(true);
  }

  async function handleSaveCompetitorSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canWrite || savingInfo) return;

    const cleanDigits = estHargaDigits.replace(/[^\d]/g, '');
    const parsedHarga = cleanDigits ? Number(cleanDigits) : undefined;

    setSavingInfo(true);
    setInfoError(null);
    const res = await onSaveCompetitor({
      projectKey: activeKey,
      namaProduk,
      provider,
      lamaKontrak,
      estHargaRp:
        typeof parsedHarga === 'number' && parsedHarga > 0
          ? parsedHarga
          : undefined,
    });
    setSavingInfo(false);

    if (!res.ok) {
      setInfoError(res.message);
      return;
    }

    setEditingInfo(false);
  }

  async function handleSaveOfferSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canWrite || savingOffer) return;

    if (offerDetail.trim().length < 5) {
      setOfferError('Keterangan wajib diisi minimal 5 karakter.');
      return;
    }

    setSavingOffer(true);
    setOfferError(null);
    const res = editingLogId
      ? await onUpdateHistory({
          projectKey: activeKey,
          logId: editingLogId,
          kegiatan: offerKegiatan,
          status: offerStatus,
          detailProgress: offerDetail,
          tanggalPenawaran: tanggalPenawaran || getTodayIsoDate(),
          respon: offerRespon,
        })
      : await onSaveService({
          projectKey: activeKey,
          kegiatan: offerKegiatan,
          status: offerStatus,
          detailProgress: offerDetail,
          tanggalPenawaran: tanggalPenawaran || getTodayIsoDate(),
          respon: offerRespon,
        });
    setSavingOffer(false);

    if (!res.ok) {
      setOfferError(res.message);
      return;
    }

    setOfferDetail('');
    setOfferRespon('');
    setEditingLogId(null);
    setAddingOffer(false);
  }

  async function handleConfirmDeleteHistory() {
    if (!deletingLog || !canWrite || deletingOffer) return;
    setDeletingOffer(true);
    const res = await onDeleteHistory({
      projectKey: activeKey,
      logId: deletingLog.id,
    });
    setDeletingOffer(false);
    if (res.ok) {
      if (editingLogId === deletingLog.id) {
        setEditingLogId(null);
        setAddingOffer(false);
      }
      setDeletingLog(null);
    }
  }

  return (
    <div
      className="w-full space-y-4"
      data-testid="klien-services-section"
    >
      {/* Header Produk Ditawarkan (kiri) + Tab Layanan rata kanan tanpa garis pemisah penuh */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="shrink-0 text-base font-semibold text-[var(--warna-teks-utama)]">
          Produk Ditawarkan
        </h2>
        <div
          role="tablist"
          aria-label={`Produk Ditawarkan ${customerName}`}
          className="flex max-w-full items-center gap-6 overflow-x-auto sm:justify-end [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {PELANGGAN_PROJECT_COLUMNS.map((col, idx) => {
            const isActive = col.key === activeKey;
            return (
              <button
                key={col.key}
                id={`${baseId}-tab-${col.key}`}
                role="tab"
                type="button"
                aria-selected={isActive}
                aria-controls={`${baseId}-panel`}
                tabIndex={isActive ? 0 : -1}
                data-testid={`klien-service-tab-${col.key}`}
                onClick={() => handleSelectTab(col.key)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  'relative shrink-0 cursor-pointer whitespace-nowrap px-0.5 py-1.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warna-aksen-emas)] focus-visible:ring-inset',
                  isActive
                    ? 'font-semibold text-[var(--warna-aksen-emas)]'
                    : 'font-medium text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                )}
              >
                {col.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 rounded-t-full bg-[var(--warna-aksen-emas)]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Isi Tab Aktif: 2 Section — Informasi Pengguna & History Penawaran */}
      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeKey}`}
        key={activeKey}
        data-testid={`klien-service-panel-${activeKey}`}
        className="gmg-panel-reveal space-y-5"
      >
        {/* Section 1: Informasi Pengguna (judul & tombol di luar card, card khusus data / form / info kosong) */}
        <section
          aria-labelledby={`${baseId}-info-heading`}
          data-testid="klien-informasi-pengguna"
          className="space-y-3"
        >
          {editingInfo && canWrite ? (
            <form
              onSubmit={handleSaveCompetitorSubmit}
              className="space-y-3"
              data-testid="form-informasi-pengguna"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2
                  id={`${baseId}-info-heading`}
                  className="text-base font-semibold text-[var(--warna-teks-utama)]"
                >
                  Informasi Pengguna
                </h2>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingInfo(false);
                      setInfoError(null);
                    }}
                    data-testid="btn-batal-informasi-pengguna"
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={savingInfo}
                    data-testid="btn-simpan-informasi-pengguna"
                  >
                    Simpan
                  </Button>
                </div>
              </div>
              <Card className="p-5 sm:p-6 space-y-4">
                {infoError && <Alert variant="error">{infoError}</Alert>}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <Input
                    label="Nama Produk"
                    name="competitorNamaProduk"
                    value={namaProduk}
                    onChange={(e) => setNamaProduk(e.target.value)}
                    placeholder="Contoh: Talenta Enterprise"
                  />
                  <Input
                    label="Provider"
                    name="competitorProvider"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    placeholder="Contoh: Mekari"
                  />
                  <Input
                    label="Lama Kontrak"
                    name="competitorLamaKontrak"
                    value={lamaKontrak}
                    onChange={(e) => setLamaKontrak(e.target.value)}
                    placeholder="Contoh: 12 bulan"
                  />
                  <CurrencyInput
                    label="Est. Harga"
                    name="competitorEstHarga"
                    value={estHargaDigits}
                    onValueChange={(raw) => setEstHargaDigits(raw)}
                    placeholder="50.000.000"
                  />
                </div>
              </Card>
            </form>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2
                  id={`${baseId}-info-heading`}
                  className="text-base font-semibold text-[var(--warna-teks-utama)]"
                >
                  Informasi Pengguna
                </h2>
                {canWrite && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={openEditCompetitor}
                    data-testid="btn-edit-informasi-pengguna"
                  >
                    {hasCompetitor ? (
                      <>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ubah</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Informasi</span>
                      </>
                    )}
                  </Button>
                )}
              </div>

              {hasCompetitor && competitorInfo ? (
                <div
                  className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
                  data-testid="klien-informasi-card"
                >
                  <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Nama Produk
                        </th>
                        <th scope="col" className="px-4 py-3 font-semibold">
                          Provider
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 font-semibold whitespace-nowrap"
                        >
                          Lama Kontrak
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-right font-semibold whitespace-nowrap"
                        >
                          Est. Harga
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-[var(--warna-border)] last:border-b-0 transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40">
                        <td className="px-4 py-3 font-medium text-[var(--warna-teks-utama)] break-words">
                          {competitorInfo.namaProduk || '-'}
                        </td>
                        <td className="px-4 py-3 text-[var(--warna-teks-utama)] break-words">
                          {competitorInfo.provider || '-'}
                        </td>
                        <td className="px-4 py-3 text-[var(--warna-teks-sekunder)] break-words">
                          {competitorInfo.lamaKontrak || '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap text-[var(--warna-teks-utama)]">
                          {formatCompetitorPriceRp(competitorInfo.estHargaRp)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <Card
                  className="p-5 sm:p-6"
                  data-testid="klien-informasi-empty-card"
                >
                  <p className="text-xs text-[var(--warna-teks-muted)]">
                    Belum ada informasi pengguna untuk layanan {activeCol.label}.
                  </p>
                </Card>
              )}
            </>
          )}
        </section>

        {/* Section 2: History Aktivitas (judul & tombol di luar card, card khusus tabel / info kosong) */}
        <section
          aria-labelledby={`${baseId}-history-heading`}
          data-testid="klien-history-penawaran"
          className="space-y-3"
        >
          {addingOffer && canWrite ? (
            <form
              onSubmit={handleSaveOfferSubmit}
              className="space-y-3"
              data-testid="form-history-penawaran"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2
                  id={`${baseId}-history-heading`}
                  className="text-base font-semibold text-[var(--warna-teks-utama)]"
                >
                  {editingLogId ? 'Edit History' : 'Tambah History'}
                </h2>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setAddingOffer(false);
                      setEditingLogId(null);
                      setOfferError(null);
                    }}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={savingOffer}
                    data-testid="btn-simpan-history-penawaran"
                  >
                    Simpan
                  </Button>
                </div>
              </div>
              <Card className="p-5 sm:p-6 space-y-4">
                {offerError && <Alert variant="error">{offerError}</Alert>}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <DateInput
                    label="Tanggal"
                    name="tanggalPenawaran"
                    value={tanggalPenawaran}
                    onValueChange={(iso) => setTanggalPenawaran(iso)}
                  />
                  <Select
                    label="Kegiatan"
                    name="kegiatanHistory"
                    value={offerKegiatan}
                    onChange={(e) =>
                      setOfferKegiatan(e.target.value as PelangganHistoryKegiatan)
                    }
                    options={PELANGGAN_HISTORY_KEGIATAN_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                    }))}
                  />
                  <Select
                    label="Status Respon"
                    name="statusRespon"
                    value={offerStatus}
                    onChange={(e) =>
                      setOfferStatus(e.target.value as PelangganProjectStatus)
                    }
                    options={PELANGGAN_STATUS_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                    }))}
                  />
                </div>
                <Textarea
                  label="Keterangan"
                  name="detailPenawaran"
                  required
                  rows={2}
                  value={offerDetail}
                  onChange={(e) => {
                    setOfferDetail(e.target.value);
                    if (offerError) setOfferError(null);
                  }}
                  placeholder={`Contoh: Meeting pembahasan kebutuhan ${activeCol.label} / mengirim proposal beserta rincian harga...`}
                />
                <Textarea
                  label="Respon Klien"
                  name="responPenawaran"
                  rows={2}
                  value={offerRespon}
                  onChange={(e) => setOfferRespon(e.target.value)}
                  placeholder="Contoh: Tertarik lanjut demo minggu depan..."
                />
              </Card>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                id={`${baseId}-history-heading`}
                className="text-base font-semibold text-[var(--warna-teks-utama)]"
              >
                History
              </h2>
              {canWrite && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={openAddOffer}
                  data-testid="btn-tambah-history-penawaran"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>History</span>
                </Button>
              )}
            </div>
          )}

          {historyLogs.length === 0 ? (
            !addingOffer && (
              <Card
                className="p-5 sm:p-6"
                data-testid="klien-history-empty-card"
              >
                <p className="text-xs text-[var(--warna-teks-muted)]">
                  Belum ada riwayat aktivitas untuk layanan {activeCol.label}.
                </p>
              </Card>
            )
          ) : (
            <div
              className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
              data-testid="klien-history-table-card"
            >
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                    <th
                      scope="col"
                      className="w-32 px-4 py-3 font-semibold whitespace-nowrap"
                    >
                      Tanggal
                    </th>
                    <th
                      scope="col"
                      className="w-36 px-4 py-3 font-semibold whitespace-nowrap"
                    >
                      Kegiatan
                    </th>
                    <th
                      scope="col"
                      className="min-w-[280px] px-4 py-3 font-semibold"
                    >
                      Keterangan
                    </th>
                    <th
                      scope="col"
                      className="w-52 px-4 py-3 font-semibold"
                    >
                      Respon
                    </th>
                    {canWrite && (
                      <th
                        scope="col"
                        className="w-14 px-3 py-3 text-center font-semibold whitespace-nowrap"
                      >
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {historyLogs.map((log, rowIndex) => {
                    const offerDateIso = resolveOfferDateIso(log);
                    const formattedDate = offerDateIso
                      ? formatMilestoneDate(offerDateIso)
                      : '-';
                    const kegiatanLabel = getPelangganHistoryKegiatanLabel(
                      log.kegiatan,
                    );
                    return (
                      <tr
                        key={log.id}
                        data-testid={`history-row-${activeKey}`}
                        className="border-b border-[var(--warna-border)] last:border-b-0 transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
                      >
                        <td className="px-4 py-3 align-top tabular-nums whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                          {formattedDate}
                        </td>
                        <td className="px-4 py-3 align-top font-medium whitespace-nowrap text-[var(--warna-teks-utama)]">
                          {kegiatanLabel}
                        </td>
                        <td className="px-4 py-3 align-top text-[var(--warna-teks-utama)] leading-relaxed break-words">
                          {log.detail}
                        </td>
                        <td className="px-4 py-3 align-top leading-relaxed break-words">
                          <span
                            className={cn(
                              'block font-semibold',
                              RESPON_STATUS_TONE[log.status],
                            )}
                          >
                            {getPelangganStatusLabel(log.status)}
                          </span>
                          {log.respon && (
                            <p className="mt-0.5 text-[var(--warna-teks-sekunder)]">
                              {log.respon}
                            </p>
                          )}
                        </td>
                        {canWrite && (
                          <td className="px-3 py-2 align-top text-center">
                            <HistoryActionMenu
                              rowLabel={`riwayat ${formattedDate}`}
                              testId={`history-action-btn-${activeKey}-${rowIndex}`}
                              onEdit={() => openEditOffer(log)}
                              onDelete={() => setDeletingLog(log)}
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <Modal
        open={Boolean(deletingLog)}
        onClose={() => {
          if (!deletingOffer) setDeletingLog(null);
        }}
        title="Hapus History?"
        description="Riwayat aktivitas yang dihapus tidak dapat dikembalikan."
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={deletingOffer}
          data-testid="btn-confirm-delete-history"
          onClick={handleConfirmDeleteHistory}
        >
          Ya, Hapus
        </Button>
      </Modal>
    </div>
  );
}
