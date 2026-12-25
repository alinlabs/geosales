import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Alert,
  BrandLazyLoader,
  Button,
  buttonVariants,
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
  resolveAdminBackTarget,
} from '@/lib/keamanan/admin-route-guard';
import {
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  dateInputToIsoTimestamp,
  getTodayIsoDate,
  isoTimestampToDateInput,
} from '@/lib/utilitas/date-input';
import { normalizeNoteImages } from '@/lib/utilitas/catatan-gambar';
import { deleteImageKitAssetsBatch } from '@/lib/utilitas/imagekit-client';
import type { ImageKitAssetRef } from '@/lib/utilitas/imagekit-crud';
import { listCatatanUmumForAdmin } from '@/services/blueprint-portal-store';
import {
  deleteLocalNoteImageBinary,
  loadOrSeedNotes,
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
  return adminNoIndexMeta('Ubah Catatan Umum');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'notes:write');
  const res = listCatatanUmumForAdmin(session, { kategori: 'semua', q: '' });
  const health = getCloudflareWorkerUrl()
    ? await fetchWorkerHealthStatus()
    : null;
  return {
    user: session.user,
    items: res.ok ? res.items : [],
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

export default function AdminCatatanUbahPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, items: initialSeed, remoteUploadEnabled } = loaderData;
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const backTarget = resolveAdminBackTarget({
    state: location.state,
    fallbackHref: '/admin/catatan',
    fallbackLabel: 'Kembali ke Catatan Umum',
    allowedPrefix: '/admin/catatan',
  });

  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState<CatatanUmumRecord | null>(null);
  const [judul, setJudul] = useState('');
  const [tanggalDibuat, setTanggalDibuat] = useState(() => getTodayIsoDate());
  const [kategori, setKategori] =
    useState<CatatanUmumKategori>('Rapat & Koordinasi');
  const [isi, setIsi] = useState('');
  const [status, setStatus] = useState<CatatanUmumStatus>('terbuka');
  const [gambar, setGambar] = useState<CatatanUmumGambar[]>([]);
  const [persistedImageIds, setPersistedImageIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [removedRemoteImages, setRemovedRemoteImages] = useState<
    ImageKitAssetRef[]
  >([]);
  const [removedMediaIds, setRemovedMediaIds] = useState<string[]>([]);
  const [addedMediaIds, setAddedMediaIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadOrSeedNotes(initialSeed)
      .then((loaded) => {
        if (!active) return;
        const found = loaded.find((item) => item.id === id) ?? null;
        setTarget(found);
        if (found) {
          setJudul(found.judul);
          setTanggalDibuat(
            isoTimestampToDateInput(found.createdAtIso || found.updatedAtIso) ||
              getTodayIsoDate(),
          );
          setKategori(found.kategori);
          setIsi(found.isi);
          setStatus(found.status);
          const normalizedImgs = normalizeNoteImages(found.gambar);
          setGambar(normalizedImgs);
          setPersistedImageIds(new Set(normalizedImgs.map((img) => img.id)));
          setRemovedRemoteImages([]);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal memuat catatan dari SQL D1.',
        );
      });
    return () => {
      active = false;
    };
  }, [initialSeed, id]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!target || isSaving) return;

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

    const cleanKategori = kategori.trim() || 'Umum';
    const { prioritas: _legacyPrioritas, ...restTarget } =
      target as CatatanUmumRecord & { prioritas?: unknown };
    void _legacyPrioritas;
    const updated: CatatanUmumRecord = {
      ...restTarget,
      judul: cleanJudul,
      kategori: cleanKategori,
      isi: cleanIsi,
      disematkan: Boolean(target.disematkan),
      status,
      gambar: gambar.length > 0 ? gambar : undefined,
      createdAtIso: dateInputToIsoTimestamp(
        tanggalDibuat,
        target.createdAtIso || target.updatedAtIso,
      ),
      updatedAtIso: new Date().toISOString(),
    };

    setIsSaving(true);
    setErrorMsg(null);
    try {
      await saveLocalNote(updated);
      if (removedRemoteImages.length > 0) {
        const stillUsedKeys = new Set(
          gambar.flatMap((img) => [img.fileId?.trim(), img.url?.trim()].filter(Boolean)),
        );
        const toDelete = removedRemoteImages.filter(
          (ref) =>
            !(ref.fileId && stillUsedKeys.has(ref.fileId.trim())) &&
            !(ref.url && stillUsedKeys.has(ref.url.trim())),
        );
        if (toDelete.length > 0) {
          await deleteImageKitAssetsBatch('/api/admin/catatan-gambar', toDelete);
        }
      }
      if (removedMediaIds.length > 0) {
        const stillUsed = new Set(
          gambar
            .map((img) => img.mediaId)
            .filter((mid): mid is string => Boolean(mid)),
        );
        await Promise.all(
          removedMediaIds
            .filter((mid) => !stillUsed.has(mid))
            .map((mid) => deleteLocalNoteImageBinary(mid)),
        );
      }
      const firstImg = gambar.find((img) => Boolean(img.url)) ?? gambar[0];
      navigate(`/admin/catatan/${updated.id}`, {
        state: {
          feedback: {
            ok: true,
            title: 'Catatan Diperbarui',
            message: `Catatan "${updated.judul}" diperbarui.`,
            imageUrl: firstImg?.url ?? null,
            fileName: firstImg?.fileName ?? null,
            mimeType: firstImg?.mimeType ?? null,
            mediaKind: firstImg?.url ? 'image' : 'update',
          },
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pembaruan catatan ke SQL D1.',
      );
      setIsSaving(false);
    }
  }

  const formId = 'form-catatan-ubah';

  return (
    <AdminLayout
      user={user}
      backHref={backTarget.href}
      backLabel={backTarget.label}
      title="Ubah Catatan"
      subtitle="Edit isi catatan"
      fullWidth
      bottomBar={
        !loading && target ? (
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="sm"
            isLoading={isSaving}
            className="w-full justify-center"
          >
            Simpan Perubahan
          </Button>
        ) : undefined
      }
    >
      <div className="w-full space-y-4">
        {errorMsg && (
          <Alert variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </Alert>
        )}

        {loading ? (
          <div className="flex min-h-[240px] flex-1 items-center justify-center">
            <BrandLazyLoader mode="block" size="md" label="Memuat catatan..." />
          </div>
        ) : !target ? (
          <Card className="space-y-4 p-8 text-center">
            <p className="text-sm text-[var(--warna-teks-sekunder)]">
              Catatan tidak ditemukan atau sudah dihapus.
            </p>
            <div>
              <Link
                to="/admin/catatan"
                className={buttonVariants({ variant: 'outline' })}
              >
                Kembali ke Catatan Umum
              </Link>
            </div>
          </Card>
        ) : (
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
                  allowCustomValue
                  customOptionLabel={(val) => `Buat kategori baru: "${val}"`}
                  onChange={(e) =>
                    setKategori(e.target.value as CatatanUmumKategori)
                  }
                  options={
                    KATEGORI_OPTIONS.some((o) => o.value === kategori) || !kategori
                      ? KATEGORI_OPTIONS
                      : [...KATEGORI_OPTIONS, { value: kategori, label: kategori }]
                  }
                />
              </div>

              <Input
                label="Judul Catatan"
                name="judul"
                required
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
              />

              <Textarea
                label="Isi Catatan"
                name="isi"
                required
                rows={6}
                value={isi}
                onChange={(e) => setIsi(e.target.value)}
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
                isPersistedImage={(img) => persistedImageIds.has(img.id)}
                onRemoteImageRemoved={(img) => {
                  setRemovedRemoteImages((prev) => [
                    ...prev,
                    { fileId: img.fileId, url: img.url },
                  ]);
                }}
                onBinaryAdded={(mediaId) => {
                  setAddedMediaIds((prev) => [...prev, mediaId]);
                }}
                onBinaryRemoved={(mediaId) => {
                  if (addedMediaIds.includes(mediaId)) {
                    void deleteLocalNoteImageBinary(mediaId);
                    setAddedMediaIds((prev) => prev.filter((id) => id !== mediaId));
                  } else {
                    setRemovedMediaIds((prev) =>
                      prev.includes(mediaId) ? prev : [...prev, mediaId],
                    );
                  }
                }}
              />
            </form>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
