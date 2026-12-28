import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Pencil, Trash2 } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
  Modal,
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
import { listCrmForAdmin } from '@/services/blueprint-portal-store';
import {
  cleanKlienPicInfo,
  cleanKontakSaluran,
  formatPicSummary,
  mergeGeoMarketingPins,
  resolveKlienPicInfo,
} from '@/services/geomarketing-logic';
import {
  deleteLocalGeoMarketingPin,
  loadOrSeedGeoMarketingPins,
  loadOrSeedPelanggan,
  saveLocalGeoMarketingPin,
  saveLocalPelanggan,
} from '@/services/local-portal-db';
import {
  PELANGGAN_PROJECT_COLUMNS,
  deletePelangganProjectHistoryLog,
  findMatchingPelangganRecord,
  getPelangganStatusLabel,
  updatePelangganCompetitorInfo,
  updatePelangganProjectHistoryLog,
  updatePelangganProjectProgress,
} from '@/services/pelanggan-logic';
import type {
  AlamatHirarki,
  GeoMarketingPin,
  KlienKategori,
  PelangganHistoryKegiatan,
  PelangganProjectKey,
  PelangganProjectStatus,
  PelangganRecord,
} from '@/types/blueprint';
import { KlienRouteMap } from '../../components/klien-route-map';
import { KlienServicesSection } from '../../components/klien-services-section';
import {
  EMPTY_ALAMAT_HIRARKI,
  formatAlamatSingkat,
  formatKotaProvinsiSummary,
  validateAlamatHirarki,
} from '../../lib/address-helpers';
import { sanitizeSafeWebsiteUrl } from '../../lib/database-detail-helpers';
import {
  getKlienKategoriMeta,
  normalizeKlienKategori,
} from '../../lib/klien-kategori';
import { KlienInfoContent } from './klien-info-content';
import { buildBaseCustomerFromPin } from './klien-detail-helpers';
import { KlienStatCards } from './klien-stat-cards';

export function meta() {
  return adminNoIndexMeta('Detail Klien — Database');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'crm:read_own');
  const canWriteCrm = canPerformAdminAction(session.user, 'crm:write');
  const crmRes = listCrmForAdmin(session, {});

  return {
    user: session.user,
    canWriteCrm,
    crmRecords: crmRes.ok ? crmRes.items : [],
    initialGeoPins: [] as GeoMarketingPin[],
    initialPelangganSeed: [] as PelangganRecord[],
  };
}

