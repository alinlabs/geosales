import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  ChevronDown,
  ChevronRight,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  ActionMenu,
  AdminLayout,
  Alert,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
  Combobox,
  CurrencyInput,
  DateInput,
  Input,
  Modal,
  PhoneInput,
  Select,
  Textarea,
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
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import { formatIndonesiaPhoneWithCode } from '@/lib/utilitas/number-input';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import { listCrmForAdmin } from '@/services/blueprint-portal-store';
import {
  cleanKlienPicInfo,
  cleanKontakSaluran,
  formatPicSummary,
  mergeGeoMarketingPins,
  resolveCityDefaultCoords,
  resolveKlienPicInfo,
} from '@/services/geomarketing-logic';
import {
  deleteLocalGeoMarketingPin,
  deleteLocalPrincipal,
  loadLocalDatabaseExtras,
  loadOrSeedGeoMarketingPins,
  loadOrSeedPrincipals,
  saveLocalDatabaseExtras,
  saveLocalGeoMarketingPin,
  saveLocalPrincipal,
  type LocalEntityExtras,
} from '@/services/local-portal-db';
import {
  MITRA_SPESIALISASI_OPTIONS,
  PRINCIPAL_HISTORY_KATEGORI_OPTIONS,
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_TIER_OPTIONS,
  appendPrincipalHistory,
  computeHargaJualFromMarginPersen,
  computePrincipalProfitSummary,
  computeProductMarginPersen,
  deletePrincipalHistoryEntry,
  evaluateProductProfitability,
  getMitraSpesialisasiLabel,
  getPrincipalHistoryKategoriLabel,
  getPrincipalStatusLabel,
  getPrincipalStatusMeta,
  getPrincipalTierLabel,
  removePrincipalProduct,
  resolvePrincipalKontakInfo,
  resolvePrincipalSpesialisasi,
  resolveProductSpesialisasi,
  updatePrincipalHistoryEntry,
  updatePrincipalProfile,
  upsertPrincipalProduct,
} from '@/services/principal-logic';
import type {
  AlamatHirarki,
  EntityHistoryNote,
  GeoMarketingPin,
  MitraSpesialisasi,
  PrincipalHistoryEntry,
  PrincipalHistoryKategori,
  PrincipalProductItem,
  PrincipalRecord,
  PrincipalStatus,
  PrincipalTier,
} from '@/types/blueprint';
import { HierarchicalAddressDisplay } from '../../components/hierarchical-address-display';
import { HierarchicalAddressFields } from '../../components/hierarchical-address-fields';
import { KlienRouteMap } from '../../components/klien-route-map';
import {
  EMPTY_ALAMAT_HIRARKI,
  formatAlamatSingkat,
  formatKotaProvinsiSummary,
  validateAlamatHirarki,
} from '../../lib/address-helpers';
import {
  createEntityHistoryNote,
  formatWebsiteDomain,
  sanitizeSafeWebsiteUrl,
} from '../../lib/database-detail-helpers';

