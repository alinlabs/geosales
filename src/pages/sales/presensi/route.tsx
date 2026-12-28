import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useRouteLoaderData } from 'react-router';
import {
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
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
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import {
  deleteSalesPresensiRecord,
  generatePortalEntityId,
  loadSalesPresensiRecords,
  recordSalesGpsPoint,
  saveSalesPresensiRecord,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import {
  buildGoogleMapsPointUrl,
  computeTodayPresensiStatus,
  formatDurasiKerja,
  getTodayWibDateIso,
  isValidLatitudeLongitude,
  PRESENSI_TIPE_LABELS,
  STATUS_KERJA_LABELS,
  validatePresensiInput,
} from '@/services/sales-logic';
import type {
  SalesPresensiRecord,
  SalesPresensiTipe,
  SalesStatusKerja,
} from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Presensi Sales — GPS & Foto ImageKit');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'presensi:write');
  return { user: session.user };
}

export default function SalesPresensiPage({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
  const hostRole = useRouteLoaderData<{ hostRole?: HostRole }>('root')?.hostRole;
  const { pushFeedback } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [records, setRecords] = useState<SalesPresensiRecord[]>([]);
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
  const todayIso = useMemo(() => getTodayWibDateIso(), []);

  const [tipe, setTipe] = useState<SalesPresensiTipe>('masuk');
  const [statusKerja, setStatusKerja] = useState<SalesStatusKerja>('kunjungan');
  const [latInput, setLatInput] = useState('');
  const [lonInput, setLonInput] = useState('');
  const [accuracy, setAccuracy] = useState<number | undefined>(undefined);
  const [alamatRingkas, setAlamatRingkas] = useState('');
  const [catatan, setCatatan] = useState('');

  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [fotoUrl, setFotoUrl] = useState('');
  const [fotoFileId, setFotoFileId] = useState('');
  const [fotoFileName, setFotoFileName] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [previewRecord, setPreviewRecord] = useState<SalesPresensiRecord | null>(null);
  const [imageKitStatus, setImageKitStatus] = useState<'loading' | 'ready' | 'unconfigured'>('loading');

  useEffect(() => {
    const sync = () => setRecords(loadSalesPresensiRecords());
    sync();
    return subscribePortalExtensions(['presensi'], sync);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    adminFetch('/api/admin/presensi-foto')
      .then((res) => res.json().catch(() => null))
      .then((data: { configured?: boolean } | null) => {
        if (!active) return;
        setImageKitStatus(data?.configured ? 'ready' : 'unconfigured');
      })
      .catch(() => {
        if (active) setImageKitStatus('unconfigured');
      });
    return () => {
      active = false;
    };
  }, []);

  const myRecords = useMemo(
    () => records.filter((r) => r.userId === user.id),
    [records, user.id],
  );
  const todayStatus = useMemo(
    () => computeTodayPresensiStatus(records, user.id, todayIso),
    [records, user.id, todayIso],
  );

  useEffect(() => {
    if (todayStatus.sudahMasuk && !todayStatus.sudahPulang) {
      setTipe('pulang');
    }
  }, [todayStatus.sudahMasuk, todayStatus.sudahPulang]);

  function handleGetGpsLocation() {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser ini tidak mendukung geolocation. Silakan isi koordinat secara manual.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLonInput(pos.coords.longitude.toFixed(6));
        setAccuracy(Math.round(pos.coords.accuracy));
        setLocating(false);
        try {
          const ts = new Date().toISOString();
          recordSalesGpsPoint({
            id: generatePortalEntityId('gps'),
            userId: user.id,
            userNama: user.nama,
            tanggal: getTodayWibDateIso(new Date(ts)),
            timestampIso: ts,
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: Math.round(pos.coords.accuracy),
            source: 'session',
          });
        } catch {
          // Abaikan jika penyimpanan lokal penuh
        }
        window.dispatchEvent(new CustomEvent('gmg:gps-tracking-activate'));
        pushFeedback({
          ok: true,
          message: `Lokasi perangkat aktif (akurasi ±${Math.round(pos.coords.accuracy)} m).`,
        });
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === 1
            ? 'Izin lokasi ditolak di browser. Aktifkan izin lokasi atau isi koordinat secara manual.'
            : 'Gagal memperoleh sinyal GPS perangkat. Pastikan GPS aktif atau isi koordinat manual.',
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }

  async function handlePhotoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Ukuran foto maksimal 5 MB.');
      event.target.value = '';
      return;
    }

    setUploadingFoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('context', `${user.nama}-${tipe}`);

      const res = await adminFetch('/api/admin/presensi-foto', {
        method: 'POST',
        body: formData,
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        fileId?: string;
        fileName?: string;
        message?: string;
      } | null;

      if (!res.ok || !payload?.ok || !payload.url) {
        setUploadError(
          payload?.message || 'Gagal mengunggah foto presensi ke ImageKit.io.',
        );
        return;
      }

      setFotoUrl(payload.url);
      setFotoFileId(payload.fileId || '');
      setFotoFileName(payload.fileName || file.name);
      setImageKitStatus('ready');
      pushFeedback({
        ok: true,
        message: 'Foto presensi berhasil diunggah ke ImageKit.io.',
      });
    } catch {
      setUploadError('Koneksi gagal saat mengunggah foto ke ImageKit.io.');
    } finally {
      setUploadingFoto(false);
      event.target.value = '';
    }
  }

  function handleSubmitPresensi() {
    const lat = latInput.trim() === '' ? null : Number(latInput);
    const lon = lonInput.trim() === '' ? null : Number(lonInput);

    const validation = validatePresensiInput({
      tipe,
      statusKerja,
      latitude: lat,
      longitude: lon,
      fotoUrl,
      catatan,
    });

    if (!validation.ok) {
      pushFeedback({ ok: false, message: validation.message });
      return;
    }

    setSubmitting(true);
    try {
      const ts = new Date().toISOString();
      const record: SalesPresensiRecord = {
        id: generatePortalEntityId('prs'),
        userId: user.id,
        userNama: user.nama,
        userEmail: user.email,
        tipe,
        tanggal: getTodayWibDateIso(new Date(ts)),
        timestampIso: ts,
        latitude: Number(lat!.toFixed(6)),
        longitude: Number(lon!.toFixed(6)),
        accuracyMeters: accuracy,
        alamatRingkas: alamatRingkas.trim(),
        statusKerja,
        fotoUrl,
        fotoFileId: fotoFileId || undefined,
        fotoFileName: fotoFileName || undefined,
        catatan: catatan.trim(),
        createdAtIso: ts,
      };
      const next = saveSalesPresensiRecord(record);
      setRecords(next);
      try {
        recordSalesGpsPoint({
          id: generatePortalEntityId('gps'),
          userId: user.id,
          userNama: user.nama,
          tanggal: record.tanggal,
          timestampIso: ts,
          latitude: record.latitude,
          longitude: record.longitude,
          accuracyMeters: accuracy,
          source: 'presensi',
        });
      } catch {
        // Abaikan jika penyimpanan lokal penuh
      }
      setCatatan('');
      setFotoUrl('');
      setFotoFileId('');
      setFotoFileName('');
      pushFeedback({
        ok: true,
        message: `${PRESENSI_TIPE_LABELS[tipe]} berhasil dicatat.`,
      });
    } catch (err) {
      pushFeedback({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menyimpan presensi.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleDeleteRecord(item: SalesPresensiRecord) {
    const next = deleteSalesPresensiRecord(item.id);
    setRecords(next);
    if (item.fotoFileId || item.fotoUrl) {
      void adminFetch('/api/admin/presensi-foto', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: item.fotoFileId,
          url: item.fotoUrl,
        }),
      }).catch(() => undefined);
    }
    pushFeedback({
      ok: true,
      message: 'Catatan presensi dihapus.',
    });
  }

  const parsedLat = latInput.trim() === '' ? null : Number(latInput);
  const parsedLon = lonInput.trim() === '' ? null : Number(lonInput);
  const coordsReady = isValidLatitudeLongitude(parsedLat, parsedLon);

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Sales', href: resolveSalesPortalPath('/sales', hostRole) },
        { label: 'Presensi' },
      ]}
      title="Presensi"
      subtitle="Absensi GPS lapangan"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs text-[var(--warna-teks-muted)]">Waktu Server / Perangkat (WIB)</p>
            <p className="mt-1 flex items-center gap-2 text-base font-semibold text-[var(--warna-teks-utama)] tabular-nums">
              <Clock className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>{formatTanggalWaktuWib(nowIso)}</span>
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[var(--warna-teks-muted)]">Status Hari Ini</p>
            <div className="mt-1.5 flex items-center gap-2">
              <Badge variant={todayStatus.sudahMasuk ? 'success' : 'default'}>
                {todayStatus.sudahMasuk ? 'Masuk Tercatat' : 'Belum Masuk'}
              </Badge>
              <Badge variant={todayStatus.sudahPulang ? 'accent' : 'default'}>
                {todayStatus.sudahPulang ? 'Pulang Tercatat' : 'Belum Pulang'}
              </Badge>
            </div>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[var(--warna-teks-muted)]">Durasi Kerja Hari Ini</p>
            <p className="mt-1 text-base font-semibold text-[var(--warna-teks-utama)] tabular-nums">
              {formatDurasiKerja(todayStatus.durasiMenit)}
            </p>
          </Card>
        </div>

        {imageKitStatus === 'unconfigured' && (
          <Alert variant="peringatan">
            Integrasi ImageKit.io pada server belum aktif (variabel <span className="font-mono text-[11px]">IMAGEKIT_PRIVATE_KEY</span> atau sesi Worker Cloudflare belum dikonfigurasi). Anda tetap dapat menyiapkan koordinat GPS, lalu unggah foto setelah ImageKit aktif.
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="space-y-4 p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                Formulir Presensi
              </h2>
              <Badge variant={coordsReady ? 'success' : 'default'}>
                {coordsReady ? 'GPS Terkunci' : 'Menunggu GPS'}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Jenis Presensi"
                value={tipe}
                onChange={(e) => setTipe(e.target.value as SalesPresensiTipe)}
                options={[
                  { value: 'masuk', label: 'Presensi Masuk' },
                  { value: 'pulang', label: 'Presensi Pulang' },
                ]}
              />
              <Select
                label="Status Kerja"
                value={statusKerja}
                onChange={(e) => setStatusKerja(e.target.value as SalesStatusKerja)}
                options={[
                  { value: 'kunjungan', label: 'Kunjungan Lapangan' },
                  { value: 'wfo', label: 'Di Kantor (WFO)' },
                  { value: 'wfh', label: 'Kerja Jarak Jauh (WFH)' },
                  { value: 'izin', label: 'Izin / Dinas Luar' },
                ]}
              />
            </div>

            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)]/60 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                    Titik Koordinat GPS
                  </span>
                  {accuracy !== undefined && (
                    <span className="text-[11px] text-[var(--warna-teks-muted)]">
                      (±{accuracy} m)
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleGetGpsLocation}
                  disabled={locating}
                  data-testid="btn-ambil-gps"
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{locating ? 'Mengambil...' : 'Ambil Lokasi GPS'}</span>
                </Button>
              </div>
              {geoError && <p className="text-xs text-[var(--warna-error)]">{geoError}</p>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Latitude"
                  placeholder="-6.200000"
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                />
                <Input
                  label="Longitude"
                  placeholder="106.816666"
                  value={lonInput}
                  onChange={(e) => setLonInput(e.target.value)}
                />
              </div>
              {coordsReady && (
                <a
                  href={buildGoogleMapsPointUrl(parsedLat!, parsedLon!)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cek titik lokasi di Google Maps</span>
                </a>
              )}
            </div>

            <Input
              label="Lokasi / Nama Tempat (Opsional)"
              placeholder="Contoh: Kantor Klien PT Maju Jaya, Sudirman"
              value={alamatRingkas}
              onChange={(e) => setAlamatRingkas(e.target.value)}
            />

            <Textarea
              label="Catatan Aktivitas (Opsional)"
              placeholder="Ringkasan agenda atau kendala lapangan..."
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
            />

            <div className="flex justify-end">
              <Button
                type="button"
                variant="primary"
                onClick={handleSubmitPresensi}
                disabled={submitting || uploadingFoto}
                isLoading={submitting}
                data-testid="btn-simpan-presensi"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Simpan {PRESENSI_TIPE_LABELS[tipe]}</span>
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col gap-4 p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                Foto Bukti Kehadiran (ImageKit.io)
              </h2>
              {fotoUrl && <Badge variant="success">Terunggah</Badge>}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              capture="user"
              className="hidden"
              onChange={handlePhotoSelected}
            />

            {fotoUrl ? (
              <div className="space-y-3">
                <img
                  src={fotoUrl}
                  alt="Preview foto presensi"
                  className="aspect-[4/3] w-full rounded-xl border border-[var(--warna-border)] object-cover"
                />
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--warna-teks-muted)]">
                  <span className="truncate">{fotoFileName || 'Foto ImageKit'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFotoUrl('');
                      setFotoFileId('');
                      setFotoFileName('');
                    }}
                    className="cursor-pointer font-medium text-[var(--warna-error)] hover:underline"
                  >
                    Ganti foto
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFoto}
                className="flex aspect-[4/3] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--warna-border)] bg-[var(--warna-latar)]/60 p-6 text-center transition hover:border-[var(--warna-aksen-emas)]"
              >
                {uploadingFoto ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                    <span className="text-xs font-medium text-[var(--warna-teks-utama)]">
                      Mengunggah foto ke ImageKit.io...
                    </span>
                  </>
                ) : (
                  <>
                    <Camera className="h-9 w-9 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                        Ambil Selfie atau Unggah Foto
                      </p>
                      <p className="text-[11px] text-[var(--warna-teks-muted)]">
                        JPG, PNG, WebP, atau GIF (maks. 5 MB) · Disimpan aman di ImageKit.io
                      </p>
                    </div>
                  </>
                )}
              </button>
            )}

            {uploadError && <Alert variant="error">{uploadError}</Alert>}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={uploadingFoto}
              onClick={() => fileInputRef.current?.click()}
              className="w-full justify-center"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{fotoUrl ? 'Unggah Ulang Foto' : 'Pilih dari Kamera / Galeri'}</span>
            </Button>
          </Card>
        </div>

        <Card className="overflow-hidden">
          <div className="border-b border-[var(--warna-border)] px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Riwayat Presensi Anda ({myRecords.length})
            </h2>
          </div>
          {myRecords.length === 0 ? (
            <p className="p-6 text-center text-xs text-[var(--warna-teks-muted)]">
              Belum ada riwayat presensi tercatat.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                    <th className="px-4 py-2.5 font-semibold">Foto</th>
                    <th className="px-4 py-2.5 font-semibold">Waktu (WIB)</th>
                    <th className="px-4 py-2.5 font-semibold">Jenis & Status</th>
                    <th className="px-4 py-2.5 font-semibold">Koordinat & Lokasi</th>
                    <th className="px-4 py-2.5 font-semibold">Catatan</th>
                    <th className="w-20 px-4 py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--warna-border)]">
                  {myRecords.map((item) => (
                    <tr key={item.id} className="hover:bg-[var(--warna-permukaan-sekunder)]/50">
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewRecord(item)}
                          className="cursor-pointer overflow-hidden rounded-lg border border-[var(--warna-border)]"
                        >
                          <img
                            src={item.fotoUrl}
                            alt={`Foto presensi ${item.tipe}`}
                            className="h-11 w-11 object-cover"
                          />
                        </button>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                        {formatTanggalWaktuWib(item.timestampIso)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={item.tipe === 'masuk' ? 'success' : 'accent'}>
                            {item.tipe === 'masuk' ? 'Masuk' : 'Pulang'}
                          </Badge>
                          <span className="text-[11px] text-[var(--warna-teks-muted)]">
                            {STATUS_KERJA_LABELS[item.statusKerja]}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-[var(--warna-teks-utama)]">
                          {item.alamatRingkas || 'Lokasi GPS'}
                        </p>
                        <a
                          href={buildGoogleMapsPointUrl(item.latitude, item.longitude)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--warna-aksen-emas)] hover:underline tabular-nums"
                        >
                          <span>
                            {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                          </span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-2.5 text-[var(--warna-teks-muted)]">
                        {item.catatan || '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteRecord(item)}
                          aria-label="Hapus presensi"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[var(--warna-error)]" aria-hidden="true" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={Boolean(previewRecord)}
        onClose={() => setPreviewRecord(null)}
        title="Detail Foto Presensi"
        size="md"
      >
        {previewRecord && (
          <div className="space-y-3">
            <img
              src={previewRecord.fotoUrl}
              alt={`Foto ${previewRecord.tipe} ${previewRecord.userNama}`}
              className="max-h-[60vh] w-full rounded-lg border border-[var(--warna-border)] object-contain"
            />
            <div className="text-xs text-[var(--warna-teks-sekunder)] space-y-1">
              <p>
                <strong>{PRESENSI_TIPE_LABELS[previewRecord.tipe]}</strong> ·{' '}
                {STATUS_KERJA_LABELS[previewRecord.statusKerja]}
              </p>
              <p>{formatTanggalWaktuWib(previewRecord.timestampIso)}</p>
              <p>
                Koordinat: {previewRecord.latitude.toFixed(6)},{' '}
                {previewRecord.longitude.toFixed(6)}
                {previewRecord.accuracyMeters
                  ? ` (±${previewRecord.accuracyMeters} m)`
                  : ''}
              </p>
              {previewRecord.catatan && <p>Catatan: {previewRecord.catatan}</p>}
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
