import type { FormEvent } from 'react';
import { MapPin } from 'lucide-react';
import {
  Alert,
  Button,
  Input,
  PhoneInput,
  Select,
} from '@/components';
import { formatIndonesiaPhoneWithCode } from '@/lib/utilitas/number-input';
import {
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_TIER_OPTIONS,
  type resolvePrincipalKontakInfo,
} from '@/services/principal-logic';
import type {
  AlamatHirarki,
  PrincipalRecord,
  PrincipalStatus,
  PrincipalTier,
} from '@/types/blueprint';
import { HierarchicalAddressDisplay } from '../../components/hierarchical-address-display';
import { HierarchicalAddressFields } from '../../components/hierarchical-address-fields';
import { formatWebsiteDomain } from '../../lib/database-detail-helpers';

export interface PrincipalInfoContentProps {
  principal: PrincipalRecord;
  kontakInfo: ReturnType<typeof resolvePrincipalKontakInfo>;
  safeWebHref: string | null;
  resolvedCoords: { latitude: number; longitude: number } | null;
  editingProfile: boolean;
  profileError: string | null;
  savingProfile: boolean;
  showRouteMap: boolean;
  pNama: string;
  setPNama: (v: string) => void;
  pStatus: PrincipalStatus;
  setPStatus: (v: PrincipalStatus) => void;
  pTier: PrincipalTier;
  setPTier: (v: PrincipalTier) => void;
  pKategori: string;
  setPKategori: (v: string) => void;
  pWeb: string;
  setPWeb: (v: string) => void;
  pTelpon: string;
  setPTelpon: (v: string) => void;
  pWaPerusahaan: string;
  setPWaPerusahaan: (v: string) => void;
  pEmailPerusahaan: string;
  setPEmailPerusahaan: (v: string) => void;
  pPicNama: string;
  setPPicNama: (v: string) => void;
  pPicJabatan: string;
  setPPicJabatan: (v: string) => void;
  pPicWhatsapp: string;
  setPPicWhatsapp: (v: string) => void;
  pPicEmail: string;
  setPPicEmail: (v: string) => void;
  pAlamatLengkap: AlamatHirarki;
  setPAlamatLengkap: (v: AlamatHirarki) => void;
  onSaveProfile: (event: FormEvent) => void;
  onCancelEdit: () => void;
  onToggleRouteMap: () => void;
}

export function PrincipalInfoContent({
  principal,
  kontakInfo,
  safeWebHref,
  resolvedCoords,
  editingProfile,
  profileError,
  savingProfile,
  showRouteMap,
  pNama,
  setPNama,
  pStatus,
  setPStatus,
  pTier,
  setPTier,
  pKategori,
  setPKategori,
  pWeb,
  setPWeb,
  pTelpon,
  setPTelpon,
  pWaPerusahaan,
  setPWaPerusahaan,
  pEmailPerusahaan,
  setPEmailPerusahaan,
  pPicNama,
  setPPicNama,
  pPicJabatan,
  setPPicJabatan,
  pPicWhatsapp,
  setPPicWhatsapp,
  pPicEmail,
  setPPicEmail,
  pAlamatLengkap,
  setPAlamatLengkap,
  onSaveProfile,
  onCancelEdit,
  onToggleRouteMap,
}: PrincipalInfoContentProps) {
  if (editingProfile) {
    return (
      <form onSubmit={onSaveProfile} className="space-y-4">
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
            onClick={onCancelEdit}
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
    );
  }

  return (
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
        alamat={principal.alamatLengkap}
        fallbackText={principal.kotaNegara}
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
          ) : undefined
        }
      />
    </div>
  );
}
