import {
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react';
import {
  saveLocalDatabaseExtras,
  saveLocalGeoMarketingPin,
  type LocalEntityExtras,
} from '@/services/local-portal-db';
import {
  appendPrincipalHistory,
  computeHargaJualFromMarginPersen,
  computeProductMarginPersen,
  deletePrincipalHistoryEntry,
  evaluateProductProfitability,
  removePrincipalProduct,
  resolvePrincipalSpesialisasi,
  resolveProductSpesialisasi,
  updatePrincipalHistoryEntry,
  upsertPrincipalProduct,
} from '@/services/principal-logic';
import type { AdminUserPublic } from '@/lib/keamanan/admin-permissions';
import type {
  EntityHistoryNote,
  GeoMarketingPin,
  MitraSpesialisasi,
  PrincipalHistoryEntry,
  PrincipalHistoryKategori,
  PrincipalProductItem,
  PrincipalRecord,
} from '@/types/blueprint';
import { createEntityHistoryNote } from '../../lib/database-detail-helpers';
import { getTodayIsoDate } from './mitra-detail-utils';

import type { RichFeedbackPayload } from '@/components';

interface UseMitraProductHistoryArgs {
  user: AdminUserPublic;
  principal: PrincipalRecord | null;
  geoMitraPin: GeoMarketingPin | null;
  rawLocalGeoPin: GeoMarketingPin | null;
  extras: {
    riwayat: EntityHistoryNote[];
    berkasTerkirim: LocalEntityExtras['berkasTerkirim'];
  };
  setExtras: Dispatch<
    SetStateAction<{
      riwayat: EntityHistoryNote[];
      berkasTerkirim: LocalEntityExtras['berkasTerkirim'];
    }>
  >;
  setSavedGeoPins: Dispatch<SetStateAction<GeoMarketingPin[]>>;
  canWritePrincipal: boolean;
  canWriteCrm: boolean;
  saveUpdatedPrincipal: (
    updated: PrincipalRecord,
    message: string,
  ) => Promise<void>;
  pushFeedback: (feedback: RichFeedbackPayload) => void;
}

export function useMitraProductHistory({
  user,
  principal,
  geoMitraPin,
  rawLocalGeoPin,
  extras,
  setExtras,
  setSavedGeoPins,
  canWritePrincipal,
  canWriteCrm,
  saveUpdatedPrincipal,
  pushFeedback,
}: UseMitraProductHistoryArgs) {
  // Product form state
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prdNama, setPrdNama] = useState('');
  const [prdSku, setPrdSku] = useState('');
  const [prdSpesialisasi, setPrdSpesialisasi] =
    useState<MitraSpesialisasi>('it_produk');
  const [prdKategori, setPrdKategori] = useState('');
  const [prdSatuan, setPrdSatuan] = useState('Unit');
  const [prdMinOrder, setPrdMinOrder] = useState('');
  const [prdHargaPrincipal, setPrdHargaPrincipal] = useState('');
  const [prdHargaJual, setPrdHargaJual] = useState('');
  const [prdMarginPersen, setPrdMarginPersen] = useState('');
  const lastPriceDriverRef = useRef<'jual' | 'margin'>('jual');
  const [prdGaransi, setPrdGaransi] = useState('');
  const [prdSpekItems, setPrdSpekItems] = useState<string[]>(['']);
  const [prdCatatanHarga, setPrdCatatanHarga] = useState('');
  const [prdError, setPrdError] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(
    null,
  );
  const [deletingProduct, setDeletingProduct] =
    useState<PrincipalProductItem | null>(null);

  // History form state (shared for Add & Edit)
  const [historyFormOpen, setHistoryFormOpen] = useState(false);
  const [editingHistoryId, setEditingHistoryId] = useState<string | null>(null);
  const [hisTanggal, setHisTanggal] = useState(getTodayIsoDate);
  const [hisKategori, setHisKategori] =
    useState<PrincipalHistoryKategori>('negosiasi');
  const [hisKategoriText, setHisKategoriText] = useState('Meeting');
  const [hisProdukId, setHisProdukId] = useState('');
  const [hisDetail, setHisDetail] = useState('');
  const [hisRespon, setHisRespon] = useState('');
  const [hisError, setHisError] = useState<string | null>(null);
  const [savingHistory, setSavingHistory] = useState(false);
  const [deletingPrincipalHistory, setDeletingPrincipalHistory] =
    useState<PrincipalHistoryEntry | null>(null);
  const [deletingGeoHistory, setDeletingGeoHistory] =
    useState<EntityHistoryNote | null>(null);

  const previewProfitability = useMemo(() => {
    const p = Number(prdHargaPrincipal);
    const j = Number(prdHargaJual);
    if (!Number.isFinite(p) || p <= 0) return null;
    if (!Number.isFinite(j) || j <= 0) {
      return evaluateProductProfitability(p, 0);
    }
    return evaluateProductProfitability(p, j);
  }, [prdHargaPrincipal, prdHargaJual]);

  const produkTerkaitOptions = useMemo(() => {
    const items = (principal?.produk ?? []).map((prod) => ({
      value: prod.id,
      label: prod.sku ? `${prod.namaProduk} (${prod.sku})` : prod.namaProduk,
      keywords: `${prod.namaProduk} ${prod.sku} ${prod.id}`,
    }));
    return [{ value: '', label: 'Tidak ada produk terkait' }, ...items];
  }, [principal?.produk]);

  function openAddProductForm() {
    if (!principal) return;
    const defaultSpec =
      resolvePrincipalSpesialisasi(principal.produk)?.key ?? 'it_produk';
    setEditingProductId(null);
    setPrdNama('');
    setPrdSku('');
    setPrdSpesialisasi(defaultSpec);
    setPrdKategori('');
    setPrdSatuan('Unit');
    setPrdMinOrder('');
    setPrdHargaPrincipal('');
    setPrdHargaJual('');
    setPrdMarginPersen('');
    lastPriceDriverRef.current = 'jual';
    setPrdGaransi('');
    setPrdSpekItems(['']);
    setPrdCatatanHarga('');
    setPrdError(null);
    setProductFormOpen(true);
  }

  function openEditProductForm(item: PrincipalProductItem) {
    const parsedSpek = item.spesifikasi
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const existingMargin = computeProductMarginPersen(
      item.hargaPrincipalRp,
      item.hargaJualRp,
    );
    setEditingProductId(item.id);
    setPrdNama(item.namaProduk);
    setPrdSku(item.sku);
    setPrdSpesialisasi(resolveProductSpesialisasi(item));
    setPrdKategori(item.kategoriProduk);
    setPrdSatuan(item.satuan);
    setPrdMinOrder(
      item.minimumOrder && item.minimumOrder > 0
        ? String(item.minimumOrder)
        : '',
    );
    setPrdHargaPrincipal(String(item.hargaPrincipalRp));
    setPrdHargaJual(String(item.hargaJualRp));
    setPrdMarginPersen(existingMargin !== null ? String(existingMargin) : '');
    lastPriceDriverRef.current = 'jual';
    setPrdGaransi(item.garansiSla);
    setPrdSpekItems(parsedSpek.length > 0 ? parsedSpek : ['']);
    setPrdCatatanHarga('');
    setPrdError(null);
    setProductFormOpen(true);
  }

  function handleChangeHargaPrincipal(raw: string) {
    setPrdHargaPrincipal(raw);
    const modal = Number(raw);
    if (!Number.isFinite(modal) || modal <= 0) return;
    if (
      lastPriceDriverRef.current === 'margin' &&
      prdMarginPersen.trim() !== '' &&
      prdMarginPersen !== '-'
    ) {
      const nextJual = computeHargaJualFromMarginPersen(
        modal,
        Number(prdMarginPersen.replace(',', '.')),
      );
      setPrdHargaJual(nextJual !== null ? String(nextJual) : '');
      return;
    }
    if (prdHargaJual.trim() !== '' && Number(prdHargaJual) > 0) {
      const nextMargin = computeProductMarginPersen(
        modal,
        Number(prdHargaJual),
      );
      setPrdMarginPersen(nextMargin !== null ? String(nextMargin) : '');
    }
  }

  function handleChangeHargaJual(raw: string) {
    lastPriceDriverRef.current = 'jual';
    setPrdHargaJual(raw);
    const jual = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(jual) || jual <= 0) {
      setPrdMarginPersen('');
      return;
    }
    const nextMargin = computeProductMarginPersen(
      Number(prdHargaPrincipal),
      jual,
    );
    setPrdMarginPersen(nextMargin !== null ? String(nextMargin) : '');
  }

  function handleChangeMarginPersen(raw: string) {
    lastPriceDriverRef.current = 'margin';
    setPrdMarginPersen(raw);
    const cleaned = raw.trim().replace(',', '.');
    if (cleaned === '' || cleaned === '-') {
      setPrdHargaJual('');
      return;
    }
    const margin = Number(cleaned);
    const nextJual = computeHargaJualFromMarginPersen(
      Number(prdHargaPrincipal),
      margin,
    );
    setPrdHargaJual(nextJual !== null ? String(nextJual) : '');
  }

  async function handleSaveProduct(event: FormEvent) {
    event.preventDefault();
    if (!principal || !canWritePrincipal || savingProduct) return;
    const joinedSpek = prdSpekItems
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n');
    const result = upsertPrincipalProduct(principal, {
      id: editingProductId ?? undefined,
      namaProduk: prdNama,
      sku: prdSku,
      spesialisasi: prdSpesialisasi,
      kategoriProduk: prdKategori,
      satuan: prdSatuan,
      minimumOrder: prdMinOrder.trim() ? Number(prdMinOrder) : undefined,
      hargaPrincipalRp: Number(prdHargaPrincipal),
      hargaJualRp: Number(prdHargaJual || 0),
      garansiSla: prdGaransi,
      spesifikasi: joinedSpek,
      catatanPerubahan: prdCatatanHarga,
      updatedByNama: user.nama,
    });
    if (!result.ok) {
      setPrdError(result.message);
      return;
    }
    setSavingProduct(true);
    setPrdError(null);
    await saveUpdatedPrincipal(
      result.record,
      editingProductId
        ? `Produk "${prdNama.trim()}" berhasil diperbarui.`
        : `Produk "${prdNama.trim()}" ditambahkan ke katalog mitra.`,
    );
    setSavingProduct(false);
    setProductFormOpen(false);
    setEditingProductId(null);
  }

  async function handleConfirmDeleteProduct() {
    if (!principal || !deletingProduct || !canWritePrincipal) return;
    const target = deletingProduct;
    const updated = removePrincipalProduct(principal, target.id, user.nama);
    await saveUpdatedPrincipal(
      updated,
      `Produk "${target.namaProduk}" dihapus dari katalog aktif.`,
    );
    setDeletingProduct(null);
  }

  function openAddPrincipalHistory() {
    setEditingHistoryId(null);
    setHisTanggal(getTodayIsoDate());
    setHisKategori('negosiasi');
    setHisProdukId('');
    setHisDetail('');
    setHisRespon('');
    setHisError(null);
    setHistoryFormOpen(true);
  }

  function openEditPrincipalHistory(entry: PrincipalHistoryEntry) {
    const matchedProduk = entry.produkId
      ? principal?.produk.find((p) => p.id === entry.produkId)
      : entry.produkNama
        ? principal?.produk.find(
            (p) =>
              p.namaProduk === entry.produkNama ||
              `${p.namaProduk} (${p.sku})` === entry.produkNama,
          )
        : undefined;
    setEditingHistoryId(entry.id);
    setHisTanggal(entry.tanggal || entry.createdAtIso.slice(0, 10));
    setHisKategori(entry.kategori);
    setHisProdukId(matchedProduk?.id ?? entry.produkId ?? '');
    setHisDetail(entry.detail);
    setHisRespon(entry.respon ?? '');
    setHisError(null);
    setHistoryFormOpen(true);
  }

  async function handleSavePrincipalHistory(event: FormEvent) {
    event.preventDefault();
    if (!principal || !canWritePrincipal || savingHistory) return;
    const selectedProduk = hisProdukId
      ? principal.produk.find((p) => p.id === hisProdukId)
      : undefined;
    const result = editingHistoryId
      ? updatePrincipalHistoryEntry(principal, editingHistoryId, {
          kategori: hisKategori,
          tanggal: hisTanggal,
          produkId: selectedProduk?.id || hisProdukId || undefined,
          produkNama: selectedProduk?.namaProduk || undefined,
          detail: hisDetail,
          respon: hisRespon || undefined,
        })
      : appendPrincipalHistory(principal, {
          kategori: hisKategori,
          tanggal: hisTanggal,
          produkId: selectedProduk?.id || hisProdukId || undefined,
          produkNama: selectedProduk?.namaProduk || undefined,
          detail: hisDetail,
          respon: hisRespon || undefined,
          olehNama: user.nama,
        });
    if (!result.ok) {
      setHisError(result.message);
      return;
    }
    setSavingHistory(true);
    setHisError(null);
    await saveUpdatedPrincipal(
      result.record,
      editingHistoryId
        ? 'Catatan history berhasil diperbarui.'
        : 'Catatan history baru berhasil ditambahkan.',
    );
    setSavingHistory(false);
    setHistoryFormOpen(false);
    setEditingHistoryId(null);
  }

  async function handleConfirmDeletePrincipalHistory() {
    if (!principal || !deletingPrincipalHistory || !canWritePrincipal) return;
    const updated = deletePrincipalHistoryEntry(
      principal,
      deletingPrincipalHistory.id,
    );
    await saveUpdatedPrincipal(updated, 'Catatan history telah dihapus.');
    setDeletingPrincipalHistory(null);
  }

  function openAddGeoHistory() {
    setEditingHistoryId(null);
    setHisTanggal(getTodayIsoDate());
    setHisKategoriText('Meeting');
    setHisDetail('');
    setHisRespon('');
    setHisError(null);
    setHistoryFormOpen(true);
  }

  function openEditGeoHistory(entry: EntityHistoryNote) {
    setEditingHistoryId(entry.id);
    setHisTanggal(entry.tanggal || entry.createdAtIso.slice(0, 10));
    setHisKategoriText(entry.kategori || 'Meeting');
    setHisDetail(entry.detail);
    setHisRespon(entry.respon ?? '');
    setHisError(null);
    setHistoryFormOpen(true);
  }

  async function persistGeoHistory(nextHistory: EntityHistoryNote[], iso: string) {
    if (!geoMitraPin) return;
    if (rawLocalGeoPin) {
      const updated: GeoMarketingPin = {
        ...rawLocalGeoPin,
        riwayat: nextHistory,
        updatedAtIso: iso,
      };
      await saveLocalGeoMarketingPin(updated);
      setSavedGeoPins((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } else {
      const nextExtras = { ...extras, riwayat: nextHistory };
      await saveLocalDatabaseExtras(geoMitraPin.id, nextExtras);
      setExtras(nextExtras);
    }
  }

  async function handleSaveGeoMitraHistory(event: FormEvent) {
    event.preventDefault();
    if (!geoMitraPin || !canWriteCrm || savingHistory) return;
    const currentHistory = rawLocalGeoPin?.riwayat ?? extras.riwayat;

    if (editingHistoryId) {
      const detail = hisDetail.trim();
      if (detail.length < 5) {
        setHisError('Keterangan aktivitas wajib diisi minimal 5 karakter.');
        return;
      }
      setSavingHistory(true);
      setHisError(null);
      const nextHistory = currentHistory.map((item) => {
        if (item.id !== editingHistoryId) return item;
        const next: EntityHistoryNote = {
          ...item,
          kategori: hisKategoriText.trim() || item.kategori,
          judul: hisKategoriText.trim() || item.judul,
          tanggal: hisTanggal || item.tanggal || item.createdAtIso.slice(0, 10),
          detail,
          ...(hisRespon.trim() ? { respon: hisRespon.trim() } : {}),
        };
        if (!hisRespon.trim()) delete next.respon;
        return next;
      });
      await persistGeoHistory(nextHistory, new Date().toISOString());
      setSavingHistory(false);
      setHistoryFormOpen(false);
      setEditingHistoryId(null);
      pushFeedback({
        ok: true,
        mediaKind: 'update',
        message: 'Catatan history berhasil diperbarui.',
      });
      return;
    }

    const res = createEntityHistoryNote({
      kategori: hisKategoriText.trim() || 'Meeting',
      judul: hisKategoriText.trim() || 'Meeting',
      detail: hisDetail,
      olehNama: user.nama,
    });
    if (!res.ok) {
      setHisError(res.message);
      return;
    }
    const note: EntityHistoryNote = {
      ...res.note,
      tanggal: hisTanggal || getTodayIsoDate(),
      ...(hisRespon.trim() ? { respon: hisRespon.trim() } : {}),
    };
    setSavingHistory(true);
    setHisError(null);
    await persistGeoHistory([note, ...currentHistory], note.createdAtIso);
    setSavingHistory(false);
    setHistoryFormOpen(false);
    pushFeedback({
      ok: true,
      mediaKind: 'create',
      message: 'Catatan history baru berhasil disimpan.',
    });
  }

  async function handleConfirmDeleteGeoHistory() {
    if (!geoMitraPin || !deletingGeoHistory || !canWriteCrm) return;
    const currentHistory = rawLocalGeoPin?.riwayat ?? extras.riwayat;
    const nextHistory = currentHistory.filter(
      (item) => item.id !== deletingGeoHistory.id,
    );
    await persistGeoHistory(nextHistory, new Date().toISOString());
    setDeletingGeoHistory(null);
    pushFeedback({
      ok: true,
      mediaKind: 'delete',
      message: 'Catatan history telah dihapus.',
    });
  }

  return {
    productFormOpen,
    setProductFormOpen,
    editingProductId,
    setEditingProductId,
    prdNama,
    setPrdNama,
    prdSku,
    setPrdSku,
    prdSpesialisasi,
    setPrdSpesialisasi,
    prdKategori,
    setPrdKategori,
    prdSatuan,
    setPrdSatuan,
    prdMinOrder,
    setPrdMinOrder,
    prdHargaPrincipal,
    prdHargaJual,
    prdMarginPersen,
    prdGaransi,
    setPrdGaransi,
    prdSpekItems,
    setPrdSpekItems,
    prdCatatanHarga,
    setPrdCatatanHarga,
    prdError,
    savingProduct,
    expandedProductId,
    setExpandedProductId,
    deletingProduct,
    setDeletingProduct,
    previewProfitability,
    produkTerkaitOptions,
    openAddProductForm,
    openEditProductForm,
    handleChangeHargaPrincipal,
    handleChangeHargaJual,
    handleChangeMarginPersen,
    handleSaveProduct,
    handleConfirmDeleteProduct,
    historyFormOpen,
    setHistoryFormOpen,
    editingHistoryId,
    setEditingHistoryId,
    hisTanggal,
    setHisTanggal,
    hisKategori,
    setHisKategori,
    hisKategoriText,
    setHisKategoriText,
    hisProdukId,
    setHisProdukId,
    hisDetail,
    setHisDetail,
    hisRespon,
    setHisRespon,
    hisError,
    savingHistory,
    deletingPrincipalHistory,
    setDeletingPrincipalHistory,
    deletingGeoHistory,
    setDeletingGeoHistory,
    openAddPrincipalHistory,
    openEditPrincipalHistory,
    handleSavePrincipalHistory,
    handleConfirmDeletePrincipalHistory,
    openAddGeoHistory,
    openEditGeoHistory,
    handleSaveGeoMitraHistory,
    handleConfirmDeleteGeoHistory,
  };
}
