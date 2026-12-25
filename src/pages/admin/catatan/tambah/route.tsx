import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  Button,
  Card,
  DateInput,
  Input,
  Select,
  Textarea,
} from '@/components';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  dateInputToIsoTimestamp,
  getTodayIsoDate,
} from '@/lib/utilitas/date-input';
import {
  deleteLocalNoteImageBinary,
  saveLocalNote,
} from '@/services/local-portal-db';
import type {
  CatatanUmumGambar,
  CatatanUmumKategori,
  CatatanUmumRecord,
  CatatanUmumStatus,
} from '@/types/blueprint';
import { CatatanGambarUpload } from '../components/catatan-gambar-upload';

export function meta() {
  return adminNoIndexMeta('Tambah Catatan Umum');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'notes:write');
  const health = getCloudflareWorkerUrl()
    ? await fetchWorkerHealthStatus()
    : null;
  return {
    user: session.user,
    remoteUploadEnabled: health
      ? health.imagekitSiap
      : Boolean((process.env.IMAGEKIT_PRIVATE_KEY ?? '').trim()),
  };
}

const KATEGORI_OPTIONS: { value: CatatanUmumKategori; label: string }[] = [
  { value: 'Rapat & Koordinasi', label: 'Rapat & Koordinasi' },
  { value: 'Keputusan Manajemen', label: 'Keputusan Manajemen' },
  { value: 'Operasional Lapangan', label: 'Operasional Lapangan' },
  { value: 'Tindak Lanjut Klien', label: 'Tindak Lanjut Klien' },
  { value: 'Umum', label: 'Umum' },
];

export default function AdminCatatanTambahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, remoteUploadEnabled } = loaderData;
  const navigate = useNavigate();

  const [judul, setJudul] = useState('');
  const [tanggalDibuat, setTanggalDibuat] = useState(() => getTodayIsoDate());
  const [kategori, setKategori] =
    useState<CatatanUmumKategori>('Rapat & Koordinasi');
  const [isi, setIsi] = useState('');
  const [status, setStatus] = useState<CatatanUmumStatus>('terbuka');
  const [gambar, setGambar] = useState<CatatanUmumGambar[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSaving) return;

    const cleanJudul = judul.trim();
    const cleanIsi = isi.trim();
    if (cleanJudul.length < 3 || cleanIsi.length < 3) {
      setErrorMsg('Judul dan isi catatan wajib diisi minimal 3 karakter.');
      return;
    }

    if (!tanggalDibuat.trim()) {
      setErrorMsg('Tanggal dibuat wajib diisi.');
      return;
    }

    const nowIso = new Date().toISOString();
    const createdAtIso = dateInputToIsoTimestamp(tanggalDibuat, nowIso);
    const record: CatatanUmumRecord = {
      id: `note_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`}`,
      judul: cleanJudul,
      kategori,
      isi: cleanIsi,
      disematkan: false,
      status,
      ...(gambar.length > 0 ? { gambar } : {}),
      ditulisOlehUserId: user.id,
      ditulisOlehNama: user.nama,
      createdAtIso,
      updatedAtIso: createdAtIso,
    };

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await saveLocalNote(record);
      const firstImg = gambar.find((img) => Boolean(img.url)) ?? gambar[0];
      navigate('/admin/catatan', {
        state: {
          feedback: {
            ok: true,
            title: 'Catatan Ditambahkan',
            message: `Catatan "${record.judul}" disimpan ke SQL D1.`,
            imageUrl: firstImg?.url ?? null,
            fileName: firstImg?.fileName ?? null,
            mimeType: firstImg?.mimeType ?? null,
            mediaKind: firstImg?.url ? 'image' : 'create',
          },
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan catatan ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  const formId = 'form-catatan-tambah';

  return (
    <AdminLayout
      user={user}
      backHref="/admin/catatan"
      backLabel="Kembali ke Catatan Umum"
      title="Tambah Catatan"
      subtitle="Notulensi baru"
      fullWidth
      bottomBar={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="sm"
          isLoading={isSaving}
          className="w-full justify-center"
        >
          Simpan Catatan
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
              <DateInput
                label="Tanggal Dibuat"
                name="tanggalDibuat"
                required
                value={tanggalDibuat}
                onValueChange={setTanggalDibuat}
              />
              <Select
                label="Kategori"
                name="kategori"
                value={kategori}
                onChange={(e) =>
                  setKategori(e.target.value as CatatanUmumKategori)
                }
                options={KATEGORI_OPTIONS}
              />
            </div>

            <Input
              label="Judul Catatan"
              name="judul"
              required
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Hasil Koordinasi Reaktivasi Rekening & e-Faktur"
            />

            <Textarea
              label="Isi Catatan"
              name="isi"
              required
              rows={6}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              placeholder="Tuliskan poin pembahasan, keputusan, atau hal yang perlu diingat bersama..."
            />

            <Select
              label="Status Tindak Lanjut"
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CatatanUmumStatus)}
              options={[
                { value: 'terbuka', label: 'Terbuka / Aktif' },
                { value: 'selesai', label: 'Selesai Ditindaklanjuti' },
                { value: 'arsip', label: 'Diarsipkan' },
              ]}
            />

            <CatatanGambarUpload
              images={gambar}
              remoteUploadEnabled={remoteUploadEnabled}
              contextTitle={judul}
              onImagesChange={setGambar}
              onBinaryRemoved={(mediaId) => {
                void deleteLocalNoteImageBinary(mediaId);
              }}
            />
          </form>
        </Card>
      </div>
    </AdminLayout>
  );
}
