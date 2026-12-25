import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Building2, MapPin, UserCheck } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Button,
  Card,
  CurrencyInput,
  Input,
  PhoneInput,
  Select,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import {
  createGeoMarketingPin,
  INDONESIA_CITY_PRESETS,
  resolveCityDefaultCoords,
} from '@/services/geomarketing-logic';
import { saveLocalGeoMarketingPin } from '@/services/local-portal-db';
import type {
  AlamatHirarki,
  BlueprintDivisiId,
  CrmRecord,
  KlienKategori,
} from '@/types/blueprint';
import { HierarchicalAddressFields } from '../../components/hierarchical-address-fields';
import {
  EMPTY_ALAMAT_HIRARKI,
  formatAlamatSingkat,
  formatKotaProvinsiSummary,
  validateAlamatHirarki,
} from '../../lib/address-helpers';
import {
  KLIEN_KATEGORI_LIST,
  getKlienKategoriMeta,
} from '../../lib/klien-kategori';

export function meta() {
  return adminNoIndexMeta('Tambah Klien — Database');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'crm:read_own');
  const canWrite = canPerformAdminAction(session.user, 'crm:write');
  if (!canWrite) {
    throw new Response('Tidak memiliki izin menambah data klien.', {
      status: 403,
      headers: adminNoIndexHeaders(),
    });
  }
  return { user: session.user };
}

export default function AdminDatabaseKlienTambahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user } = loaderData;
  const navigate = useNavigate();

  const [kategori, setKategori] = useState<KlienKategori>('lead');
  const [namaLokasi, setNamaLokasi] = useState('');
  const [industri, setIndustri] = useState('');
  const [alamatLengkap, setAlamatLengkap] = useState<AlamatHirarki>({
    ...EMPTY_ALAMAT_HIRARKI,
  });
  const [webPerusahaan, setWebPerusahaan] = useState('');
  const [telponPerusahaan, setTelponPerusahaan] = useState('');
  const [waPerusahaan, setWaPerusahaan] = useState('');
  const [emailPerusahaan, setEmailPerusahaan] = useState('');
  const [picNama, setPicNama] = useState('');
  const [picJabatan, setPicJabatan] = useState('');
  const [picWhatsapp, setPicWhatsapp] = useState('');
  const [picEmail, setPicEmail] = useState('');
  const [divisiMinat, setDivisiMinat] =
    useState<BlueprintDivisiId>('gmg_technology');
  const [statusPipeline, setStatusPipeline] =
    useState<CrmRecord['statusPipeline']>('prospek_baru');
  const [estimasiNilai, setEstimasiNilai] = useState('0');
  const [cityPreset, setCityPreset] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const citySummary = formatKotaProvinsiSummary(alamatLengkap);

  function handleCityPresetChange(cityLabel: string) {
    setCityPreset(cityLabel);
    const preset = INDONESIA_CITY_PRESETS.find((c) => c.label === cityLabel);
    if (!preset) return;
    setLatitude(String(preset.latitude));
    setLongitude(String(preset.longitude));
  }

  function handleCitySelectedFromApi(kotaName: string, provinsiName: string) {
    if (latitude.trim() && longitude.trim()) return;
    const resolved =
      resolveCityDefaultCoords(kotaName) ??
      resolveCityDefaultCoords(provinsiName);
    if (!resolved) return;
    setLatitude(String(resolved.latitude));
    setLongitude(String(resolved.longitude));
  }

  function handleAutofillFromCity() {
    const resolved =
      resolveCityDefaultCoords(alamatLengkap.kotaKab) ??
      resolveCityDefaultCoords(alamatLengkap.provinsi);
    if (!resolved) return;
    setLatitude(String(resolved.latitude));
    setLongitude(String(resolved.longitude));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSaving) return;

    const alamatCheck = validateAlamatHirarki(alamatLengkap);
    if (!alamatCheck.ok) {
      setErrorMsg(alamatCheck.message);
      return;
    }

    const kotaSummary = formatKotaProvinsiSummary(alamatCheck.value);
    const fullAlamatLine = formatAlamatSingkat(alamatCheck.value);

    const resolvedFallback =
      !latitude.trim() && !longitude.trim()
        ? (resolveCityDefaultCoords(alamatCheck.value.kotaKab) ??
          resolveCityDefaultCoords(alamatCheck.value.provinsi))
        : null;

    const created = createGeoMarketingPin({
      namaLokasi,
      kategori,
      industri,
      kotaProvinsi: kotaSummary,
      alamatSingkat: fullAlamatLine,
      alamatLengkap: alamatCheck.value,
      kontakPerusahaan: {
        website: webPerusahaan,
        telepon: telponPerusahaan,
        whatsapp: waPerusahaan,
        email: emailPerusahaan,
      },
      pic: {
        nama: picNama,
        jabatan: picJabatan,
        whatsapp: picWhatsapp,
        email: picEmail,
      },
      divisiMinat,
      statusPipeline,
      estimasiNilaiJutaRp: Number(estimasiNilai || 0),
      latitude: latitude.trim() || (resolvedFallback ? String(resolvedFallback.latitude) : ''),
      longitude: longitude.trim() || (resolvedFallback ? String(resolvedFallback.longitude) : ''),
      catatanLapangan: '',
      createdByNama: user.nama,
    });

    if (!created.ok) {
      setErrorMsg(created.message);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await saveLocalGeoMarketingPin(created.pin);
      navigate('/admin/database?tab=klien', {
        state: {
          feedback: {
            ok: true,
            message: `Klien "${created.pin.namaLokasi}" berhasil ditambahkan ke peta & database.`,
          },
          focusPinId: created.pin.id,
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data klien ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  const formId = 'form-database-klien-tambah';

  return (
    <AdminLayout
      user={user}
      backHref="/admin/database?tab=klien"
      backLabel="Kembali ke Database"
      title="Tambah Klien"
      subtitle="Data & lokasi klien"
      fullWidth
      bottomBar={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="sm"
          isLoading={isSaving}
          data-testid="btn-submit-tambah-klien"
          className="w-full justify-center"
        >
          Simpan Klien
        </Button>
      }
    >
      <div className="w-full space-y-4">
        {errorMsg && (
          <Alert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </Alert>
        )}

        <Card className="p-6">
          <form id={formId} onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Nama Perusahaan / Instansi"
                name="namaLokasi"
                required
                value={namaLokasi}
                onChange={(e) => setNamaLokasi(e.target.value)}
                placeholder="Contoh: PT Nusantara Distribusi"
                autoFocus
              />
              <Select
                label="Status Klien"
                name="kategori"
                value={kategori}
                onChange={(e) => {
                  const next = e.target.value as KlienKategori;
                  setKategori(next);
                  setStatusPipeline(getKlienKategoriMeta(next).defaultPipeline);
                }}
                options={KLIEN_KATEGORI_LIST.map((item) => ({
                  value: item.value,
                  label: item.label,
                }))}
              />
            </div>

            <Input
              label="Industri"
              name="industri"
              required
              value={industri}
              onChange={(e) => setIndustri(e.target.value)}
              placeholder="Contoh: Manufaktur / Pendidikan / F&B"
            />

            <HierarchicalAddressFields
              value={alamatLengkap}
              onChange={setAlamatLengkap}
              onCitySelected={handleCitySelectedFromApi}
              idPrefix="klien-alamat"
            />

            <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--warna-teks-utama)]">
                  <MapPin
                    className="h-4 w-4 text-[var(--warna-aksen-emas)]"
                    aria-hidden="true"
                  />
                  <span>Koordinat Peta Lokasi</span>
                </div>
                <button
                  type="button"
                  onClick={handleAutofillFromCity}
                  disabled={!resolveCityDefaultCoords(citySummary)}
                  className="text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline disabled:opacity-40 cursor-pointer"
                >
                  Isi otomatis dari kota
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Select
                  label="Preset Kota (Opsional)"
                  name="cityPreset"
                  value={cityPreset}
                  onChange={(e) => handleCityPresetChange(e.target.value)}
                  options={[
                    { value: '', label: '-- Pilih kota --' },
                    ...INDONESIA_CITY_PRESETS.map((city) => ({
                      value: city.label,
                      label: city.label,
                    })),
                  ]}
                />
                <Input
                  label="Latitude"
                  name="latitude"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="-6.261493"
                />
                <Input
                  label="Longitude"
                  name="longitude"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="106.810600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CurrencyInput
                label="Est. Anggaran (Juta Rp)"
                name="estimasiNilaiJutaRp"
                prefix="Rp"
                suffix="Jt"
                min={0}
                value={estimasiNilai}
                onValueChange={(raw) => setEstimasiNilai(raw)}
              />
            </div>

            <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--warna-teks-utama)]">
                <Building2
                  className="h-4 w-4 text-[var(--warna-aksen-emas)]"
                  aria-hidden="true"
                />
                <span>Kontak Perusahaan</span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Web"
                  name="webPerusahaan"
                  value={webPerusahaan}
                  onChange={(e) => setWebPerusahaan(e.target.value)}
                  placeholder="https://perusahaan.co.id"
                />
                <PhoneInput
                  label="Telpon"
                  name="telponPerusahaan"
                  value={telponPerusahaan}
                  onValueChange={(stored) => setTelponPerusahaan(stored)}
                  placeholder="21-8901-234"
                />
                <PhoneInput
                  label="Whatsapp"
                  name="waPerusahaan"
                  value={waPerusahaan}
                  onValueChange={(stored) => setWaPerusahaan(stored)}
                  placeholder="8xx-xxxx-xxxx"
                />
                <Input
                  label="Email"
                  name="emailPerusahaan"
                  type="email"
                  value={emailPerusahaan}
                  onChange={(e) => setEmailPerusahaan(e.target.value)}
                  placeholder="info@perusahaan.co.id"
                />
              </div>
            </div>

            <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--warna-teks-utama)]">
                <UserCheck
                  className="h-4 w-4 text-[var(--warna-aksen-emas)]"
                  aria-hidden="true"
                />
                <span>Data PIC</span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Nama"
                  name="picNama"
                  value={picNama}
                  onChange={(e) => setPicNama(e.target.value)}
                  placeholder="Nama lengkap PIC"
                />
                <Input
                  label="Jabatan"
                  name="picJabatan"
                  value={picJabatan}
                  onChange={(e) => setPicJabatan(e.target.value)}
                  placeholder="Contoh: Procurement Manager"
                />
                <PhoneInput
                  label="Whatsapp"
                  name="picWhatsapp"
                  value={picWhatsapp}
                  onValueChange={(stored) => setPicWhatsapp(stored)}
                  placeholder="8xx-xxxx-xxxx"
                />
                <Input
                  label="Email"
                  name="picEmail"
                  type="email"
                  value={picEmail}
                  onChange={(e) => setPicEmail(e.target.value)}
                  placeholder="pic@perusahaan.co.id"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Divisi Minat"
                name="divisiMinat"
                value={divisiMinat}
                onChange={(e) =>
                  setDivisiMinat(e.target.value as BlueprintDivisiId)
                }
                options={[
                  {
                    value: 'gmg_technology',
                    label: 'GMG Technology (IT & Software)',
                  },
                  {
                    value: 'ruangkarya',
                    label: 'RuangKarya by GMG (Interior/Signage)',
                  },
                ]}
              />
              <Select
                label="Status Pipeline"
                name="statusPipeline"
                value={statusPipeline}
                onChange={(e) =>
                  setStatusPipeline(
                    e.target.value as CrmRecord['statusPipeline'],
                  )
                }
                options={[
                  { value: 'prospek_baru', label: 'Prospek Baru / Outreach' },
                  {
                    value: 'presentasi_penawaran',
                    label: 'Presentasi & Quotation',
                  },
                  { value: 'negosiasi', label: 'Negosiasi / Tender' },
                  {
                    value: 'aktif_kerjasama',
                    label: 'Berjalan / Deal (Klien)',
                  },
                ]}
              />
            </div>
          </form>
        </Card>
      </div>
    </AdminLayout>
  );
}
