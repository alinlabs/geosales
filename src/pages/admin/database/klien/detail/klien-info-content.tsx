import { type FormEvent } from 'react';
import { MapPin } from 'lucide-react';
import {
  Alert,
  Button,
  CurrencyInput,
  Input,
  PhoneInput,
  Select,
} from '@/components';
import { formatIndonesiaPhoneWithCode } from '@/lib/utilitas/number-input';
import type { AlamatHirarki, GeoMarketingPin, KlienKategori } from '@/types/blueprint';
import { HierarchicalAddressDisplay } from '../../components/hierarchical-address-display';
import { HierarchicalAddressFields } from '../../components/hierarchical-address-fields';
import { formatWebsiteDomain } from '../../lib/database-detail-helpers';
import { KLIEN_KATEGORI_LIST } from '../../lib/klien-kategori';

export interface KlienInfoContentProps {
  pin: GeoMarketingPin;
  editing: boolean;
  canWriteCrm: boolean;
  hasRawLocalPin: boolean;
  editError: string | null;
  editNama: string;
  setEditNama: (v: string) => void;
  editKategori: KlienKategori;
  setEditKategori: (v: KlienKategori) => void;
  editIndustri: string;
  setEditIndustri: (v: string) => void;
  editNilai: string;
  setEditNilai: (v: string) => void;
  editWeb: string;
  setEditWeb: (v: string) => void;
  editTelpon: string;
  setEditTelpon: (v: string) => void;
  editWaPerusahaan: string;
  setEditWaPerusahaan: (v: string) => void;
  editEmailPerusahaan: string;
  setEditEmailPerusahaan: (v: string) => void;
  editPicNama: string;
  setEditPicNama: (v: string) => void;
  editPicJabatan: string;
  setEditPicJabatan: (v: string) => void;
  editPicWhatsapp: string;
  setEditPicWhatsapp: (v: string) => void;
  editPicEmail: string;
  setEditPicEmail: (v: string) => void;
  editAlamatLengkap: AlamatHirarki;
  setEditAlamatLengkap: (v: AlamatHirarki) => void;
  savingEdit: boolean;
  onCancelEdit: () => void;
  onSaveEdit: (event: FormEvent) => void;
  safeWebHref: string | null;
  resolvedPic: { nama: string; jabatan: string; whatsapp: string; email: string };
  showRouteMap: boolean;
  onToggleRouteMap: () => void;
}

