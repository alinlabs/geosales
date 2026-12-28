import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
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
  mergeGeoMarketingPins,
  resolveCityDefaultCoords,
} from '@/services/geomarketing-logic';
import {
  deleteLocalGeoMarketingPin,
  deleteLocalPrincipal,
  loadLocalDatabaseExtras,
  loadOrSeedGeoMarketingPins,
  loadOrSeedPrincipals,
  type LocalEntityExtras,
} from '@/services/local-portal-db';
import {
  computePrincipalProfitSummary,
  getPrincipalStatusMeta,
  getPrincipalTierLabel,
  resolvePrincipalKontakInfo,
} from '@/services/principal-logic';
import type {
  EntityHistoryNote,
  GeoMarketingPin,
  PrincipalRecord,
} from '@/types/blueprint';
import { KlienRouteMap } from '../../components/klien-route-map';
import { formatAlamatSingkat } from '../../lib/address-helpers';
import { sanitizeSafeWebsiteUrl } from '../../lib/database-detail-helpers';
import { GeoMitraDetailView } from './geo-mitra-detail-view';
import { MitraDeleteModals } from './mitra-delete-modals';
import { formatRupiah } from './mitra-detail-utils';
import { MitraHistorySection } from './mitra-history-section';
import { MitraProductForm } from './mitra-product-form';
import { MitraProductRow } from './mitra-product-row';
import { PrincipalInfoContent } from './principal-info-content';
import { useMitraDetailProfile } from './use-mitra-detail-profile';
import { useMitraProductHistory } from './use-mitra-product-history';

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

  const pf = useMitraDetailProfile({
    user,
    principal,
    geoMitraPin,
    rawLocalGeoPin,
    canWritePrincipal,
    canWriteCrm,
    setPrincipals,
    setSavedGeoPins,
    pushFeedback,
  });

  const ph = useMitraProductHistory({
    user,
    principal,
    geoMitraPin,
    rawLocalGeoPin,
    extras,
    setExtras,
    setSavedGeoPins,
    canWritePrincipal,
    canWriteCrm,
    saveUpdatedPrincipal: pf.saveUpdatedPrincipal,
    pushFeedback,
  });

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

  if (!principal && geoMitraPin) {
    return (
      <GeoMitraDetailView
        user={user}
        geoMitraPin={geoMitraPin}
        rawLocalGeoPin={rawLocalGeoPin}
        pinHistory={rawLocalGeoPin?.riwayat ?? extras.riwayat}
        canWriteCrm={canWriteCrm}
        showRouteMap={showRouteMap}
        onToggleRouteMap={() => setShowRouteMap((prev) => !prev)}
        deleteModalOpen={deleteModalOpen}
        setDeleteModalOpen={setDeleteModalOpen}
        deleting={deleting}
        onConfirmDelete={handleConfirmDelete}
        editingGeo={pf.editingGeo}
        setEditingGeo={pf.setEditingGeo}
        geoNama={pf.geoNama}
        setGeoNama={pf.setGeoNama}
        geoIndustri={pf.geoIndustri}
        setGeoIndustri={pf.setGeoIndustri}
        geoWeb={pf.geoWeb}
        setGeoWeb={pf.setGeoWeb}
        geoTelpon={pf.geoTelpon}
        setGeoTelpon={pf.setGeoTelpon}
        geoWaPerusahaan={pf.geoWaPerusahaan}
        setGeoWaPerusahaan={pf.setGeoWaPerusahaan}
        geoEmailPerusahaan={pf.geoEmailPerusahaan}
        setGeoEmailPerusahaan={pf.setGeoEmailPerusahaan}
        geoPicNama={pf.geoPicNama}
        setGeoPicNama={pf.setGeoPicNama}
        geoPicJabatan={pf.geoPicJabatan}
        setGeoPicJabatan={pf.setGeoPicJabatan}
        geoPicWhatsapp={pf.geoPicWhatsapp}
        setGeoPicWhatsapp={pf.setGeoPicWhatsapp}
        geoPicEmail={pf.geoPicEmail}
        setGeoPicEmail={pf.setGeoPicEmail}
        geoAlamatLengkap={pf.geoAlamatLengkap}
        setGeoAlamatLengkap={pf.setGeoAlamatLengkap}
        geoError={pf.geoError}
        savingGeo={pf.savingGeo}
        onSaveGeoMitraProfile={pf.handleSaveGeoMitraProfile}
        editingGeoDeskripsi={pf.editingGeoDeskripsi}
        setEditingGeoDeskripsi={pf.setEditingGeoDeskripsi}
        geoDeskripsi={pf.geoDeskripsi}
        setGeoDeskripsi={pf.setGeoDeskripsi}
        savingGeoDeskripsi={pf.savingGeoDeskripsi}
        onSaveGeoDeskripsi={pf.handleSaveGeoDeskripsi}
        historyFormOpen={ph.historyFormOpen}
        editingHistoryId={ph.editingHistoryId}
        hisTanggal={ph.hisTanggal}
        setHisTanggal={ph.setHisTanggal}
        hisKategoriText={ph.hisKategoriText}
        setHisKategoriText={ph.setHisKategoriText}
        hisDetail={ph.hisDetail}
        setHisDetail={ph.setHisDetail}
        hisRespon={ph.hisRespon}
        setHisRespon={ph.setHisRespon}
        hisError={ph.hisError}
        savingHistory={ph.savingHistory}
        onOpenAddGeoHistory={ph.openAddGeoHistory}
        onOpenEditGeoHistory={ph.openEditGeoHistory}
        onCancelHistoryForm={() => {
          ph.setHistoryFormOpen(false);
          ph.setEditingHistoryId(null);
        }}
        onSaveGeoMitraHistory={ph.handleSaveGeoMitraHistory}
        deletingGeoHistory={ph.deletingGeoHistory}
        setDeletingGeoHistory={ph.setDeletingGeoHistory}
        onConfirmDeleteGeoHistory={ph.handleConfirmDeleteGeoHistory}
      />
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
              onClick={() => pf.setEditingProfile((prev) => !prev)}
              aria-label={
                pf.editingProfile
                  ? 'Tutup edit informasi detail perusahaan'
                  : 'Edit informasi detail perusahaan'
              }
              title={
                pf.editingProfile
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

        <PrincipalInfoContent
          principal={activePrincipal}
          kontakInfo={kontakInfo}
          safeWebHref={safeWebHref}
          resolvedCoords={resolvedCoords}
          editingProfile={pf.editingProfile}
          profileError={pf.profileError}
          savingProfile={pf.savingProfile}
          showRouteMap={showRouteMap}
          pNama={pf.pNama}
          setPNama={pf.setPNama}
          pStatus={pf.pStatus}
          setPStatus={pf.setPStatus}
          pTier={pf.pTier}
          setPTier={pf.setPTier}
          pKategori={pf.pKategori}
          setPKategori={pf.setPKategori}
          pWeb={pf.pWeb}
          setPWeb={pf.setPWeb}
          pTelpon={pf.pTelpon}
          setPTelpon={pf.setPTelpon}
          pWaPerusahaan={pf.pWaPerusahaan}
          setPWaPerusahaan={pf.setPWaPerusahaan}
          pEmailPerusahaan={pf.pEmailPerusahaan}
          setPEmailPerusahaan={pf.setPEmailPerusahaan}
          pPicNama={pf.pPicNama}
          setPPicNama={pf.setPPicNama}
          pPicJabatan={pf.pPicJabatan}
          setPPicJabatan={pf.setPPicJabatan}
          pPicWhatsapp={pf.pPicWhatsapp}
          setPPicWhatsapp={pf.setPPicWhatsapp}
          pPicEmail={pf.pPicEmail}
          setPPicEmail={pf.setPPicEmail}
          pAlamatLengkap={pf.pAlamatLengkap}
          setPAlamatLengkap={pf.setPAlamatLengkap}
          onSaveProfile={pf.handleSaveProfile}
          onCancelEdit={() => pf.setEditingProfile(false)}
          onToggleRouteMap={() => setShowRouteMap((prev) => !prev)}
        />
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
                pf.setPDeskripsi(activePrincipal.catatanUmum ?? '');
                pf.setEditingDeskripsi((prev) => !prev);
              }}
              aria-label={
                pf.editingDeskripsi
                  ? 'Tutup edit deskripsi perusahaan'
                  : 'Edit deskripsi perusahaan'
              }
              title={
                pf.editingDeskripsi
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

        {pf.editingDeskripsi ? (
          <form onSubmit={pf.handleSaveDeskripsi} className="space-y-3">
            <Textarea
              label="Deskripsi Perusahaan"
              name="editCatatanUmum"
              rows={4}
              value={pf.pDeskripsi}
              onChange={(e) => pf.setPDeskripsi(e.target.value)}
              placeholder="Profil singkat mitra, kebijakan harga/TOP, minimum order, atau dukungan garansi..."
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="btn-batal-mitra-deskripsi"
                onClick={() => {
                  pf.setPDeskripsi(activePrincipal.catatanUmum ?? '');
                  pf.setEditingDeskripsi(false);
                }}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={pf.savingDeskripsi}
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
        {ph.productFormOpen && canWritePrincipal ? (
          <MitraProductForm
            editingProductId={ph.editingProductId}
            savingProduct={ph.savingProduct}
            prdError={ph.prdError}
            prdNama={ph.prdNama}
            setPrdNama={ph.setPrdNama}
            prdSku={ph.prdSku}
            setPrdSku={ph.setPrdSku}
            prdSpesialisasi={ph.prdSpesialisasi}
            setPrdSpesialisasi={ph.setPrdSpesialisasi}
            prdKategori={ph.prdKategori}
            setPrdKategori={ph.setPrdKategori}
            prdSatuan={ph.prdSatuan}
            setPrdSatuan={ph.setPrdSatuan}
            prdMinOrder={ph.prdMinOrder}
            setPrdMinOrder={ph.setPrdMinOrder}
            prdHargaPrincipal={ph.prdHargaPrincipal}
            onChangeHargaPrincipal={ph.handleChangeHargaPrincipal}
            prdHargaJual={ph.prdHargaJual}
            onChangeHargaJual={ph.handleChangeHargaJual}
            prdMarginPersen={ph.prdMarginPersen}
            onChangeMarginPersen={ph.handleChangeMarginPersen}
            previewProfitability={ph.previewProfitability}
            prdGaransi={ph.prdGaransi}
            setPrdGaransi={ph.setPrdGaransi}
            prdSpekItems={ph.prdSpekItems}
            setPrdSpekItems={ph.setPrdSpekItems}
            prdCatatanHarga={ph.prdCatatanHarga}
            setPrdCatatanHarga={ph.setPrdCatatanHarga}
            onSubmit={ph.handleSaveProduct}
            onCancel={() => {
              ph.setProductFormOpen(false);
              ph.setEditingProductId(null);
            }}
          />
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
                onClick={ph.openAddProductForm}
                data-testid="btn-tambah-produk-mitra"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Produk</span>
              </Button>
            )}
          </div>
        )}

        {activePrincipal.produk.length === 0 ? (
          !ph.productFormOpen && (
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
                {activePrincipal.produk.map((prod, idx) => (
                  <MitraProductRow
                    key={prod.id}
                    prod={prod}
                    idx={idx}
                    isExpanded={ph.expandedProductId === prod.id}
                    canWritePrincipal={canWritePrincipal}
                    onToggleExpand={(pid) =>
                      ph.setExpandedProductId((prev) =>
                        prev === pid ? null : pid,
                      )
                    }
                    onEdit={ph.openEditProductForm}
                    onRequestDelete={ph.setDeletingProduct}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5. History */}
      <MitraHistorySection
        principal={activePrincipal}
        canWritePrincipal={canWritePrincipal}
        historyFormOpen={ph.historyFormOpen}
        editingHistoryId={ph.editingHistoryId}
        savingHistory={ph.savingHistory}
        hisError={ph.hisError}
        hisTanggal={ph.hisTanggal}
        setHisTanggal={ph.setHisTanggal}
        hisKategori={ph.hisKategori}
        setHisKategori={ph.setHisKategori}
        hisProdukId={ph.hisProdukId}
        setHisProdukId={ph.setHisProdukId}
        produkTerkaitOptions={ph.produkTerkaitOptions}
        hisDetail={ph.hisDetail}
        setHisDetail={ph.setHisDetail}
        hisRespon={ph.hisRespon}
        setHisRespon={ph.setHisRespon}
        onOpenAdd={ph.openAddPrincipalHistory}
        onOpenEdit={ph.openEditPrincipalHistory}
        onCancelForm={() => {
          ph.setHistoryFormOpen(false);
          ph.setEditingHistoryId(null);
        }}
        onSubmit={ph.handleSavePrincipalHistory}
        onRequestDelete={ph.setDeletingPrincipalHistory}
      />

      <MitraDeleteModals
        principal={activePrincipal}
        deletingProduct={ph.deletingProduct}
        onCloseDeleteProduct={() => ph.setDeletingProduct(null)}
        onConfirmDeleteProduct={ph.handleConfirmDeleteProduct}
        deletingPrincipalHistory={ph.deletingPrincipalHistory}
        onCloseDeleteHistory={() => ph.setDeletingPrincipalHistory(null)}
        onConfirmDeleteHistory={ph.handleConfirmDeletePrincipalHistory}
        deleteModalOpen={deleteModalOpen}
        onCloseDeleteMitra={() => setDeleteModalOpen(false)}
        deleting={deleting}
        onConfirmDeleteMitra={handleConfirmDelete}
      />
    </AdminLayout>
  );
}
