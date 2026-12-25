import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useRouteLoaderData } from 'react-router';
import { CalendarPlus, MapPin, Plus } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@/components';
import {
  resolveSalesPortalPath,
  type HostRole,
} from '@/lib/keamanan/admin-host';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  loadOrSeedGeoMarketingPins,
  saveLocalGeoMarketingPin,
} from '@/services/local-portal-db';
import {
  generatePortalEntityId,
  loadSalesAreaCoverages,
  loadSalesVisitRecords,
  saveSalesVisitRecord,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import { getTodayWibDateIso } from '@/services/sales-logic';
import {
  DEFAULT_SALES_AREA_COVERAGES,
  INDONESIA_MACRO_REGIONS,
  inferAreaRegionFromLabel,
  normalizeSalesAreaList,
  type SalesAreaCoverageRecord,
} from '@/services/sales-team-logic';
import type { BlueprintDivisiId, GeoMarketingPin } from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Database Klien — Geo Mitra Sales');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'crm:read_all');
  return { user: session.user };
}

const PIPELINE_LABELS: Record<GeoMarketingPin['statusPipeline'], string> = {
  prospek_baru: 'Prospek Baru',
  presentasi_penawaran: 'Presentasi / Penawaran',
  negosiasi: 'Negosiasi',
  aktif_kerjasama: 'Aktif Kerjasama',
  mitra_siap: 'Mitra Siap',
};

