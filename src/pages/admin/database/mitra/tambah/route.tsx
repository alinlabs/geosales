import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Building2, MapPin, UserCheck } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Button,
  Card,
  Input,
  PhoneInput,
  Select,
  Textarea,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import {
  INDONESIA_CITY_PRESETS,
  parseCoordinatePair,
  resolveCityDefaultCoords,
} from '@/services/geomarketing-logic';
import { saveLocalPrincipal } from '@/services/local-portal-db';
import {
  PRINCIPAL_STATUS_OPTIONS,
  PRINCIPAL_TIER_OPTIONS,
  createPrincipalRecord,
} from '@/services/principal-logic';
import type { AlamatHirarki, PrincipalStatus, PrincipalTier } from '@/types/blueprint';
import { HierarchicalAddressFields } from '../../components/hierarchical-address-fields';
import {
  EMPTY_ALAMAT_HIRARKI,
  formatKotaProvinsiSummary,
  validateAlamatHirarki,
} from '../../lib/address-helpers';

export function meta() {
  return adminNoIndexMeta('Tambah Mitra / Principal — Database');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'operations:read');
  const canWrite =
    canPerformAdminAction(session.user, 'crm:write') ||
    canPerformAdminAction(session.user, 'operations:write');
  if (!canWrite) {
    throw new Response('Tidak memiliki izin menambah data mitra.', {
      status: 403,
      headers: adminNoIndexHeaders(),
    });
  }
  return { user: session.user };
}

export default function AdminDatabaseMitraTambahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user } = loaderData;
  const navigate = useNavigate();

  const [namaPrincipal, setNamaPrincipal] = useState('');
  const [kategoriUtama, setKategoriUtama] = useState('');
  const [tierKemitraan, setTierKemitraan] =
    useState<PrincipalTier>('distributor_resmi');
  const [statusKerjasama, setStatusKerjasama] =
    useState<PrincipalStatus>('lead');
  const [alamatLengkap, setAlamatLengkap] = useState<AlamatHirarki>({
    ...EMPTY_ALAMAT_HIRARKI,
  });
  const [cityPreset, setCityPreset] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  const [webPerusahaan, setWebPerusahaan] = useState('');
  const [telponPerusahaan, setTelponPerusahaan] = useState('');
  const [waPerusahaan, setWaPerusahaan] = useState('');
  const [emailPerusahaan, setEmailPerusahaan] = useState('');

  const [picNama, setPicNama] = useState('');
  const [picJabatan, setPicJabatan] = useState('');
  const [picWhatsapp, setPicWhatsapp] = useState('');
  const [picEmail, setPicEmail] = useState('');

  const [catatanUmum, setCatatanUmum] = useState('');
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

    const kotaNegaraSummary = formatKotaProvinsiSummary(alamatCheck.value);

    let coords: { latitude?: number; longitude?: number } = {};
    if (latitude.trim() || longitude.trim()) {
      const checked = parseCoordinatePair(latitude, longitude);
      if (!checked.ok) {
        setErrorMsg(checked.message);
        return;
      }
      coords = {
        latitude: checked.latitude,
        longitude: checked.longitude,
      };
    } else {
      const fallback =
        resolveCityDefaultCoords(alamatCheck.value.kotaKab) ??
        resolveCityDefaultCoords(alamatCheck.value.provinsi);
      if (fallback) {
        coords = {
          latitude: fallback.latitude,
          longitude: fallback.longitude,
        };
      }
    }

    const result = createPrincipalRecord({
      namaPrincipal,
      kategoriUtama,
      tierKemitraan,
      statusKerjasama,
      kotaNegara: kotaNegaraSummary,
      alamatLengkap: alamatCheck.value,
      ...coords,
      website: webPerusahaan,
      namaPic: picNama,
      jabatanPic: picJabatan,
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
      catatanUmum,
      createdByNama: user.nama,
    });

    if (!result.ok) {
      setErrorMsg(result.message);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await saveLocalPrincipal(result.record);
      navigate('/admin/database?tab=mitra', {
        state: {
          feedback: {
            ok: true,
            message: `Mitra "${result.record.namaPrincipal}" berhasil ditambahkan ke peta & database.`,
          },
          focusPinId: `mitra-pin-${result.record.id}`,
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data mitra ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  const formId = 'form-database-mitra-tambah';

  return (
    <AdminLayout
      user={user}
      backHref="/admin/database?tab=mitra"
      backLabel="Kembali ke Database"
      title="Tambah Mitra"
      subtitle="Data & lokasi mitra"
      fullWidth
      bottomBar={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="sm"
          isLoading={isSaving}
          data-testid="btn-submit-tambah-mitra"
          className="w-full justify-center"
        >
          Simpan Mitra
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
                label="Nama Perusahaan / Mitra"
                name="namaPrincipal"
                required
                value={namaPrincipal}
                onChange={(e) => setNamaPrincipal(e.target.value)}
                placeholder="Contoh: PT Sinar Teknologi Nusantara"
                autoFocus
              />
              <Select
                label="Kategori Mitra"
                name="statusKerjasama"
                value={statusKerjasama}
                onChange={(e) =>
                  setStatusKerjasama(e.target.value as PrincipalStatus)
                }
                options={PRINCIPAL_STATUS_OPTIONS.map((s) => ({
                  value: s.value,
                  label: s.label,
                }))}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Tier Kemitraan"
                name="tierKemitraan"
                value={tierKemitraan}
                onChange={(e) =>
                  setTierKemitraan(e.target.value as PrincipalTier)
                }
                options={PRINCIPAL_TIER_OPTIONS.map((t) => ({
                  value: t.value,
                  label: t.label,
                }))}
              />
              <Input
                label="Industri"
                name="kategoriUtama"
                required
                value={kategoriUtama}
                onChange={(e) => setKategoriUtama(e.target.value)}
                placeholder="Contoh: Teknologi Informasi & Infrastruktur Jaringan"
              />
            </div>

            <HierarchicalAddressFields
              value={alamatLengkap}
              onChange={setAlamatLengkap}
              onCitySelected={handleCitySelectedFromApi}
              idPrefix="mitra-alamat"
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
                  required
                  value={picNama}
                  onChange={(e) => setPicNama(e.target.value)}
                  placeholder="Nama lengkap PIC"
                />
                <Input
                  label="Jabatan"
                  name="picJabatan"
                  value={picJabatan}
                  onChange={(e) => setPicJabatan(e.target.value)}
                  placeholder="Contoh: Account Manager"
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

            <Textarea
              label="Deskripsi Perusahaan"
              name="catatanUmum"
              rows={3}
              value={catatanUmum}
              onChange={(e) => setCatatanUmum(e.target.value)}
              placeholder="Profil singkat mitra, syarat TOP, minimum order, dukungan TKDN/OEM, atau kebijakan garansi..."
            />
          </form>
        </Card>
      </div>
    </AdminLayout>
  );
}