export function meta() {
  return adminNoIndexMeta('Detail Mitra — Database');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'operations:read');
  const canReadCrm = canPerformAdminAction(session.user, 'crm:read_own');
  const canWriteCrm = canPerformAdminAction(session.user, 'crm:write');
  const canWritePrincipal =
    canPerformAdminAction(session.user, 'crm:write') ||
    canPerformAdminAction(session.user, 'operations:write');

  const crmRes = canReadCrm ? listCrmForAdmin(session, {}) : null;

  return {
    user: session.user,
    canWriteCrm,
    canWritePrincipal,
    crmRecords: crmRes && crmRes.ok ? crmRes.items : [],
    initialPrincipalSeed: [] as PrincipalRecord[],
    initialGeoPins: [] as GeoMarketingPin[],
  };
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatRupiah(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}Rp ${Math.abs(Math.round(amount)).toLocaleString('id-ID')}`;
}

export default function AdminDatabaseMitraDetailPage({
  loaderData,
}: Route.ComponentProps) {
  const {
    user,
    canWriteCrm,
    canWritePrincipal,
    crmRecords,
    initialPrincipalSeed,
    initialGeoPins,
  } = loaderData;
  const { id } = useParams();
  const navigate = useNavigate();

  const [principals, setPrincipals] = useState<PrincipalRecord[]>([
    ...initialPrincipalSeed,
  ]);
  const [savedGeoPins, setSavedGeoPins] = useState<GeoMarketingPin[]>([
    ...initialGeoPins,
  ]);
  const [extras, setExtras] = useState<{
    riwayat: EntityHistoryNote[];
    berkasTerkirim: LocalEntityExtras['berkasTerkirim'];
  }>({
    riwayat: [],
    berkasTerkirim: [],
  });
  const [loaded, setLoaded] = useState(false);

  const { pushFeedback } = useToast();
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showRouteMap, setShowRouteMap] = useState(false);

  // Principal profile edit state
  const [editingProfile, setEditingProfile] = useState(false);
  const [pNama, setPNama] = useState('');
  const [pKategori, setPKategori] = useState('');
  const [pTier, setPTier] = useState<PrincipalTier>('supplier_langsung');
  const [pStatus, setPStatus] = useState<PrincipalStatus>('lead');
  const [pAlamatLengkap, setPAlamatLengkap] = useState<AlamatHirarki>({
    ...EMPTY_ALAMAT_HIRARKI,
  });
  const [pWeb, setPWeb] = useState('');
  const [pTelpon, setPTelpon] = useState('');
  const [pWaPerusahaan, setPWaPerusahaan] = useState('');
  const [pEmailPerusahaan, setPEmailPerusahaan] = useState('');
  const [pPicNama, setPPicNama] = useState('');
  const [pPicJabatan, setPPicJabatan] = useState('');
  const [pPicWhatsapp, setPPicWhatsapp] = useState('');
  const [pPicEmail, setPPicEmail] = useState('');
  const [pDeskripsi, setPDeskripsi] = useState('');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editingDeskripsi, setEditingDeskripsi] = useState(false);
  const [savingDeskripsi, setSavingDeskripsi] = useState(false);

  // Regional geo mitra edit state
  const [editingGeo, setEditingGeo] = useState(false);
  const [geoNama, setGeoNama] = useState('');
  const [geoIndustri, setGeoIndustri] = useState('');
  const [geoWeb, setGeoWeb] = useState('');
  const [geoTelpon, setGeoTelpon] = useState('');
  const [geoWaPerusahaan, setGeoWaPerusahaan] = useState('');
  const [geoEmailPerusahaan, setGeoEmailPerusahaan] = useState('');
  const [geoPicNama, setGeoPicNama] = useState('');
  const [geoPicJabatan, setGeoPicJabatan] = useState('');
  const [geoPicWhatsapp, setGeoPicWhatsapp] = useState('');
  const [geoPicEmail, setGeoPicEmail] = useState('');
  const [geoAlamatLengkap, setGeoAlamatLengkap] = useState<AlamatHirarki>({
    ...EMPTY_ALAMAT_HIRARKI,
  });
  const [geoDeskripsi, setGeoDeskripsi] = useState('');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [savingGeo, setSavingGeo] = useState(false);
  const [editingGeoDeskripsi, setEditingGeoDeskripsi] = useState(false);
  const [savingGeoDeskripsi, setSavingGeoDeskripsi] = useState(false);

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
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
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

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOrSeedPrincipals(),
      loadOrSeedGeoMarketingPins(),
      id
        ? loadLocalDatabaseExtras(id)
        : Promise.resolve({ riwayat: [], berkasTerkirim: [] }),
    ]).then(([loadedPrincipals, loadedPins, loadedExtras]) => {
      if (!active) return;
      setPrincipals(loadedPrincipals);
      setSavedGeoPins(loadedPins);
      setExtras({
        riwayat: loadedExtras.riwayat ?? [],
        berkasTerkirim: loadedExtras.berkasTerkirim ?? [],
      });
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [initialPrincipalSeed, initialGeoPins, id]);

  useSqlRealtimeSubscription(['mitra', 'klien'], (modul) => {
    if (modul === 'mitra') {
      const snap = d1RealtimeCache.getCachedSnapshot('mitra');
      if (snap) setPrincipals(snap);
    } else if (modul === 'klien') {
      const snap = d1RealtimeCache.getCachedSnapshot('klien');
      if (snap) setSavedGeoPins(snap);
    }
  });

  const principal = useMemo(
    () => principals.find((p) => p.id === id) ?? null,
    [principals, id],
  );

  const allPins = useMemo(
    () => mergeGeoMarketingPins({ savedPins: savedGeoPins, crmRecords }),
    [savedGeoPins, crmRecords],
  );

  const geoMitraPin = useMemo(
    () =>
      !principal
        ? allPins.find(
            (p) => p.id === id && p.kategori === 'mitra_strategis',
          ) ?? null
        : null,
    [principal, allPins, id],
  );

  const rawLocalGeoPin = useMemo(
    () => savedGeoPins.find((p) => p.id === id) ?? null,
    [savedGeoPins, id],
  );

  useEffect(() => {
    if (!principal) return;
    const kontak = resolvePrincipalKontakInfo(principal);
    setPNama(principal.namaPrincipal);
    setPKategori(principal.kategoriUtama);
    setPTier(principal.tierKemitraan);
    setPStatus(principal.statusKerjasama);
    setPAlamatLengkap(
      principal.alamatLengkap
        ? { ...EMPTY_ALAMAT_HIRARKI, ...principal.alamatLengkap }
        : { ...EMPTY_ALAMAT_HIRARKI, kotaKab: principal.kotaNegara },
    );
    setPWeb(kontak.kontakPerusahaan.website);
    setPTelpon(kontak.kontakPerusahaan.telepon);
    setPWaPerusahaan(kontak.kontakPerusahaan.whatsapp);
    setPEmailPerusahaan(kontak.kontakPerusahaan.email);
    setPPicNama(kontak.pic.nama);
    setPPicJabatan(kontak.pic.jabatan);
    setPPicWhatsapp(kontak.pic.whatsapp);
    setPPicEmail(kontak.pic.email);
    setPDeskripsi(principal.catatanUmum);
    setProfileError(null);
  }, [principal]);

  useEffect(() => {
    if (!geoMitraPin) return;
    const initialPic = resolveKlienPicInfo(
      geoMitraPin.pic,
      geoMitraPin.kontakPic,
    );
    setGeoNama(geoMitraPin.namaLokasi);
    setGeoIndustri(geoMitraPin.industri);
    setGeoWeb(geoMitraPin.kontakPerusahaan?.website ?? '');
    setGeoTelpon(geoMitraPin.kontakPerusahaan?.telepon ?? '');
    setGeoWaPerusahaan(geoMitraPin.kontakPerusahaan?.whatsapp ?? '');
    setGeoEmailPerusahaan(geoMitraPin.kontakPerusahaan?.email ?? '');
    setGeoPicNama(initialPic.nama);
    setGeoPicJabatan(initialPic.jabatan);
    setGeoPicWhatsapp(initialPic.whatsapp);
    setGeoPicEmail(initialPic.email);
    setGeoAlamatLengkap(
      geoMitraPin.alamatLengkap
        ? { ...EMPTY_ALAMAT_HIRARKI, ...geoMitraPin.alamatLengkap }
        : {
            ...EMPTY_ALAMAT_HIRARKI,
            kotaKab: geoMitraPin.kotaProvinsi,
            detailJalan: geoMitraPin.alamatSingkat,
          },
    );
    setGeoDeskripsi(geoMitraPin.catatanLapangan);
    setGeoError(null);
  }, [geoMitraPin]);


  const previewProfitability = useMemo(() => {
    const p = Number(prdHargaPrincipal);
    const j = Number(prdHargaJual);
    if (!Number.isFinite(p) || p <= 0) return null;
    if (!Number.isFinite(j) || j <= 0) {
      return evaluateProductProfitability(p, 0);
    }
    return evaluateProductProfitability(p, j);
  }, [prdHargaPrincipal, prdHargaJual]);

  async function saveUpdatedPrincipal(
    updated: PrincipalRecord,
    message: string,
  ) {
    await saveLocalPrincipal(updated);
    setPrincipals((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    pushFeedback({ ok: true, mediaKind: 'update', message });
  }

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    if (!principal || !canWritePrincipal || savingProfile) return;
    const alamatCheck = validateAlamatHirarki(pAlamatLengkap);
    if (!alamatCheck.ok) {
      setProfileError(alamatCheck.message);
      return;
    }
    const result = updatePrincipalProfile(principal, {
      namaPrincipal: pNama,
      kategoriUtama: pKategori,
      tierKemitraan: pTier,
      statusKerjasama: pStatus,
      kotaNegara: formatKotaProvinsiSummary(
        alamatCheck.value,
        principal.kotaNegara,
      ),
      alamatLengkap: alamatCheck.value,
      website: pWeb,
      namaPic: pPicNama,
      jabatanPic: pPicJabatan,
      kontakPerusahaan: {
        website: pWeb,
        telepon: pTelpon,
        whatsapp: pWaPerusahaan,
        email: pEmailPerusahaan,
      },
      pic: {
        nama: pPicNama,
        jabatan: pPicJabatan,
        whatsapp: pPicWhatsapp,
        email: pPicEmail,
      },
      catatanUmum: principal.catatanUmum,
      updatedByNama: user.nama,
    });
    if (!result.ok) {
      setProfileError(result.message);
      return;
    }
    setSavingProfile(true);
    setProfileError(null);
    await saveUpdatedPrincipal(
      result.record,
      `Informasi mitra "${result.record.namaPrincipal}" berhasil diperbarui.`,
    );
    setSavingProfile(false);
    setEditingProfile(false);
  }

  async function handleSaveDeskripsi(event: FormEvent) {
    event.preventDefault();
    if (!principal || !canWritePrincipal || savingDeskripsi) return;
    setSavingDeskripsi(true);
    const updated: PrincipalRecord = {
      ...principal,
      catatanUmum: pDeskripsi.trim(),
      updatedAtIso: new Date().toISOString(),
    };
    await saveUpdatedPrincipal(
      updated,
      `Deskripsi perusahaan "${updated.namaPrincipal}" berhasil diperbarui.`,
    );
    setSavingDeskripsi(false);
    setEditingDeskripsi(false);
  }

  async function handleSaveGeoMitraProfile(event: FormEvent) {
    event.preventDefault();
    if (!rawLocalGeoPin || !canWriteCrm || savingGeo) return;
    const alamatCheck = validateAlamatHirarki(geoAlamatLengkap);
    if (!alamatCheck.ok) {
      setGeoError(alamatCheck.message);
      return;
    }
    const cleanedKontak = cleanKontakSaluran({
      website: geoWeb,
      telepon: geoTelpon,
      whatsapp: geoWaPerusahaan,
      email: geoEmailPerusahaan,
    });
    const cleanedPic = cleanKlienPicInfo({
      nama: geoPicNama,
      jabatan: geoPicJabatan,
      whatsapp: geoPicWhatsapp,
      email: geoPicEmail,
    });
    setSavingGeo(true);
    setGeoError(null);
    const updated: GeoMarketingPin = {
      ...rawLocalGeoPin,
      namaLokasi: geoNama.trim() || rawLocalGeoPin.namaLokasi,
      industri: geoIndustri.trim() || rawLocalGeoPin.industri,
      kotaProvinsi: formatKotaProvinsiSummary(
        alamatCheck.value,
        rawLocalGeoPin.kotaProvinsi,
      ),
      alamatSingkat: formatAlamatSingkat(alamatCheck.value),
      alamatLengkap: alamatCheck.value,
      kontakPerusahaan: cleanedKontak,
      pic: cleanedPic,
      kontakPic: formatPicSummary(cleanedPic, ''),
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocalGeoMarketingPin(updated);
    setSavedGeoPins((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSavingGeo(false);
    setEditingGeo(false);
    pushFeedback({
      ok: true,
      mediaKind: 'update',
      message: `Informasi mitra "${updated.namaLokasi}" berhasil diperbarui.`,
    });
  }

  async function handleSaveGeoDeskripsi(event: FormEvent) {
    event.preventDefault();
    if (!rawLocalGeoPin || !canWriteCrm || savingGeoDeskripsi) return;
    setSavingGeoDeskripsi(true);
    const updated: GeoMarketingPin = {
      ...rawLocalGeoPin,
      catatanLapangan: geoDeskripsi.trim(),
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocalGeoMarketingPin(updated);
    setSavedGeoPins((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSavingGeoDeskripsi(false);
    setEditingGeoDeskripsi(false);
    pushFeedback({
      ok: true,
      mediaKind: 'update',
      message: `Deskripsi perusahaan "${updated.namaLokasi}" berhasil diperbarui.`,
    });
  }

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
      const nextMargin = computeProductMarginPersen(modal, Number(prdHargaJual));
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

  const produkTerkaitOptions = useMemo(() => {
    const items = (principal?.produk ?? []).map((prod) => ({
      value: prod.id,
      label: prod.sku ? `${prod.namaProduk} (${prod.sku})` : prod.namaProduk,
      keywords: `${prod.namaProduk} ${prod.sku} ${prod.id}`,
    }));
    return [
      { value: '', label: 'Tidak ada produk terkait' },
      ...items,
    ];
  }, [principal?.produk]);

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
      if (rawLocalGeoPin) {
        const updated: GeoMarketingPin = {
          ...rawLocalGeoPin,
          riwayat: nextHistory,
          updatedAtIso: new Date().toISOString(),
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
    if (rawLocalGeoPin) {
      const updated: GeoMarketingPin = {
        ...rawLocalGeoPin,
        riwayat: [note, ...(rawLocalGeoPin.riwayat ?? [])],
        updatedAtIso: note.createdAtIso,
      };
      await saveLocalGeoMarketingPin(updated);
      setSavedGeoPins((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } else {
      const nextExtras = { ...extras, riwayat: [note, ...extras.riwayat] };
      await saveLocalDatabaseExtras(geoMitraPin.id, nextExtras);
      setExtras(nextExtras);
    }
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
    if (rawLocalGeoPin) {
      const updated: GeoMarketingPin = {
        ...rawLocalGeoPin,
        riwayat: nextHistory,
        updatedAtIso: new Date().toISOString(),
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
    setDeletingGeoHistory(null);
    pushFeedback({
      ok: true,
      mediaKind: 'delete',
      message: 'Catatan history telah dihapus.',
    });
  }

  async function handleConfirmDelete() {
    if (deleting) return;
    setDeleting(true);
    if (principal) {
      await deleteLocalPrincipal(principal.id);
      navigate('/admin/database?tab=mitra', {
        replace: true,
        state: {
          feedback: {
            ok: true,
            mediaKind: 'delete',
            message: `Data mitra "${principal.namaPrincipal}" telah dihapus.`,
          },
        },
      });
      return;
    }
    if (rawLocalGeoPin) {
      await deleteLocalGeoMarketingPin(rawLocalGeoPin.id);
      navigate('/admin/database?tab=mitra', {
        replace: true,
        state: {
          feedback: {
            ok: true,
            mediaKind: 'delete',
            message: `Data mitra "${rawLocalGeoPin.namaLokasi}" telah dihapus.`,
          },
        },
      });
    }
  }

  if (!principal && !geoMitraPin && loaded) {
    return (
      <AdminLayout
        user={user}
        fullWidth
        backHref="/admin/database?tab=mitra"
        backLabel="Kembali ke Database"
        title="Data Mitra Tidak Ditemukan"
      >
        <Card className="p-8 text-center space-y-4">
          <p className="text-sm text-[var(--warna-teks-sekunder)]">
            Data mitra yang Anda cari tidak ditemukan atau sudah dihapus.
          </p>
          <Link
            to="/admin/database?tab=mitra"
            className={buttonVariants({ variant: 'primary', size: 'sm' })}
          >
            Kembali ke Database Mitra
          </Link>
        </Card>
      </AdminLayout>
    );
  }

  if (!principal && !geoMitraPin) {
    return (
      <AdminLayout
        user={user}
        fullWidth
        backHref="/admin/database?tab=mitra"
        backLabel="Kembali ke Database"
        title="Memuat Detail Mitra..."
      >
        <div className="flex min-h-[280px] flex-1 items-center justify-center">
          <BrandLazyLoader mode="block" size="md" label="Memuat data mitra..." />
        </div>
      </AdminLayout>
    );
  }

  // Case B: Non-principal regional mitra pin
  if (!principal && geoMitraPin) {
    const pinHistory = rawLocalGeoPin?.riwayat ?? extras.riwayat;
    const resolvedPic = resolveKlienPicInfo(
      geoMitraPin.pic,
      geoMitraPin.kontakPic,
    );
    const safeGeoWebHref = sanitizeSafeWebsiteUrl(
      geoMitraPin.kontakPerusahaan?.website,
    );

    return (
      <AdminLayout
        user={user}
        fullWidth
        backHref="/admin/database?tab=mitra"
        backLabel="Kembali ke Database"
        title={geoMitraPin.namaLokasi}
        subtitle={geoMitraPin.industri}
        actions={
          canWriteCrm && rawLocalGeoPin ? (
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              aria-label="Hapus mitra"
              title="Hapus mitra"
              data-testid="btn-hapus-mitra"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border-kuat)] bg-transparent text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-error)] hover:bg-[var(--warna-error-bg)] hover:text-[var(--warna-error)] cursor-pointer"
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          ) : undefined
        }
      >
        {/* Statistik Ringkas Mitra */}
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-3"
          data-testid="mitra-stat-cards"
        >
          <Card className="p-5 sm:px-6 sm:py-5">
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Tier Kemitraan
            </p>
            <p className="mt-1.5 text-lg font-semibold leading-snug text-[var(--warna-teks-utama)] break-words">
              Mitra Strategis
            </p>
          </Card>

          <Card className="flex items-center justify-between gap-4 p-5 sm:px-6 sm:py-5">
            <div className="min-w-0">
              <p className="text-xs text-[var(--warna-teks-muted)]">Kategori</p>
              <p className="mt-1.5 text-lg font-semibold leading-snug text-[var(--warna-teks-utama)]">
                Aktif
              </p>
            </div>
            <span
              aria-hidden="true"
              data-testid="mitra-status-dot"
              className="h-3 w-3 shrink-0 rounded-full bg-sky-500 dark:bg-sky-400"
            />
          </Card>

          <Card className="p-5 sm:px-6 sm:py-5">
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Rata-rata Margin
            </p>
            <p className="mt-1.5 text-lg font-semibold leading-snug text-[var(--warna-teks-utama)]">
              Belum ada produk
            </p>
          </Card>
        </div>

        {/* Informasi Detail Perusahaan */}
        <Card className="p-5 sm:p-6 space-y-5" data-testid="mitra-detail-info">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
              Informasi Detail Perusahaan
            </h2>
            {canWriteCrm && rawLocalGeoPin && (
              <button
                type="button"
                onClick={() => setEditingGeo((prev) => !prev)}
                aria-label={
                  editingGeo
                    ? 'Tutup edit informasi detail perusahaan'
                    : 'Edit informasi detail perusahaan'
                }
                title={
                  editingGeo
                    ? 'Tutup edit informasi detail perusahaan'
                    : 'Edit informasi detail perusahaan'
                }
                data-testid="btn-edit-mitra-info"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          {editingGeo && rawLocalGeoPin ? (
            <form onSubmit={handleSaveGeoMitraProfile} className="space-y-4">
              {geoError && <Alert variant="error">{geoError}</Alert>}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label="Nama Perusahaan / Mitra"
                  name="geoNama"
                  required
                  value={geoNama}
                  onChange={(e) => setGeoNama(e.target.value)}
                />
                <Input
                  label="Industri"
                  name="geoIndustri"
                  required
                  value={geoIndustri}
                  onChange={(e) => setGeoIndustri(e.target.value)}
                />
              </div>

              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Kontak Perusahaan
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Input
                    label="Web"
                    name="geoWeb"
                    value={geoWeb}
                    onChange={(e) => setGeoWeb(e.target.value)}
                    placeholder="https://perusahaan.co.id"
                  />
                  <PhoneInput
                    label="Telpon"
                    name="geoTelpon"
                    value={geoTelpon}
                    onValueChange={(stored) => setGeoTelpon(stored)}
                    placeholder="21-8901-234"
                  />
                  <PhoneInput
                    label="Whatsapp"
                    name="geoWaPerusahaan"
                    value={geoWaPerusahaan}
                    onValueChange={(stored) => setGeoWaPerusahaan(stored)}
                    placeholder="8xx-xxxx-xxxx"
                  />
                  <Input
                    label="Email"
                    name="geoEmailPerusahaan"
                    type="email"
                    value={geoEmailPerusahaan}
                    onChange={(e) => setGeoEmailPerusahaan(e.target.value)}
                    placeholder="info@perusahaan.co.id"
                  />
                </div>
              </div>

              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Data PIC
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Input
                    label="Nama"
                    name="geoPicNama"
                    value={geoPicNama}
                    onChange={(e) => setGeoPicNama(e.target.value)}
                  />
                  <Input
                    label="Jabatan"
                    name="geoPicJabatan"
                    value={geoPicJabatan}
                    onChange={(e) => setGeoPicJabatan(e.target.value)}
                  />
                  <PhoneInput
                    label="Whatsapp"
                    name="geoPicWhatsapp"
                    value={geoPicWhatsapp}
                    onValueChange={(stored) => setGeoPicWhatsapp(stored)}
                    placeholder="8xx-xxxx-xxxx"
                  />
                  <Input
                    label="Email"
                    name="geoPicEmail"
                    type="email"
                    value={geoPicEmail}
                    onChange={(e) => setGeoPicEmail(e.target.value)}
                  />
                </div>
              </div>

              <HierarchicalAddressFields
                value={geoAlamatLengkap}
                onChange={setGeoAlamatLengkap}
                idPrefix="mitra-geo-edit-alamat"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingGeo(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={savingGeo}
                >
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <dl className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Web</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-all">
                    {safeGeoWebHref ? (
                      <a
                        href={safeGeoWebHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--warna-teks-utama)] hover:underline"
                      >
                        {formatWebsiteDomain(
                          geoMitraPin.kontakPerusahaan?.website,
                        )}
                      </a>
                    ) : (
                      formatWebsiteDomain(
                        geoMitraPin.kontakPerusahaan?.website,
                      ) || 'Belum dicantumkan'
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Telpon</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words tabular-nums">
                    {formatIndonesiaPhoneWithCode(
                      geoMitraPin.kontakPerusahaan?.telepon,
                    ) || 'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Whatsapp</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words tabular-nums">
                    {formatIndonesiaPhoneWithCode(
                      geoMitraPin.kontakPerusahaan?.whatsapp,
                    ) || 'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Email</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-all">
                    {geoMitraPin.kontakPerusahaan?.email || 'Belum dicantumkan'}
                  </dd>
                </div>
              </dl>

              <dl className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Nama PIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words">
                    {resolvedPic.nama || 'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Jabatan PIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words">
                    {resolvedPic.jabatan || 'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Whatsapp PIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words tabular-nums">
                    {formatIndonesiaPhoneWithCode(resolvedPic.whatsapp) ||
                      'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Email PIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-all">
                    {resolvedPic.email || 'Belum dicantumkan'}
                  </dd>
                </div>
              </dl>

              <HierarchicalAddressDisplay
                alamat={geoMitraPin.alamatLengkap}
                fallbackText={
                  geoMitraPin.alamatSingkat || geoMitraPin.kotaProvinsi
                }
                latitude={geoMitraPin.latitude}
                longitude={geoMitraPin.longitude}
                bordered={false}
                rightAction={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full justify-center"
                    onClick={() => setShowRouteMap((prev) => !prev)}
                    data-testid="btn-toggle-route-map"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {showRouteMap
                        ? 'Sembunyikan Rute ke Lokasi'
                        : 'Tampilkan Rute ke Lokasi'}
                    </span>
                  </Button>
                }
              />
            </div>
          )}
        </Card>

        {showRouteMap && (
          <KlienRouteMap
            destinationName={geoMitraPin.namaLokasi}
            destinationAddress={
              geoMitraPin.alamatSingkat || geoMitraPin.kotaProvinsi
            }
            latitude={geoMitraPin.latitude}
            longitude={geoMitraPin.longitude}
          />
        )}

        {/* Deskripsi Perusahaan */}
        <Card
          className="w-full p-5 sm:p-6 space-y-3"
          data-testid="mitra-deskripsi-section"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
              Deskripsi Perusahaan
            </h2>
            {canWriteCrm && rawLocalGeoPin && (
              <button
                type="button"
                onClick={() => {
                  if (editingGeoDeskripsi) {
                    setGeoDeskripsi(geoMitraPin.catatanLapangan ?? '');
                    setEditingGeoDeskripsi(false);
                  } else {
                    setGeoDeskripsi(geoMitraPin.catatanLapangan ?? '');
                    setEditingGeoDeskripsi(true);
                  }
                }}
                aria-label={
                  editingGeoDeskripsi
                    ? 'Tutup edit deskripsi perusahaan'
                    : 'Edit deskripsi perusahaan'
                }
                title={
                  editingGeoDeskripsi
                    ? 'Tutup edit deskripsi perusahaan'
                    : 'Edit deskripsi perusahaan'
                }
                data-testid="btn-edit-mitra-deskripsi"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {editingGeoDeskripsi && rawLocalGeoPin ? (
            <form onSubmit={handleSaveGeoDeskripsi} className="space-y-3">
              <Textarea
                label="Deskripsi Perusahaan"
                name="geoDeskripsi"
                rows={4}
                value={geoDeskripsi}
                onChange={(e) => setGeoDeskripsi(e.target.value)}
                placeholder="Tuliskan deskripsi singkat profil, fokus bisnis, atau informasi penting perusahaan..."
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="btn-batal-mitra-deskripsi"
                  onClick={() => {
                    setGeoDeskripsi(geoMitraPin.catatanLapangan ?? '');
                    setEditingGeoDeskripsi(false);
                  }}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={savingGeoDeskripsi}
                  data-testid="btn-simpan-mitra-deskripsi"
                >
                  Simpan
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)] whitespace-pre-line">
              {geoMitraPin.catatanLapangan?.trim()
                ? geoMitraPin.catatanLapangan
                : 'Belum ada deskripsi perusahaan.'}
            </p>
          )}
        </Card>

        {/* History */}
        <section className="space-y-3" data-testid="mitra-detail-history">
          {historyFormOpen && canWriteCrm ? (
            <form onSubmit={handleSaveGeoMitraHistory} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                  {editingHistoryId ? 'Edit History' : 'Tambah History'}
                </h2>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setHistoryFormOpen(false);
                      setEditingHistoryId(null);
                    }}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={savingHistory}
                  >
                    Simpan
                  </Button>
                </div>
              </div>
              <Card className="p-5 sm:p-6 space-y-4">
                {hisError && <Alert variant="error">{hisError}</Alert>}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <DateInput
                    label="Tanggal"
                    name="hisTanggalPin"
                    value={hisTanggal}
                    onValueChange={setHisTanggal}
                  />
                  <Input
                    label="Kegiatan"
                    name="hisKategoriPin"
                    required
                    value={hisKategoriText}
                    onChange={(e) => setHisKategoriText(e.target.value)}
                    placeholder="Contoh: Meeting / Negosiasi / Follow-up"
                  />
                </div>
                <Textarea
                  label="Keterangan"
                  name="hisDetailPin"
                  required
                  rows={2}
                  value={hisDetail}
                  onChange={(e) => setHisDetail(e.target.value)}
                />
                <Textarea
                  label="Respon"
                  name="hisResponPin"
                  rows={2}
                  value={hisRespon}
                  onChange={(e) => setHisRespon(e.target.value)}
                  placeholder="Contoh: Siap kirim penawaran harga minggu depan..."
                />
              </Card>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                History
              </h2>
              {canWriteCrm && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={openAddGeoHistory}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>History</span>
                </Button>
              )}
            </div>
          )}

          {pinHistory.length === 0 ? (
            !historyFormOpen && (
              <Card className="p-5 sm:p-6">
                <p className="text-xs text-[var(--warna-teks-muted)]">
                  Belum ada catatan history untuk mitra ini.
                </p>
              </Card>
            )
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                    <th className="w-32 px-4 py-3 font-semibold whitespace-nowrap">
                      Tanggal
                    </th>
                    <th className="w-40 px-4 py-3 font-semibold whitespace-nowrap">
                      Kegiatan
                    </th>
                    <th className="min-w-[280px] px-4 py-3 font-semibold">
                      Keterangan
                    </th>
                    <th className="w-56 px-4 py-3 font-semibold">Respon</th>
                    {canWriteCrm && (
                      <th className="w-14 px-3 py-3 text-center font-semibold whitespace-nowrap">
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {pinHistory.map((item) => {
                    const dateIso = item.tanggal || item.createdAtIso;
                    return (
                      <tr
                        key={item.id}
                        className="border-b border-[var(--warna-border)] last:border-b-0 transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
                      >
                        <td className="px-4 py-3 align-top tabular-nums whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                          {formatTanggalSingkatWib(dateIso)}
                        </td>
                        <td className="px-4 py-3 align-top font-medium whitespace-nowrap text-[var(--warna-teks-utama)]">
                          {item.kategori || item.judul}
                        </td>
                        <td className="px-4 py-3 align-top text-[var(--warna-teks-utama)] leading-relaxed break-words">
                          {item.detail}
                        </td>
                        <td className="px-4 py-3 align-top text-[var(--warna-teks-sekunder)] leading-relaxed break-words">
                          {item.respon || '—'}
                        </td>
                        {canWriteCrm && (
                          <td className="px-3 py-2 align-top text-center">
                            <ActionMenu
                              ariaLabel={`Opsi riwayat ${item.kategori}`}
                              items={[
                                {
                                  label: 'Edit',
                                  icon: Pencil,
                                  onClick: () => openEditGeoHistory(item),
                                },
                                {
                                  label: 'Hapus',
                                  icon: Trash2,
                                  variant: 'danger',
                                  onClick: () => setDeletingGeoHistory(item),
                                },
                              ]}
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

        <Modal
          open={Boolean(deletingGeoHistory)}
          onClose={() => setDeletingGeoHistory(null)}
          title="Hapus History?"
          description="Riwayat aktivitas yang dihapus tidak dapat dikembalikan."
          size="sm"
        >
          <Button
            type="button"
            variant="danger"
            className="w-full"
            onClick={handleConfirmDeleteGeoHistory}
          >
            Ya, Hapus
          </Button>
        </Modal>

        <Modal
          open={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Hapus Data Mitra?"
          description={`Anda akan menghapus "${geoMitraPin.namaLokasi}" dari peta dan database mitra.`}
          size="sm"
        >
          <Button
            type="button"
            variant="danger"
            className="w-full"
            isLoading={deleting}
            onClick={handleConfirmDelete}
          >
            Ya, Hapus
          </Button>
        </Modal>
      </AdminLayout>
    );
  }

  // Case A: Full PrincipalRecord mitra detail page
  const activePrincipal = principal!;
  const statusMeta = getPrincipalStatusMeta(activePrincipal.statusKerjasama);
  const profitSummary = computePrincipalProfitSummary(activePrincipal.produk);
  const kontakInfo = resolvePrincipalKontakInfo(activePrincipal);
  const safeWebHref = sanitizeSafeWebsiteUrl(
    kontakInfo.kontakPerusahaan.website,
  );
  const hasExplicitCoords =
    typeof activePrincipal.latitude === 'number' &&
    Number.isFinite(activePrincipal.latitude) &&
    typeof activePrincipal.longitude === 'number' &&
    Number.isFinite(activePrincipal.longitude);
  const resolvedCoords = hasExplicitCoords
    ? {
        latitude: activePrincipal.latitude!,
        longitude: activePrincipal.longitude!,
      }
    : (resolveCityDefaultCoords(
        activePrincipal.alamatLengkap?.kotaKab || activePrincipal.kotaNegara,
      ) ?? resolveCityDefaultCoords(activePrincipal.kotaNegara));

  return (
    <AdminLayout
      user={user}
      fullWidth
      backHref="/admin/database?tab=mitra"
      backLabel="Kembali ke Database"
      title={activePrincipal.namaPrincipal}
      subtitle={activePrincipal.kategoriUtama}
      actions={
        canWritePrincipal ? (
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            aria-label="Hapus mitra"
            title="Hapus mitra"
            data-testid="btn-hapus-mitra"
            className="inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border-kuat)] bg-transparent p-0 text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-error)] hover:bg-[var(--warna-error-bg)] hover:text-[var(--warna-error)] cursor-pointer"
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        ) : undefined
      }
    >
      {/* 1. Statistik Ringkas Mitra */}
      <div
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
        data-testid="mitra-stat-cards"
      >
        <Card className="p-5 sm:px-6 sm:py-5" data-testid="mitra-stat-tier">
          <p className="text-xs text-[var(--warna-teks-muted)]">
            Tier Kemitraan
          </p>
          <p className="mt-1.5 text-lg font-semibold leading-snug text-[var(--warna-teks-utama)] break-words">
            {getPrincipalTierLabel(activePrincipal.tierKemitraan)}
          </p>
        </Card>

        <Card
          className="flex items-center justify-between gap-4 p-5 sm:px-6 sm:py-5"
          data-testid="mitra-stat-status"
        >
          <div className="min-w-0">
            <p className="text-xs text-[var(--warna-teks-muted)]">Kategori</p>
            <p className="mt-1.5 text-lg font-semibold leading-snug text-[var(--warna-teks-utama)]">
              {statusMeta.label}
            </p>
          </div>
          <span
            aria-hidden="true"
            data-testid="mitra-status-dot"
            className={`h-3 w-3 shrink-0 rounded-full ${statusMeta.dotClass}`}
          />
        </Card>

        <Card
          className="flex items-center justify-between gap-4 p-5 sm:px-6 sm:py-5"
          data-testid="mitra-stat-margin"
        >
          <div className="min-w-0">
            <p className="text-xs text-[var(--warna-teks-muted)]">
              Est. Keuntungan
            </p>
            <p className="mt-1.5 text-lg font-semibold leading-snug tabular-nums text-[var(--warna-teks-utama)]">
              {profitSummary.rataRataMarginPersen !== null
                ? `Margin ${String(profitSummary.rataRataMarginPersen).replace('.', ',')}%`
                : profitSummary.label}
            </p>
            {profitSummary.rataRataUntungRp !== null && (
              <p className="mt-0.5 text-xs font-medium tabular-nums text-[var(--warna-teks-sekunder)]">
                {formatRupiah(profitSummary.rataRataUntungRp)}
              </p>
            )}
          </div>
          <span
            aria-hidden="true"
            data-testid="mitra-margin-dot"
            className={`h-3 w-3 shrink-0 rounded-full ${profitSummary.dotClass}`}
          />
        </Card>
      </div>

      {/* 2. Informasi Detail Perusahaan */}
      <Card
        className="p-5 sm:p-6 space-y-5"
        data-testid="mitra-detail-info"
        data-loaded={loaded ? 'true' : 'false'}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
            Informasi Detail Perusahaan
          </h2>
          {canWritePrincipal && (
            <button
              type="button"
              onClick={() => setEditingProfile((prev) => !prev)}
              aria-label={
                editingProfile
                  ? 'Tutup edit informasi detail perusahaan'
                  : 'Edit informasi detail perusahaan'
              }
              title={
                editingProfile
                  ? 'Tutup edit informasi detail perusahaan'
                  : 'Edit informasi detail perusahaan'
              }
              data-testid="btn-edit-mitra-info"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {editingProfile ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            {profileError && <Alert variant="error">{profileError}</Alert>}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="Nama Perusahaan / Mitra"
                name="editNamaPrincipal"
                required
                value={pNama}
                onChange={(e) => setPNama(e.target.value)}
              />
              <Select
                label="Kategori Mitra"
                name="editStatusKerjasama"
                value={pStatus}
                onChange={(e) => setPStatus(e.target.value as PrincipalStatus)}
                options={PRINCIPAL_STATUS_OPTIONS.map((s) => ({
                  value: s.value,
                  label: s.label,
                }))}
              />
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Select
                label="Tier Kemitraan"
                name="editTierKemitraan"
                value={pTier}
                onChange={(e) => setPTier(e.target.value as PrincipalTier)}
                options={PRINCIPAL_TIER_OPTIONS.map((t) => ({
                  value: t.value,
                  label: t.label,
                }))}
              />
              <Input
                label="Industri"
                name="editKategoriUtama"
                required
                value={pKategori}
                onChange={(e) => setPKategori(e.target.value)}
              />
            </div>

            <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                Kontak Perusahaan
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Web"
                  name="editWeb"
                  value={pWeb}
                  onChange={(e) => setPWeb(e.target.value)}
                  placeholder="https://perusahaan.co.id"
                />
                <PhoneInput
                  label="Telpon"
                  name="editTelpon"
                  value={pTelpon}
                  onValueChange={(stored) => setPTelpon(stored)}
                  placeholder="21-8901-234"
                />
                <PhoneInput
                  label="Whatsapp"
                  name="editWaPerusahaan"
                  value={pWaPerusahaan}
                  onValueChange={(stored) => setPWaPerusahaan(stored)}
                  placeholder="8xx-xxxx-xxxx"
                />
                <Input
                  label="Email"
                  name="editEmailPerusahaan"
                  type="email"
                  value={pEmailPerusahaan}
                  onChange={(e) => setPEmailPerusahaan(e.target.value)}
                  placeholder="info@perusahaan.co.id"
                />
              </div>
            </div>

            <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                Data PIC
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Nama"
                  name="editPicNama"
                  required
                  value={pPicNama}
                  onChange={(e) => setPPicNama(e.target.value)}
                />
                <Input
                  label="Jabatan"
                  name="editPicJabatan"
                  value={pPicJabatan}
                  onChange={(e) => setPPicJabatan(e.target.value)}
                />
                <PhoneInput
                  label="Whatsapp"
                  name="editPicWhatsapp"
                  value={pPicWhatsapp}
                  onValueChange={(stored) => setPPicWhatsapp(stored)}
                  placeholder="8xx-xxxx-xxxx"
                />
                <Input
                  label="Email"
                  name="editPicEmail"
                  type="email"
                  value={pPicEmail}
                  onChange={(e) => setPPicEmail(e.target.value)}
                />
              </div>
            </div>

            <HierarchicalAddressFields
              value={pAlamatLengkap}
              onChange={setPAlamatLengkap}
              idPrefix="mitra-edit-alamat"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingProfile(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={savingProfile}
              >
                Simpan Perubahan
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div data-testid="mitra-detail-kontak">
              <dl className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Web</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-all">
                    {safeWebHref ? (
                      <a
                        href={safeWebHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--warna-teks-utama)] hover:underline"
                      >
                        {formatWebsiteDomain(kontakInfo.kontakPerusahaan.website)}
                      </a>
                    ) : (
                      formatWebsiteDomain(kontakInfo.kontakPerusahaan.website) ||
                      'Belum dicantumkan'
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Telpon</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words tabular-nums">
                    {formatIndonesiaPhoneWithCode(
                      kontakInfo.kontakPerusahaan.telepon,
                    ) || 'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Whatsapp</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words tabular-nums">
                    {formatIndonesiaPhoneWithCode(
                      kontakInfo.kontakPerusahaan.whatsapp,
                    ) || 'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Email</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-all">
                    {kontakInfo.kontakPerusahaan.email || 'Belum dicantumkan'}
                  </dd>
                </div>
              </dl>
            </div>

            <div data-testid="mitra-detail-pic">
              <dl className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Nama PIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words">
                    {kontakInfo.pic.nama || 'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Jabatan PIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words">
                    {kontakInfo.pic.jabatan || 'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Whatsapp PIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words tabular-nums">
                    {formatIndonesiaPhoneWithCode(kontakInfo.pic.whatsapp) ||
                      'Belum dicantumkan'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[var(--warna-teks-muted)]">Email PIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-all">
                    {kontakInfo.pic.email || 'Belum dicantumkan'}
                  </dd>
                </div>
              </dl>
            </div>

            <HierarchicalAddressDisplay
              alamat={activePrincipal.alamatLengkap}
              fallbackText={activePrincipal.kotaNegara}
              latitude={resolvedCoords?.latitude}
              longitude={resolvedCoords?.longitude}
              bordered={false}
              rightAction={
                resolvedCoords ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full justify-center"
                    onClick={() => setShowRouteMap((prev) => !prev)}
                    data-testid="btn-toggle-route-map"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {showRouteMap
                        ? 'Sembunyikan Rute ke Lokasi'
                        : 'Tampilkan Rute ke Lokasi'}
                    </span>
                  </Button>
                ) : undefined
              }
            />
          </div>
        )}
      </Card>

      {showRouteMap && resolvedCoords && (
        <KlienRouteMap
          destinationName={activePrincipal.namaPrincipal}
          destinationAddress={
            formatAlamatSingkat(
              activePrincipal.alamatLengkap ?? {},
              activePrincipal.kotaNegara,
            ) || activePrincipal.kotaNegara
          }
          latitude={resolvedCoords.latitude}
          longitude={resolvedCoords.longitude}
        />
      )}

      {/* 3. Deskripsi Perusahaan */}
      <Card
        className="w-full p-5 sm:p-6 space-y-3"
        data-testid="mitra-deskripsi-section"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
            Deskripsi Perusahaan
          </h2>
          {canWritePrincipal && (
            <button
              type="button"
              onClick={() => {
                if (editingDeskripsi) {
                  setPDeskripsi(activePrincipal.catatanUmum ?? '');
                  setEditingDeskripsi(false);
                } else {
                  setPDeskripsi(activePrincipal.catatanUmum ?? '');
                  setEditingDeskripsi(true);
                }
              }}
              aria-label={
                editingDeskripsi
                  ? 'Tutup edit deskripsi perusahaan'
                  : 'Edit deskripsi perusahaan'
              }
              title={
                editingDeskripsi
                  ? 'Tutup edit deskripsi perusahaan'
                  : 'Edit deskripsi perusahaan'
              }
              data-testid="btn-edit-mitra-deskripsi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {editingDeskripsi ? (
          <form onSubmit={handleSaveDeskripsi} className="space-y-3">
            <Textarea
              label="Deskripsi Perusahaan"
              name="editCatatanUmum"
              rows={4}
              value={pDeskripsi}
              onChange={(e) => setPDeskripsi(e.target.value)}
              placeholder="Profil singkat mitra, kebijakan harga/TOP, minimum order, atau dukungan garansi..."
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="btn-batal-mitra-deskripsi"
                onClick={() => {
                  setPDeskripsi(activePrincipal.catatanUmum ?? '');
                  setEditingDeskripsi(false);
                }}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={savingDeskripsi}
                data-testid="btn-simpan-mitra-deskripsi"
              >
                Simpan
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)] whitespace-pre-line">
            {activePrincipal.catatanUmum?.trim()
              ? activePrincipal.catatanUmum
              : 'Belum ada deskripsi perusahaan.'}
          </p>
        )}
      </Card>

      {/* 4. Produk & Harga Mitra (Tolak Ukur Profitabilitas Jual Kembali) */}
      <section className="space-y-3" data-testid="mitra-detail-products">
        {productFormOpen && canWritePrincipal ? (
          <form onSubmit={handleSaveProduct} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                {editingProductId ? 'Edit Produk & Harga' : 'Tambah Produk'}
              </h2>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setProductFormOpen(false);
                    setEditingProductId(null);
                  }}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={savingProduct}
                  data-testid="btn-simpan-produk-mitra"
                >
                  Simpan Produk
                </Button>
              </div>
            </div>
            <Card className="p-5 sm:p-6 space-y-4">
              {prdError && <Alert variant="error">{prdError}</Alert>}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label="Nama Produk"
                  name="prdNama"
                  required
                  value={prdNama}
                  onChange={(e) => setPrdNama(e.target.value)}
                />
                <Input
                  label="SKU (Opsional)"
                  name="prdSku"
                  value={prdSku}
                  onChange={(e) => setPrdSku(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <Select
                  label="Spesialisasi"
                  name="prdSpesialisasi"
                  value={prdSpesialisasi}
                  onChange={(e) =>
                    setPrdSpesialisasi(e.target.value as MitraSpesialisasi)
                  }
                  options={MITRA_SPESIALISASI_OPTIONS.map((s) => ({
                    value: s.value,
                    label: s.label,
                  }))}
                />
                <Input
                  label="Sub-lini / Tipe (Opsional)"
                  name="prdKategori"
                  value={prdKategori}
                  onChange={(e) => setPrdKategori(e.target.value)}
                  placeholder="Contoh: Hardware / Software / Kemasan"
                />
                <Input
                  label="Satuan"
                  name="prdSatuan"
                  required
                  value={prdSatuan}
                  onChange={(e) => setPrdSatuan(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Minimum Order (Opsional)"
                  name="prdMinOrder"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={prdMinOrder}
                  onChange={(e) => setPrdMinOrder(e.target.value)}
                  placeholder="Contoh: 1"
                />
                <CurrencyInput
                  label="Harga Mitra / Modal (Rp)"
                  name="prdHargaPrincipal"
                  min={1}
                  required
                  value={prdHargaPrincipal}
                  onValueChange={handleChangeHargaPrincipal}
                />
                <CurrencyInput
                  label="Harga Jual Rekomendasi (Rp)"
                  name="prdHargaJual"
                  min={0}
                  value={prdHargaJual}
                  onValueChange={handleChangeHargaJual}
                />
                <Input
                  label="Margin (%)"
                  name="prdMarginPersen"
                  type="number"
                  step="0.1"
                  max={99.9}
                  inputMode="decimal"
                  value={prdMarginPersen}
                  onChange={(e) => handleChangeMarginPersen(e.target.value)}
                  placeholder="Contoh: 25"
                />
              </div>

              {previewProfitability && (
                <div
                  data-testid="product-profitability-preview"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${previewProfitability.dotClass}`}
                    />
                    <span className="text-[var(--warna-teks-sekunder)]">
                      Tolak Ukur Jual Kembali:
                    </span>
                    <span className={`font-semibold ${previewProfitability.textClass}`}>
                      {previewProfitability.label}
                    </span>
                  </div>
                  {previewProfitability.profitRp !== null &&
                    previewProfitability.marginPersen !== null && (
                      <div className="flex items-center gap-4 tabular-nums">
                        <span className="text-[var(--warna-teks-sekunder)]">
                          Untung:{' '}
                          <strong className="text-[var(--warna-teks-utama)]">
                            {formatRupiah(previewProfitability.profitRp)}
                          </strong>
                        </span>
                        <span className="text-[var(--warna-teks-sekunder)]">
                          Margin:{' '}
                          <strong className={previewProfitability.textClass}>
                            {String(previewProfitability.marginPersen).replace('.', ',')}%
                          </strong>
                        </span>
                      </div>
                    )}
                </div>
              )}

              <Input
                label="Garansi / SLA (Opsional)"
                name="prdGaransi"
                value={prdGaransi}
                onChange={(e) => setPrdGaransi(e.target.value)}
              />
              <div className="space-y-2" data-testid="prd-spek-list">
                <div className="flex items-center justify-between gap-2">
                  <span className="block text-xs font-normal text-[var(--warna-teks-muted)]">
                    Spesifikasi (Opsional)
                  </span>
                  <button
                    type="button"
                    aria-label="Tambah Baris"
                    title="Tambah Baris"
                    onClick={() => setPrdSpekItems((prev) => [...prev, ''])}
                    data-testid="btn-add-spek-row"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      <span className="hidden sm:inline">Tambah </span>Baris
                    </span>
                  </button>
                </div>
                <div className="space-y-2">
                  {prdSpekItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        name={`prdSpek_${idx}`}
                        value={item}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setPrdSpekItems((prev) =>
                            prev.map((row, rowIdx) =>
                              rowIdx === idx ? nextVal : row,
                            ),
                          );
                        }}
                        data-testid={`prd-spek-input-${idx}`}
                        placeholder={`Baris spesifikasi ${idx + 1}...`}
                        aria-label={`Spesifikasi baris ${idx + 1}`}
                        className="w-full min-h-10 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3.5 py-2 text-sm text-[var(--warna-teks-utama)] placeholder:text-[var(--warna-teks-muted)] transition-colors hover:border-[var(--warna-border-kuat)] focus:border-[var(--warna-aksen-emas)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPrdSpekItems((prev) => {
                            if (prev.length <= 1) return [''];
                            return prev.filter((_, rowIdx) => rowIdx !== idx);
                          });
                        }}
                        data-testid={`btn-remove-spek-row-${idx}`}
                        aria-label={`Hapus baris spesifikasi ${idx + 1}`}
                        title="Hapus baris"
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border)] text-[var(--warna-teks-muted)] transition-colors hover:border-[var(--warna-border-kuat)] hover:text-[var(--warna-error)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <Input
                label="Catatan Perubahan Harga (Opsional)"
                name="prdCatatanHarga"
                value={prdCatatanHarga}
                onChange={(e) => setPrdCatatanHarga(e.target.value)}
              />
            </Card>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
              Produk &amp; Harga Mitra
            </h2>
            {canWritePrincipal && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openAddProductForm}
                data-testid="btn-tambah-produk-mitra"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Produk</span>
              </Button>
            )}
          </div>
        )}

        {activePrincipal.produk.length === 0 ? (
          !productFormOpen && (
            <Card className="p-5 sm:p-6">
              <p className="text-xs text-[var(--warna-teks-muted)]">
                Belum ada produk terdaftar untuk mitra ini.
              </p>
            </Card>
          )
        ) : (
          <div
            className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
            data-testid="mitra-products-table"
          >
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="min-w-[240px] px-4 py-3 font-semibold">
                    Produk
                  </th>
                  <th className="w-24 px-4 py-3 text-right font-semibold whitespace-nowrap">
                    Min
                  </th>
                  <th className="w-36 px-4 py-3 text-right font-semibold whitespace-nowrap">
                    Harga Mitra
                  </th>
                  <th className="w-36 px-4 py-3 text-right font-semibold whitespace-nowrap">
                    Harga Jual
                  </th>
                  <th className="w-40 px-4 py-3 text-right font-semibold whitespace-nowrap">
                    Margin
                  </th>
                  {canWritePrincipal && (
                    <th className="w-14 px-3 py-3 text-center font-semibold whitespace-nowrap">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {activePrincipal.produk.map((prod, idx) => {
                  const prof = evaluateProductProfitability(
                    prod.hargaPrincipalRp,
                    prod.hargaJualRp,
                  );
                  const specLabel = getMitraSpesialisasiLabel(
                    resolveProductSpesialisasi(prod),
                  );
                  const isExpanded = expandedProductId === prod.id;
                  const specLines = prod.spesifikasi
                    .split(/\r?\n/)
                    .map((line) => line.trim())
                    .filter(Boolean);
                  return (
                    <Fragment key={prod.id}>
                      <tr
                        data-testid={`mitra-product-row-${idx}`}
                        onClick={() =>
                          setExpandedProductId((prev) =>
                            prev === prod.id ? null : prod.id,
                          )
                        }
                        className="border-b border-[var(--warna-border)] last:border-b-0 cursor-pointer transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
                      >
                        <td className="px-4 py-3 align-top">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedProductId((prev) =>
                                prev === prod.id ? null : prod.id,
                              );
                            }}
                            className="flex w-full items-start gap-2 text-left cursor-pointer"
                          >
                            <span className="mt-1 inline-flex shrink-0 text-[var(--warna-teks-sekunder)]">
                              {isExpanded ? (
                                <ChevronDown
                                  className="h-3.5 w-3.5 text-[var(--warna-teks-sekunder)]"
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                              ) : (
                                <ChevronRight
                                  className="h-3.5 w-3.5 text-[var(--warna-teks-sekunder)]"
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[11px] font-light text-[var(--warna-teks-sekunder)]">
                                {specLabel}
                              </p>
                              <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--warna-teks-utama)]">
                                {prod.namaProduk}
                              </p>
                            </div>
                          </button>
                        </td>
                        <td
                          data-testid={`mitra-product-min-order-${idx}`}
                          className="px-4 py-3 align-top text-right whitespace-nowrap"
                        >
                          {prod.minimumOrder && prod.minimumOrder > 0 ? (
                            <>
                              <p className="font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                                {prod.minimumOrder.toLocaleString('id-ID')}
                              </p>
                              {prod.satuan ? (
                                <p className="mt-0.5 text-[11px] font-light text-[var(--warna-teks-sekunder)]">
                                  {prod.satuan}
                                </p>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-[var(--warna-teks-muted)]">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top text-right font-medium tabular-nums whitespace-nowrap text-[var(--warna-teks-utama)]">
                          {formatRupiah(prod.hargaPrincipalRp)}
                        </td>
                        <td className="px-4 py-3 align-top text-right font-semibold tabular-nums whitespace-nowrap text-[var(--warna-teks-utama)]">
                          {prod.hargaJualRp > 0
                            ? formatRupiah(prod.hargaJualRp)
                            : '—'}
                        </td>
                        <td
                          data-testid={`mitra-product-margin-${idx}`}
                          className="px-4 py-3 align-top text-right whitespace-nowrap"
                        >
                          {prof.profitRp !== null && prof.marginPersen !== null ? (
                            <>
                              <p className="font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                                {formatRupiah(prof.profitRp)}
                              </p>
                              <p className="mt-0.5 text-[11px] font-light tabular-nums text-[var(--warna-teks-sekunder)]">
                                {String(prof.marginPersen).replace('.', ',')}%
                              </p>
                            </>
                          ) : (
                            <p className="text-[11px] font-light text-[var(--warna-teks-muted)]">
                              {prof.label}
                            </p>
                          )}
                        </td>
                        {canWritePrincipal && (
                          <td
                            className="px-3 py-2 align-top text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ActionMenu
                              ariaLabel={`Opsi produk ${prod.namaProduk}`}
                              items={[
                                {
                                  label: 'Edit',
                                  icon: Pencil,
                                  onClick: () => openEditProductForm(prod),
                                },
                                {
                                  label: 'Hapus',
                                  icon: Trash2,
                                  variant: 'danger',
                                  onClick: () => setDeletingProduct(prod),
                                },
                              ]}
                            />
                          </td>
                        )}
                      </tr>
                      {isExpanded && (
                        <tr
                          data-testid={`mitra-product-detail-${idx}`}
                          className="border-b border-[var(--warna-border)] last:border-b-0 bg-[var(--warna-latar)]/60"
                        >
                          <td
                            colSpan={canWritePrincipal ? 6 : 5}
                            className="py-4 px-10"
                          >
                            <div className="space-y-3">
                              <dl className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                                <div className="min-w-0">
                                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                                    SKU
                                  </dt>
                                  <dd className="mt-0.5 font-mono font-medium text-[var(--warna-teks-utama)]">
                                    {prod.sku || '—'}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                                    Spesialisasi
                                  </dt>
                                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                                    {specLabel}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                                    Sub Lini Produk
                                  </dt>
                                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                                    {prod.kategoriProduk || specLabel}
                                  </dd>
                                </div>
                                <div className="shrink-0 text-left">
                                  <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                                    Satuan
                                  </dt>
                                  <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                                    {prod.satuan || '—'}
                                  </dd>
                                </div>
                              </dl>

                              <div>
                                <p className="text-[11px] text-[var(--warna-teks-muted)]">
                                  Spesifikasi
                                </p>
                                {specLines.length > 0 ? (
                                  <ul
                                    data-testid={`mitra-product-specs-${idx}`}
                                    className="mt-1.5 list-disc space-y-1.5 pl-5 text-xs font-normal leading-relaxed text-[var(--warna-teks-utama)] marker:text-[var(--warna-teks-utama)]"
                                  >
                                    {specLines.map((line, lineIdx) => (
                                      <li key={lineIdx}>{line}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="mt-1 text-xs text-[var(--warna-teks-muted)]">
                                    Belum ada rincian spesifikasi.
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5. History */}
      <section className="space-y-3" data-testid="mitra-detail-history">
        {historyFormOpen && canWritePrincipal ? (
          <form
            onSubmit={handleSavePrincipalHistory}
            data-testid="form-history-mitra"
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                {editingHistoryId ? 'Edit History' : 'Tambah History'}
              </h2>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setHistoryFormOpen(false);
                    setEditingHistoryId(null);
                  }}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={savingHistory}
                  data-testid="btn-simpan-history-mitra"
                >
                  Simpan
                </Button>
              </div>
            </div>
            <Card className="p-5 sm:p-6 space-y-4">
              {hisError && <Alert variant="error">{hisError}</Alert>}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <DateInput
                  label="Tanggal"
                  name="hisTanggal"
                  value={hisTanggal}
                  onValueChange={setHisTanggal}
                />
                <Select
                  label="Kegiatan"
                  name="hisKategori"
                  value={hisKategori}
                  onChange={(e) =>
                    setHisKategori(e.target.value as PrincipalHistoryKategori)
                  }
                  options={PRINCIPAL_HISTORY_KATEGORI_OPTIONS.map((k) => ({
                    value: k.value,
                    label: k.label,
                  }))}
                />
                <Combobox
                  label="Produk Terkait (Opsional)"
                  name="hisProdukId"
                  value={hisProdukId}
                  onChange={(e) => setHisProdukId(e.target.value)}
                  options={produkTerkaitOptions}
                  placeholder="Pilih atau cari produk terkait..."
                  emptyMessage="Produk tidak ditemukan"
                />
              </div>
              <Textarea
                label="Keterangan"
                name="hisDetail"
                rows={2}
                required
                value={hisDetail}
                onChange={(e) => setHisDetail(e.target.value)}
                placeholder="Contoh: Negosiasi TOP 30 hari & diskon kuartal..."
              />
              <Textarea
                label="Respon"
                name="hisRespon"
                rows={2}
                value={hisRespon}
                onChange={(e) => setHisRespon(e.target.value)}
                placeholder="Contoh: Disetujui berlaku mulai PO berikutnya..."
              />
            </Card>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
              History
            </h2>
            {canWritePrincipal && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openAddPrincipalHistory}
                data-testid="btn-tambah-history-mitra"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>History</span>
              </Button>
            )}
          </div>
        )}

        {activePrincipal.riwayat.length === 0 ? (
          !historyFormOpen && (
            <Card className="p-5 sm:p-6">
              <p className="text-xs text-[var(--warna-teks-muted)]">
                Belum ada catatan history untuk mitra ini.
              </p>
            </Card>
          )
        ) : (
          <div
            className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
            data-testid="mitra-history-table"
          >
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="w-32 px-4 py-3 font-semibold whitespace-nowrap">
                    Tanggal
                  </th>
                  <th className="w-44 px-4 py-3 font-semibold whitespace-nowrap">
                    Kegiatan
                  </th>
                  <th className="min-w-[280px] px-4 py-3 font-semibold">
                    Keterangan
                  </th>
                  <th className="w-56 px-4 py-3 font-semibold">Respon</th>
                  {canWritePrincipal && (
                    <th className="w-14 px-3 py-3 text-center font-semibold whitespace-nowrap">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {activePrincipal.riwayat.map((item, rowIndex) => {
                  const dateIso = item.tanggal || item.createdAtIso;
                  const resolvedProdukNama =
                    (item.produkId
                      ? activePrincipal.produk.find((p) => p.id === item.produkId)
                          ?.namaProduk
                      : undefined) ?? item.produkNama;
                  return (
                    <tr
                      key={item.id}
                      data-testid={`mitra-history-row-${rowIndex}`}
                      className="border-b border-[var(--warna-border)] last:border-b-0 transition-colors hover:bg-[var(--warna-permukaan-sekunder)]/40"
                    >
                      <td className="px-4 py-3 align-top tabular-nums whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                        {formatTanggalSingkatWib(dateIso)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium whitespace-nowrap text-[var(--warna-teks-utama)]">
                          {getPrincipalHistoryKategoriLabel(item.kategori)}
                        </p>
                        {resolvedProdukNama && (
                          <p
                            data-produk-id={item.produkId ?? ''}
                            className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]"
                          >
                            {resolvedProdukNama}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-[var(--warna-teks-utama)] leading-relaxed break-words">
                        {item.detail}
                      </td>
                      <td className="px-4 py-3 align-top text-[var(--warna-teks-sekunder)] leading-relaxed break-words">
                        {item.respon || '—'}
                      </td>
                      {canWritePrincipal && (
                        <td className="px-3 py-2 align-top text-center">
                          <ActionMenu
                            ariaLabel={`Opsi riwayat ${getPrincipalHistoryKategoriLabel(item.kategori)}`}
                            items={[
                              {
                                label: 'Edit',
                                icon: Pencil,
                                onClick: () => openEditPrincipalHistory(item),
                              },
                              {
                                label: 'Hapus',
                                icon: Trash2,
                                variant: 'danger',
                                onClick: () =>
                                  setDeletingPrincipalHistory(item),
                              },
                            ]}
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

      <Modal
        open={Boolean(deletingProduct)}
        onClose={() => setDeletingProduct(null)}
        title="Hapus Produk?"
        description={
          deletingProduct
            ? `Produk "${deletingProduct.namaProduk}" akan dihapus dari katalog aktif dan dicatat di history.`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          onClick={handleConfirmDeleteProduct}
        >
          Ya, Hapus
        </Button>
      </Modal>

      <Modal
        open={Boolean(deletingPrincipalHistory)}
        onClose={() => setDeletingPrincipalHistory(null)}
        title="Hapus History?"
        description="Riwayat aktivitas yang dihapus tidak dapat dikembalikan."
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          data-testid="btn-confirm-delete-mitra-history"
          onClick={handleConfirmDeletePrincipalHistory}
        >
          Ya, Hapus
        </Button>
      </Modal>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Hapus Data Mitra?"
        description={`Anda akan menghapus "${activePrincipal.namaPrincipal}" beserta daftar produk dan riwayat terkaitnya.`}
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={deleting}
          onClick={handleConfirmDelete}
        >
          Ya, Hapus Permanen
        </Button>
      </Modal>
    </AdminLayout>
  );
}