export default function SalesKlienPage({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
  const hostRole = useRouteLoaderData<{ hostRole?: HostRole }>('root')?.hostRole;
  const isCleanSalesHost = hostRole === 'sales';
  const navigate = useNavigate();
  const { pushFeedback } = useToast();

  const [pins, setPins] = useState<GeoMarketingPin[]>([]);
  const [areaCoverages, setAreaCoverages] = useState<SalesAreaCoverageRecord[]>([]);
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('semua');
  const [pipelineFilter, setPipelineFilter] = useState('semua');
  const [addOpen, setAddOpen] = useState(false);

  const [namaLokasi, setNamaLokasi] = useState('');
  const [industri, setIndustri] = useState('');
  const [kotaProvinsi, setKotaProvinsi] = useState('');
  const [alamatSingkat, setAlamatSingkat] = useState('');
  const [kontakPic, setKontakPic] = useState('');
  const [divisiMinat, setDivisiMinat] = useState<BlueprintDivisiId>('gmg_technology');
  const [catatanLapangan, setCatatanLapangan] = useState('');

  useEffect(() => {
    void loadOrSeedGeoMarketingPins().then((loaded) => setPins(loaded));
    const syncAreas = () => setAreaCoverages(loadSalesAreaCoverages());
    syncAreas();
    return subscribePortalExtensions(['salesAreas'], syncAreas);
  }, []);

  const myAreaRegions = useMemo(() => {
    const saved = areaCoverages.find((c) => c.userId === user.id);
    const areas = saved
      ? saved.areas
      : normalizeSalesAreaList(DEFAULT_SALES_AREA_COVERAGES[user.id] ?? []);
    return new Set(areas.map((a) => inferAreaRegionFromLabel(a)));
  }, [areaCoverages, user.id]);

  const regionOptions = useMemo(() => {
    const presentRegions = new Set<string>();
    for (const p of pins) {
      presentRegions.add(inferAreaRegionFromLabel(p.kotaProvinsi));
    }
    const opts: Array<{ value: string; label: string }> = [
      { value: 'semua', label: 'Semua Wilayah Indonesia' },
    ];
    if (myAreaRegions.size > 0) {
      opts.push({
        value: 'wilayah_saya',
        label: 'Wilayah Tugas Saya',
      });
    }
    for (const reg of INDONESIA_MACRO_REGIONS) {
      if (presentRegions.has(reg)) {
        opts.push({ value: reg, label: reg });
      }
    }
    return opts;
  }, [pins, myAreaRegions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pins.filter((p) => {
      const pinRegion = inferAreaRegionFromLabel(p.kotaProvinsi);
      if (regionFilter === 'wilayah_saya') {
        if (!myAreaRegions.has(pinRegion)) return false;
      } else if (regionFilter !== 'semua') {
        if (pinRegion !== regionFilter) return false;
      }
      if (pipelineFilter !== 'semua' && p.statusPipeline !== pipelineFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.namaLokasi.toLowerCase().includes(q) ||
        p.kotaProvinsi.toLowerCase().includes(q) ||
        p.industri.toLowerCase().includes(q) ||
        p.kontakPic.toLowerCase().includes(q) ||
        pinRegion.toLowerCase().includes(q)
      );
    });
  }, [pins, search, regionFilter, pipelineFilter, myAreaRegions]);

  async function handleSaveNewProspect() {
    const nama = namaLokasi.trim();
    if (!nama) {
      pushFeedback({ ok: false, message: 'Nama perusahaan/klien wajib diisi.' });
      return;
    }
    const ts = new Date().toISOString();
    const record: GeoMarketingPin = {
      id: generatePortalEntityId('pin'),
      namaLokasi: nama,
      kategori: 'prospek',
      industri: industri.trim() || 'Umum',
      kotaProvinsi: kotaProvinsi.trim() || 'Indonesia',
      alamatSingkat: alamatSingkat.trim(),
      kontakPic: kontakPic.trim(),
      divisiMinat,
      statusPipeline: 'prospek_baru',
      estimasiNilaiJutaRp: 0,
      latitude: -6.2088,
      longitude: 106.8456,
      catatanLapangan: catatanLapangan.trim(),
      createdByNama: user.nama,
      createdAtIso: ts,
      updatedAtIso: ts,
    };
    await saveLocalGeoMarketingPin(record);
    setPins((prev) => [record, ...prev]);
    setAddOpen(false);
    setNamaLokasi('');
    setIndustri('');
    setKotaProvinsi('');
    setAlamatSingkat('');
    setKontakPic('');
    setCatatanLapangan('');
    pushFeedback({
      ok: true,
      message: `Prospek "${nama}" ditambahkan ke Database Klien bersama (tersinkron ke Admin).`,
    });
  }

  function handleAddToTodayRoute(pin: GeoMarketingPin) {
    const today = getTodayWibDateIso();
    const current = loadSalesVisitRecords().filter(
      (v) => v.userId === user.id && v.jadwalTanggal === today,
    );
    const ts = new Date().toISOString();
    saveSalesVisitRecord({
      id: generatePortalEntityId('vst'),
      userId: user.id,
      userNama: user.nama,
      klienId: pin.id,
      klienNama: pin.namaLokasi,
      alamat: pin.alamatSingkat || pin.kotaProvinsi,
      latitude: pin.latitude,
      longitude: pin.longitude,
      urutan: current.length + 1,
      status: 'direncanakan',
      jadwalTanggal: today,
      jamRencana: '10:00',
      hasilKunjungan: '',
      createdAtIso: ts,
      updatedAtIso: ts,
    });
    pushFeedback({
      ok: true,
      message: `"${pin.namaLokasi}" ditambahkan ke rute kunjungan hari ini.`,
    });
    if (isCleanSalesHost) {
      window.location.assign(resolveSalesPortalPath('/sales/rute', hostRole));
    } else {
      navigate('/sales/rute');
    }
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Sales', href: resolveSalesPortalPath('/sales', hostRole) },
        { label: 'Database Klien' },
      ]}
      title="Klien"
      subtitle="Data klien nasional seluruh Indonesia"
      headerSearch={{
        value: search,
        onChange: setSearch,
        placeholder: 'Cari nama klien, kota, provinsi, industri, atau PIC...',
        filters: [
          {
            id: 'filter-region-klien',
            label: 'Wilayah',
            value: regionFilter,
            onChange: setRegionFilter,
            defaultValue: 'semua',
            options: regionOptions,
          },
          {
            id: 'filter-pipeline-klien',
            label: 'Pipeline',
            value: pipelineFilter,
            onChange: setPipelineFilter,
            defaultValue: 'semua',
            options: [
              { value: 'semua', label: 'Semua Status' },
              { value: 'prospek_baru', label: 'Prospek Baru' },
              { value: 'presentasi_penawaran', label: 'Presentasi / Penawaran' },
              { value: 'negosiasi', label: 'Negosiasi' },
              { value: 'aktif_kerjasama', label: 'Aktif Kerjasama' },
              { value: 'mitra_siap', label: 'Mitra Siap' },
            ],
          },
        ],
        onReset: () => {
          setSearch('');
          setRegionFilter('semua');
          setPipelineFilter('semua');
        },
      }}
      actions={
        <Button
          type="button"
          variant="primary"
          size="sm"
          aria-label="Tambah Prospek"
          title="Tambah Prospek"
          onClick={() => setAddOpen(true)}
          className="h-9 w-9 p-0 sm:w-auto sm:px-3"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Tambah Prospek</span>
        </Button>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-[var(--warna-teks-muted)]">
          Menampilkan {filtered.length} dari {pins.length} entitas klien/prospek bersama.
        </p>

        {filtered.length === 0 ? (
          <Card className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
            Tidak ada data klien yang cocok dengan pencarian atau filter wilayah Anda.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((pin) => {
              const regionLabel = inferAreaRegionFromLabel(pin.kotaProvinsi);
              return (
                <Card key={pin.id} className="flex flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                        {pin.namaLokasi}
                      </h3>
                      <Badge variant="default">
                        {PIPELINE_LABELS[pin.statusPipeline] || pin.statusPipeline}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--warna-teks-muted)]">
                      {pin.industri} · {pin.kotaProvinsi}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[var(--warna-permukaan-sekunder)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--warna-teks-sekunder)]">
                        {regionLabel}
                      </span>
                      {pin.estimasiNilaiJutaRp > 0 && (
                        <span className="rounded bg-[var(--warna-aksen-emas)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warna-aksen-emas)] tabular-nums">
                          Est. Rp {pin.estimasiNilaiJutaRp.toLocaleString('id-ID')} Jt
                        </span>
                      )}
                    </div>
                    {pin.alamatSingkat && (
                      <p className="flex items-start gap-1.5 text-xs text-[var(--warna-teks-sekunder)]">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                        <span className="line-clamp-2">{pin.alamatSingkat}</span>
                      </p>
                    )}
                    {pin.kontakPic && (
                      <p className="text-xs text-[var(--warna-teks-muted)]">
                        PIC: {pin.kontakPic}
                      </p>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleAddToTodayRoute(pin)}
                    className="w-full justify-center"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tambahkan ke Rute Hari Ini</span>
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah Prospek Lapangan"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setAddOpen(false)}>
              Tutup
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSaveNewProspect}>
              Simpan Prospek
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Nama Perusahaan / Klien"
            required
            value={namaLokasi}
            onChange={(e) => setNamaLokasi(e.target.value)}
            placeholder="Contoh: PT Sejahtera Mandiri"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Industri"
              value={industri}
              onChange={(e) => setIndustri(e.target.value)}
              placeholder="Manufaktur / Pendidikan"
            />
            <Input
              label="Kota / Provinsi"
              value={kotaProvinsi}
              onChange={(e) => setKotaProvinsi(e.target.value)}
              placeholder="Jakarta Selatan"
            />
          </div>
          <Select
            label="Divisi Minat"
            value={divisiMinat}
            onChange={(e) => setDivisiMinat(e.target.value as BlueprintDivisiId)}
            options={[
              { value: 'gmg_technology', label: 'GMG Technology (IT & Software)' },
              { value: 'ruangkarya', label: 'Ruangkarya (Konstruksi & Interior)' },
            ]}
          />
          <Input
            label="Kontak PIC"
            value={kontakPic}
            onChange={(e) => setKontakPic(e.target.value)}
            placeholder="Nama & nomor telepon/WA"
          />
          <Input
            label="Alamat Singkat"
            value={alamatSingkat}
            onChange={(e) => setAlamatSingkat(e.target.value)}
          />
          <Textarea
            label="Catatan Awal"
            rows={3}
            value={catatanLapangan}
            onChange={(e) => setCatatanLapangan(e.target.value)}
          />
        </div>
      </Modal>
    </AdminLayout>
  );
}
