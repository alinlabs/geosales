import type { FormEvent } from 'react';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  ActionMenu,
  AdminLayout,
  Alert,
  Button,
  Card,
  DateInput,
  Input,
  Modal,
  PhoneInput,
  Textarea,
} from '@/components';
import { formatIndonesiaPhoneWithCode } from '@/lib/utilitas/number-input';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import { resolveKlienPicInfo } from '@/services/geomarketing-logic';
import type { AdminUserPublic } from '@/lib/keamanan/admin-permissions';
import type {
  AlamatHirarki,
  EntityHistoryNote,
  GeoMarketingPin,
} from '@/types/blueprint';
import { HierarchicalAddressDisplay } from '../../components/hierarchical-address-display';
import { HierarchicalAddressFields } from '../../components/hierarchical-address-fields';
import { KlienRouteMap } from '../../components/klien-route-map';
import {
  formatWebsiteDomain,
  sanitizeSafeWebsiteUrl,
} from '../../lib/database-detail-helpers';

export interface GeoMitraDetailViewProps {
  user: AdminUserPublic;
  geoMitraPin: GeoMarketingPin;
  rawLocalGeoPin: GeoMarketingPin | null;
  pinHistory: EntityHistoryNote[];
  canWriteCrm: boolean;
  showRouteMap: boolean;
  onToggleRouteMap: () => void;
  deleteModalOpen: boolean;
  setDeleteModalOpen: (open: boolean) => void;
  deleting: boolean;
  onConfirmDelete: () => void;
  editingGeo: boolean;
  setEditingGeo: (updater: (prev: boolean) => boolean) => void;
  geoNama: string;
  setGeoNama: (v: string) => void;
  geoIndustri: string;
  setGeoIndustri: (v: string) => void;
  geoWeb: string;
  setGeoWeb: (v: string) => void;
  geoTelpon: string;
  setGeoTelpon: (v: string) => void;
  geoWaPerusahaan: string;
  setGeoWaPerusahaan: (v: string) => void;
  geoEmailPerusahaan: string;
  setGeoEmailPerusahaan: (v: string) => void;
  geoPicNama: string;
  setGeoPicNama: (v: string) => void;
  geoPicJabatan: string;
  setGeoPicJabatan: (v: string) => void;
  geoPicWhatsapp: string;
  setGeoPicWhatsapp: (v: string) => void;
  geoPicEmail: string;
  setGeoPicEmail: (v: string) => void;
  geoAlamatLengkap: AlamatHirarki;
  setGeoAlamatLengkap: (v: AlamatHirarki) => void;
  geoError: string | null;
  savingGeo: boolean;
  onSaveGeoMitraProfile: (event: FormEvent) => void;
  editingGeoDeskripsi: boolean;
  setEditingGeoDeskripsi: (open: boolean) => void;
  geoDeskripsi: string;
  setGeoDeskripsi: (v: string) => void;
  savingGeoDeskripsi: boolean;
  onSaveGeoDeskripsi: (event: FormEvent) => void;
  historyFormOpen: boolean;
  editingHistoryId: string | null;
  hisTanggal: string;
  setHisTanggal: (v: string) => void;
  hisKategoriText: string;
  setHisKategoriText: (v: string) => void;
  hisDetail: string;
  setHisDetail: (v: string) => void;
  hisRespon: string;
  setHisRespon: (v: string) => void;
  hisError: string | null;
  savingHistory: boolean;
  onOpenAddGeoHistory: () => void;
  onOpenEditGeoHistory: (entry: EntityHistoryNote) => void;
  onCancelHistoryForm: () => void;
  onSaveGeoMitraHistory: (event: FormEvent) => void;
  deletingGeoHistory: EntityHistoryNote | null;
  setDeletingGeoHistory: (entry: EntityHistoryNote | null) => void;
  onConfirmDeleteGeoHistory: () => void;
}

export function GeoMitraDetailView({
  user,
  geoMitraPin,
  rawLocalGeoPin,
  pinHistory,
  canWriteCrm,
  showRouteMap,
  onToggleRouteMap,
  deleteModalOpen,
  setDeleteModalOpen,
  deleting,
  onConfirmDelete,
  editingGeo,
  setEditingGeo,
  geoNama,
  setGeoNama,
  geoIndustri,
  setGeoIndustri,
  geoWeb,
  setGeoWeb,
  geoTelpon,
  setGeoTelpon,
  geoWaPerusahaan,
  setGeoWaPerusahaan,
  geoEmailPerusahaan,
  setGeoEmailPerusahaan,
  geoPicNama,
  setGeoPicNama,
  geoPicJabatan,
  setGeoPicJabatan,
  geoPicWhatsapp,
  setGeoPicWhatsapp,
  geoPicEmail,
  setGeoPicEmail,
  geoAlamatLengkap,
  setGeoAlamatLengkap,
  geoError,
  savingGeo,
  onSaveGeoMitraProfile,
  editingGeoDeskripsi,
  setEditingGeoDeskripsi,
  geoDeskripsi,
  setGeoDeskripsi,
  savingGeoDeskripsi,
  onSaveGeoDeskripsi,
  historyFormOpen,
  editingHistoryId,
  hisTanggal,
  setHisTanggal,
  hisKategoriText,
  setHisKategoriText,
  hisDetail,
  setHisDetail,
  hisRespon,
  setHisRespon,
  hisError,
  savingHistory,
  onOpenAddGeoHistory,
  onOpenEditGeoHistory,
  onCancelHistoryForm,
  onSaveGeoMitraHistory,
  deletingGeoHistory,
  setDeletingGeoHistory,
  onConfirmDeleteGeoHistory,
}: GeoMitraDetailViewProps) {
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
          <form onSubmit={onSaveGeoMitraProfile} className="space-y-4">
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
                onClick={() => setEditingGeo(() => false)}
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
                  onClick={onToggleRouteMap}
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
                setGeoDeskripsi(geoMitraPin.catatanLapangan ?? '');
                setEditingGeoDeskripsi(!editingGeoDeskripsi);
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
          <form onSubmit={onSaveGeoDeskripsi} className="space-y-3">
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
          <form onSubmit={onSaveGeoMitraHistory} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                {editingHistoryId ? 'Edit History' : 'Tambah History'}
              </h2>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onCancelHistoryForm}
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
                onClick={onOpenAddGeoHistory}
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
                                onClick: () => onOpenEditGeoHistory(item),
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
          onClick={onConfirmDeleteGeoHistory}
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
          onClick={onConfirmDelete}
        >
          Ya, Hapus
        </Button>
      </Modal>
    </AdminLayout>
  );
}