export default function AdminDatabaseKlienDetailPage({
  loaderData,
}: Route.ComponentProps) {
  const {
    user,
    canWriteCrm,
    crmRecords,
    initialGeoPins,
    initialPelangganSeed,
  } = loaderData;
  const { id } = useParams();
  const navigate = useNavigate();

  const [savedGeoPins, setSavedGeoPins] = useState<GeoMarketingPin[]>([
    ...initialGeoPins,
  ]);
  const [pelangganRecords, setPelangganRecords] = useState<PelangganRecord[]>([
    ...initialPelangganSeed,
  ]);
  const [loaded, setLoaded] = useState(false);

  const { pushFeedback } = useToast();
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit state for local geomarketing pin
  const [editing, setEditing] = useState(false);
  const [editNama, setEditNama] = useState('');
  const [editKategori, setEditKategori] = useState<KlienKategori>('lead');
  const [editIndustri, setEditIndustri] = useState('');
  const [editAlamatLengkap, setEditAlamatLengkap] = useState<AlamatHirarki>({
    ...EMPTY_ALAMAT_HIRARKI,
  });
  const [editWeb, setEditWeb] = useState('');
  const [editTelpon, setEditTelpon] = useState('');
  const [editWaPerusahaan, setEditWaPerusahaan] = useState('');
  const [editEmailPerusahaan, setEditEmailPerusahaan] = useState('');
  const [editPicNama, setEditPicNama] = useState('');
  const [editPicJabatan, setEditPicJabatan] = useState('');
  const [editPicWhatsapp, setEditPicWhatsapp] = useState('');
  const [editPicEmail, setEditPicEmail] = useState('');
  const [editNilai, setEditNilai] = useState('');
  const [editDeskripsi, setEditDeskripsi] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editingDeskripsi, setEditingDeskripsi] = useState(false);
  const [savingDeskripsi, setSavingDeskripsi] = useState(false);
  const [showRouteMap, setShowRouteMap] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOrSeedGeoMarketingPins(),
      loadOrSeedPelanggan(),
    ]).then(([pins, customers]) => {
      if (!active) return;
      setSavedGeoPins(pins);
      setPelangganRecords(customers);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [initialGeoPins, initialPelangganSeed]);

  useSqlRealtimeSubscription(['klien', 'layanan_pelanggan'], (modul) => {
    if (modul === 'klien') {
      const snap = d1RealtimeCache.getCachedSnapshot('klien');
      if (snap) setSavedGeoPins(snap);
    } else if (modul === 'layanan_pelanggan') {
      const snap = d1RealtimeCache.getCachedSnapshot('layanan_pelanggan');
      if (snap) setPelangganRecords(snap);
    }
  });

  const allPins = useMemo(
    () => mergeGeoMarketingPins({ savedPins: savedGeoPins, crmRecords }),
    [savedGeoPins, crmRecords],
  );

  const pin = useMemo(
    () => allPins.find((p) => p.id === id) ?? null,
    [allPins, id],
  );

  const rawLocalPin = useMemo(
    () => savedGeoPins.find((p) => p.id === id) ?? null,
    [savedGeoPins, id],
  );

  const matchedCustomer = useMemo(
    () =>
      pin
        ? findMatchingPelangganRecord(pelangganRecords, pin.namaLokasi)
        : null,
    [pelangganRecords, pin],
  );

  useEffect(() => {
    if (!pin) return;
    setEditNama(pin.namaLokasi);
    setEditKategori(normalizeKlienKategori(pin.kategori));
    setEditIndustri(pin.industri);
    setEditAlamatLengkap(
      pin.alamatLengkap
        ? { ...EMPTY_ALAMAT_HIRARKI, ...pin.alamatLengkap }
        : {
            ...EMPTY_ALAMAT_HIRARKI,
            kotaKab: pin.kotaProvinsi,
            detailJalan: pin.alamatSingkat,
          },
    );
    setEditWeb(pin.kontakPerusahaan?.website ?? '');
    setEditTelpon(pin.kontakPerusahaan?.telepon ?? '');
    setEditWaPerusahaan(pin.kontakPerusahaan?.whatsapp ?? '');
    setEditEmailPerusahaan(pin.kontakPerusahaan?.email ?? '');
    const initialPic = resolveKlienPicInfo(pin.pic, pin.kontakPic);
    setEditPicNama(initialPic.nama);
    setEditPicJabatan(initialPic.jabatan);
    setEditPicWhatsapp(initialPic.whatsapp);
    setEditPicEmail(initialPic.email);
    setEditNilai(
      pin.estimasiNilaiJutaRp > 0 ? String(pin.estimasiNilaiJutaRp) : '',
    );
    setEditDeskripsi(pin.catatanLapangan ?? '');
    setEditError(null);
  }, [pin]);

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!rawLocalPin || !canWriteCrm || savingEdit) return;
    const alamatCheck = validateAlamatHirarki(editAlamatLengkap);
    if (!alamatCheck.ok) {
      setEditError(alamatCheck.message);
      return;
    }
    setEditError(null);
    setSavingEdit(true);
    const cleanedKontak = cleanKontakSaluran({
      website: editWeb,
      telepon: editTelpon,
      whatsapp: editWaPerusahaan,
      email: editEmailPerusahaan,
    });
    const cleanedPic = cleanKlienPicInfo({
      nama: editPicNama,
      jabatan: editPicJabatan,
      whatsapp: editPicWhatsapp,
      email: editPicEmail,
    });
    const {
      kontakPerusahaan: _prevKontak,
      pic: _prevPic,
      ...restRawPin
    } = rawLocalPin;
    const updated: GeoMarketingPin = {
      ...restRawPin,
      namaLokasi: editNama.trim() || rawLocalPin.namaLokasi,
      kategori: editKategori,
      industri: editIndustri.trim() || rawLocalPin.industri,
      kotaProvinsi: formatKotaProvinsiSummary(
        alamatCheck.value,
        rawLocalPin.kotaProvinsi,
      ),
      alamatSingkat: formatAlamatSingkat(alamatCheck.value),
      alamatLengkap: alamatCheck.value,
      kontakPic: formatPicSummary(cleanedPic, ''),
      ...(cleanedKontak ? { kontakPerusahaan: cleanedKontak } : {}),
      ...(cleanedPic ? { pic: cleanedPic } : {}),
      estimasiNilaiJutaRp: Math.max(0, Number(editNilai) || 0),
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocalGeoMarketingPin(updated);
    setSavedGeoPins((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSavingEdit(false);
    setEditing(false);
    pushFeedback({
      ok: true,
      mediaKind: 'update',
      message: `Informasi klien "${updated.namaLokasi}" berhasil diperbarui.`,
    });
  }

  async function handleSaveDeskripsi(event: FormEvent) {
    event.preventDefault();
    if (!rawLocalPin || !canWriteCrm || savingDeskripsi) return;
    setSavingDeskripsi(true);
    const updated: GeoMarketingPin = {
      ...rawLocalPin,
      catatanLapangan: editDeskripsi.trim(),
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocalGeoMarketingPin(updated);
    setSavedGeoPins((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSavingDeskripsi(false);
    setEditingDeskripsi(false);
    pushFeedback({
      ok: true,
      mediaKind: 'update',
      message: `Deskripsi perusahaan "${updated.namaLokasi}" berhasil diperbarui.`,
    });
  }

  function ensureBaseCustomer():
    | { ok: true; record: PelangganRecord }
    | { ok: false; message: string } {
    return buildBaseCustomerFromPin(pin, matchedCustomer, user.nama);
  }

  async function persistPelangganRecord(record: PelangganRecord) {
    await saveLocalPelanggan(record);
    setPelangganRecords((prev) => {
      const exists = prev.some((item) => item.id === record.id);
      return exists
        ? prev.map((item) => (item.id === record.id ? record : item))
        : [record, ...prev];
    });
  }

  async function handleSaveCompetitor(payload: {
    projectKey: PelangganProjectKey;
    namaProduk: string;
    provider: string;
    lamaKontrak: string;
    estHargaRp?: number;
  }): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!pin || !canWriteCrm) {
      return {
        ok: false,
        message: 'Anda tidak memiliki izin memperbarui informasi pengguna.',
      };
    }

    const baseRes = ensureBaseCustomer();
    if (!baseRes.ok) return baseRes;

    const updatedRes = updatePelangganCompetitorInfo(baseRes.record, {
      projectKey: payload.projectKey,
      namaProduk: payload.namaProduk,
      provider: payload.provider,
      lamaKontrak: payload.lamaKontrak,
      estHargaRp: payload.estHargaRp,
      updatedByNama: user.nama,
    });
    if (!updatedRes.ok) return updatedRes;

    await persistPelangganRecord(updatedRes.record);
    const colLabel =
      PELANGGAN_PROJECT_COLUMNS.find((c) => c.key === payload.projectKey)
        ?.label ?? payload.projectKey;
    pushFeedback({
      ok: true,
      mediaKind: 'update',
      message: `Informasi pengguna ${colLabel} berhasil disimpan.`,
    });
    return { ok: true };
  }

  async function handleSaveService(payload: {
    projectKey: PelangganProjectKey;
    kegiatan: PelangganHistoryKegiatan;
    status: PelangganProjectStatus;
    detailProgress: string;
    tanggalPenawaran?: string;
    respon?: string;
    estimasiNilaiRp?: number;
  }): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!pin || !canWriteCrm) {
      return {
        ok: false,
        message: 'Anda tidak memiliki izin memperbarui riwayat layanan.',
      };
    }

    const baseRes = ensureBaseCustomer();
    if (!baseRes.ok) return baseRes;

    const updatedRes = updatePelangganProjectProgress(baseRes.record, {
      projectKey: payload.projectKey,
      kegiatan: payload.kegiatan,
      status: payload.status,
      detailProgress: payload.detailProgress,
      tanggalPenawaran: payload.tanggalPenawaran,
      respon: payload.respon,
      estimasiNilaiRp: payload.estimasiNilaiRp,
      updatedByNama: user.nama,
    });
    if (!updatedRes.ok) return updatedRes;

    await persistPelangganRecord(updatedRes.record);

    const colLabel =
      PELANGGAN_PROJECT_COLUMNS.find((c) => c.key === payload.projectKey)
        ?.label ?? payload.projectKey;
    pushFeedback({
      ok: true,
      mediaKind: 'create',
      message: `History ${colLabel} ditambahkan (${getPelangganStatusLabel(payload.status)}).`,
    });
    return { ok: true };
  }

  async function handleUpdateHistory(payload: {
    projectKey: PelangganProjectKey;
    logId: string;
    kegiatan: PelangganHistoryKegiatan;
    status: PelangganProjectStatus;
    detailProgress: string;
    tanggalPenawaran?: string;
    respon?: string;
  }): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!pin || !canWriteCrm || !matchedCustomer) {
      return {
        ok: false,
        message: 'Anda tidak memiliki izin mengubah history.',
      };
    }

    const updatedRes = updatePelangganProjectHistoryLog(matchedCustomer, {
      projectKey: payload.projectKey,
      logId: payload.logId,
      kegiatan: payload.kegiatan,
      status: payload.status,
      detailProgress: payload.detailProgress,
      tanggalPenawaran: payload.tanggalPenawaran,
      respon: payload.respon,
      updatedByNama: user.nama,
    });
    if (!updatedRes.ok) return updatedRes;

    await persistPelangganRecord(updatedRes.record);
    const colLabel =
      PELANGGAN_PROJECT_COLUMNS.find((c) => c.key === payload.projectKey)
        ?.label ?? payload.projectKey;
    pushFeedback({
      ok: true,
      mediaKind: 'update',
      message: `History ${colLabel} berhasil diperbarui.`,
    });
    return { ok: true };
  }

  async function handleDeleteHistory(payload: {
    projectKey: PelangganProjectKey;
    logId: string;
  }): Promise<{ ok: true } | { ok: false; message: string }> {
    if (!pin || !canWriteCrm || !matchedCustomer) {
      return {
        ok: false,
        message: 'Anda tidak memiliki izin menghapus history penawaran.',
      };
    }

    const updatedRes = deletePelangganProjectHistoryLog(matchedCustomer, {
      projectKey: payload.projectKey,
      logId: payload.logId,
      updatedByNama: user.nama,
    });
    if (!updatedRes.ok) return updatedRes;

    await persistPelangganRecord(updatedRes.record);
    const colLabel =
      PELANGGAN_PROJECT_COLUMNS.find((c) => c.key === payload.projectKey)
        ?.label ?? payload.projectKey;
    pushFeedback({
      ok: true,
      mediaKind: 'delete',
      message: `History penawaran ${colLabel} berhasil dihapus.`,
    });
    return { ok: true };
  }

  async function handleConfirmDelete() {
    if (!rawLocalPin || deleting) return;
    setDeleting(true);
    await deleteLocalGeoMarketingPin(rawLocalPin.id);
    navigate('/admin/database?tab=klien', {
      replace: true,
      state: {
        feedback: {
          ok: true,
          mediaKind: 'delete',
          message: `Data klien "${rawLocalPin.namaLokasi}" telah dihapus.`,
        },
      },
    });
  }

  if (!pin && loaded) {
    return (
      <AdminLayout
        user={user}
        fullWidth
        backHref="/admin/database?tab=klien"
        backLabel="Kembali ke Database"
        title="Data Klien Tidak Ditemukan"
      >
        <Card className="p-8 text-center space-y-4">
          <p className="text-sm text-[var(--warna-teks-sekunder)]">
            Data klien yang Anda cari tidak ditemukan atau sudah dihapus.
          </p>
          <Link
            to="/admin/database?tab=klien"
            className={buttonVariants({ variant: 'primary', size: 'sm' })}
          >
            Kembali ke Database Klien
          </Link>
        </Card>
      </AdminLayout>
    );
  }

  if (!pin) {
    return (
      <AdminLayout
        user={user}
        fullWidth
        backHref="/admin/database?tab=klien"
        backLabel="Kembali ke Database"
        title="Memuat Detail Klien..."
      >
        <div className="flex min-h-[280px] flex-1 items-center justify-center">
          <BrandLazyLoader mode="block" size="md" label="Memuat data klien..." />
        </div>
      </AdminLayout>
    );
  }

  const resolvedPic = resolveKlienPicInfo(pin.pic, pin.kontakPic);
  const safeWebHref = sanitizeSafeWebsiteUrl(pin.kontakPerusahaan?.website);
  const kategoriDisplay =
    pin.kategori === 'mitra_strategis'
      ? {
          label: 'Mitra Strategis',
          dotClass: 'bg-sky-500 dark:bg-sky-400',
        }
      : getKlienKategoriMeta(pin.kategori);

  return (
    <AdminLayout
      user={user}
      fullWidth
      backHref="/admin/database?tab=klien"
      backLabel="Kembali ke Database"
      title={pin.namaLokasi}
      subtitle={pin.industri}
      actions={
        canWriteCrm && rawLocalPin ? (
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            aria-label="Hapus klien"
            title="Hapus klien"
            data-testid="btn-hapus-klien"
            className="inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border-kuat)] bg-transparent p-0 text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-error)] hover:bg-[var(--warna-error-bg)] hover:text-[var(--warna-error)] cursor-pointer"
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        ) : undefined
      }
    >
      <KlienStatCards pin={pin} kategoriDisplay={kategoriDisplay} />

      {/* Informasi Detail Klien */}
      <Card
        className="p-5 sm:p-6 space-y-5"
        data-testid="klien-detail-info"
        data-loaded={loaded ? 'true' : 'false'}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
            Informasi Detail Perusahaan
          </h2>
          {canWriteCrm && rawLocalPin && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              aria-label={
                editing
                  ? 'Tutup edit informasi detail perusahaan'
                  : 'Edit informasi detail perusahaan'
              }
              title={
                editing
                  ? 'Tutup edit informasi detail perusahaan'
                  : 'Edit informasi detail perusahaan'
              }
              data-testid="btn-edit-klien-info"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <KlienInfoContent
          pin={pin}
          editing={editing}
          canWriteCrm={canWriteCrm}
          hasRawLocalPin={Boolean(rawLocalPin)}
          editError={editError}
          editNama={editNama}
          setEditNama={setEditNama}
          editKategori={editKategori}
          setEditKategori={setEditKategori}
          editIndustri={editIndustri}
          setEditIndustri={setEditIndustri}
          editNilai={editNilai}
          setEditNilai={setEditNilai}
          editWeb={editWeb}
          setEditWeb={setEditWeb}
          editTelpon={editTelpon}
          setEditTelpon={setEditTelpon}
          editWaPerusahaan={editWaPerusahaan}
          setEditWaPerusahaan={setEditWaPerusahaan}
          editEmailPerusahaan={editEmailPerusahaan}
          setEditEmailPerusahaan={setEditEmailPerusahaan}
          editPicNama={editPicNama}
          setEditPicNama={setEditPicNama}
          editPicJabatan={editPicJabatan}
          setEditPicJabatan={setEditPicJabatan}
          editPicWhatsapp={editPicWhatsapp}
          setEditPicWhatsapp={setEditPicWhatsapp}
          editPicEmail={editPicEmail}
          setEditPicEmail={setEditPicEmail}
          editAlamatLengkap={editAlamatLengkap}
          setEditAlamatLengkap={setEditAlamatLengkap}
          savingEdit={savingEdit}
          onCancelEdit={() => setEditing(false)}
          onSaveEdit={handleSaveEdit}
          safeWebHref={safeWebHref}
          resolvedPic={resolvedPic}
          showRouteMap={showRouteMap}
          onToggleRouteMap={() => setShowRouteMap((prev) => !prev)}
        />
      </Card>

      {/* Peta Rute Inline (muncul saat tombol Lihat Lokasi diklik) */}
      {showRouteMap && (
        <KlienRouteMap
          destinationName={pin.namaLokasi}
          destinationAddress={pin.alamatSingkat || pin.kotaProvinsi}
          latitude={pin.latitude}
          longitude={pin.longitude}
        />
      )}

      {/* Deskripsi Perusahaan (full width di bawah Informasi Detail Perusahaan) */}
      <Card
        className="w-full p-5 sm:p-6 space-y-3"
        data-testid="klien-deskripsi-section"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
            Deskripsi Perusahaan
          </h2>
          {canWriteCrm && rawLocalPin && (
            <button
              type="button"
              onClick={() => {
                if (editingDeskripsi) {
                  setEditDeskripsi(pin.catatanLapangan ?? '');
                  setEditingDeskripsi(false);
                } else {
                  setEditDeskripsi(pin.catatanLapangan ?? '');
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
              data-testid="btn-edit-klien-deskripsi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {editingDeskripsi && rawLocalPin ? (
          <form onSubmit={handleSaveDeskripsi} className="space-y-3">
            <Textarea
              label="Deskripsi Perusahaan"
              name="editDeskripsi"
              rows={4}
              value={editDeskripsi}
              onChange={(e) => setEditDeskripsi(e.target.value)}
              placeholder="Tuliskan deskripsi singkat profil, fokus bisnis, atau informasi penting perusahaan..."
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="btn-batal-klien-deskripsi"
                onClick={() => {
                  setEditDeskripsi(pin.catatanLapangan ?? '');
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
                data-testid="btn-simpan-klien-deskripsi"
              >
                Simpan
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)] whitespace-pre-line">
            {pin.catatanLapangan?.trim()
              ? pin.catatanLapangan
              : 'Belum ada deskripsi perusahaan.'}
          </p>
        )}
      </Card>

      {/* Tab Layanan — Informasi Pengguna & History Penawaran */}
      <KlienServicesSection
        customerName={pin.namaLokasi}
        customer={matchedCustomer}
        canWrite={canWriteCrm}
        onSaveCompetitor={handleSaveCompetitor}
        onSaveService={handleSaveService}
        onUpdateHistory={handleUpdateHistory}
        onDeleteHistory={handleDeleteHistory}
      />

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Hapus Data Klien?"
        description={`Apakah Anda yakin ingin menghapus "${pin.namaLokasi}" dari peta dan database klien?`}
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