export function KlienInfoContent({
  pin,
  editing,
  canWriteCrm,
  hasRawLocalPin,
  editError,
  editNama,
  setEditNama,
  editKategori,
  setEditKategori,
  editIndustri,
  setEditIndustri,
  editNilai,
  setEditNilai,
  editWeb,
  setEditWeb,
  editTelpon,
  setEditTelpon,
  editWaPerusahaan,
  setEditWaPerusahaan,
  editEmailPerusahaan,
  setEditEmailPerusahaan,
  editPicNama,
  setEditPicNama,
  editPicJabatan,
  setEditPicJabatan,
  editPicWhatsapp,
  setEditPicWhatsapp,
  editPicEmail,
  setEditPicEmail,
  editAlamatLengkap,
  setEditAlamatLengkap,
  savingEdit,
  onCancelEdit,
  onSaveEdit,
  safeWebHref,
  resolvedPic,
  showRouteMap,
  onToggleRouteMap,
}: KlienInfoContentProps) {
  if (editing && canWriteCrm && hasRawLocalPin) {
    return (
      <form onSubmit={onSaveEdit} className="space-y-4">
        {editError && <Alert variant="error">{editError}</Alert>}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Input
            label="Nama Perusahaan"
            name="editNama"
            required
            value={editNama}
            onChange={(e) => setEditNama(e.target.value)}
          />
          <Select
            label="Kategori Klien"
            name="editKategori"
            value={editKategori}
            onChange={(e) => setEditKategori(e.target.value as KlienKategori)}
            options={KLIEN_KATEGORI_LIST.map((item) => ({
              value: item.value,
              label: item.label,
            }))}
          />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Input
            label="Industri"
            name="editIndustri"
            required
            value={editIndustri}
            onChange={(e) => setEditIndustri(e.target.value)}
          />
          <CurrencyInput
            label="Est. Anggaran (Juta Rp)"
            name="editNilai"
            suffix="Jt"
            min={0}
            value={editNilai}
            onValueChange={(raw) => setEditNilai(raw)}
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
              value={editWeb}
              onChange={(e) => setEditWeb(e.target.value)}
              placeholder="https://perusahaan.co.id"
            />
            <PhoneInput
              label="Telpon"
              name="editTelpon"
              value={editTelpon}
              onValueChange={(stored) => setEditTelpon(stored)}
              placeholder="21-8901-234"
            />
            <PhoneInput
              label="Whatsapp"
              name="editWaPerusahaan"
              value={editWaPerusahaan}
              onValueChange={(stored) => setEditWaPerusahaan(stored)}
              placeholder="8xx-xxxx-xxxx"
            />
            <Input
              label="Email"
              name="editEmailPerusahaan"
              type="email"
              value={editEmailPerusahaan}
              onChange={(e) => setEditEmailPerusahaan(e.target.value)}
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
              value={editPicNama}
              onChange={(e) => setEditPicNama(e.target.value)}
              placeholder="Nama lengkap PIC"
            />
            <Input
              label="Jabatan"
              name="editPicJabatan"
              value={editPicJabatan}
              onChange={(e) => setEditPicJabatan(e.target.value)}
              placeholder="Jabatan PIC"
            />
            <PhoneInput
              label="Whatsapp"
              name="editPicWhatsapp"
              value={editPicWhatsapp}
              onValueChange={(stored) => setEditPicWhatsapp(stored)}
              placeholder="8xx-xxxx-xxxx"
            />
            <Input
              label="Email"
              name="editPicEmail"
              type="email"
              value={editPicEmail}
              onChange={(e) => setEditPicEmail(e.target.value)}
              placeholder="pic@perusahaan.co.id"
            />
          </div>
        </div>

        <HierarchicalAddressFields
          value={editAlamatLengkap}
          onChange={setEditAlamatLengkap}
          idPrefix="klien-edit-alamat"
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancelEdit}>
            Batal
          </Button>
          <Button type="submit" variant="primary" size="sm" isLoading={savingEdit}>
            Simpan Perubahan
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div data-testid="klien-detail-kontak">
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
                  {formatWebsiteDomain(pin.kontakPerusahaan?.website)}
                </a>
              ) : (
                formatWebsiteDomain(pin.kontakPerusahaan?.website) || 'Belum dicantumkan'
              )}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--warna-teks-muted)]">Telpon</dt>
            <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words tabular-nums">
              {formatIndonesiaPhoneWithCode(pin.kontakPerusahaan?.telepon) ||
                'Belum dicantumkan'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--warna-teks-muted)]">Whatsapp</dt>
            <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-words tabular-nums">
              {formatIndonesiaPhoneWithCode(pin.kontakPerusahaan?.whatsapp) ||
                'Belum dicantumkan'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[var(--warna-teks-muted)]">Email</dt>
            <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)] break-all">
              {pin.kontakPerusahaan?.email || 'Belum dicantumkan'}
            </dd>
          </div>
        </dl>
      </div>

      <div data-testid="klien-detail-pic">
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
      </div>

      <HierarchicalAddressDisplay
        alamat={pin.alamatLengkap}
        fallbackText={pin.alamatSingkat || pin.kotaProvinsi}
        latitude={pin.latitude}
        longitude={pin.longitude}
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
              {showRouteMap ? 'Sembunyikan Rute ke Lokasi' : 'Tampilkan Rute ke Lokasi'}
            </span>
          </Button>
        }
      />
    </div>
  );
}
