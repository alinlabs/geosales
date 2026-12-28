import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Pencil, Trash2 } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Badge,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
  Modal,
  useToast,
  type RichFeedbackPayload,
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
import {
  formatTanggalSingkatWib,
  formatTanggalWaktuWib,
} from '@/lib/utilitas/tanggal';
import { deleteImageKitAssetsBatch } from '@/lib/utilitas/imagekit-client';
import { listCatatanUmumForAdmin } from '@/services/blueprint-portal-store';
import { deleteLocalNote, loadOrSeedNotes } from '@/services/local-portal-db';
import type { CatatanUmumRecord } from '@/types/blueprint';
import { CatatanGambarGallery } from '../components/catatan-gambar-gallery';

export function meta() {
  return adminNoIndexMeta('Detail Catatan Umum');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'notes:read');
  const res = listCatatanUmumForAdmin(session, { kategori: 'semua', q: '' });
  return {
    user: session.user,
    canWrite: canPerformAdminAction(session.user, 'notes:write'),
    items: res.ok ? res.items : [],
  };
}

export default function AdminCatatanDetailPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, canWrite, items: initialSeed } = loaderData;
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { pushFeedback } = useToast();

  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<CatatanUmumRecord[]>(initialSeed);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const state = location.state as {
      feedback?: RichFeedbackPayload;
    } | null;
    if (state?.feedback) {
      pushFeedback(state.feedback);
      if (window.history.state) {
        window.history.replaceState({ ...window.history.state, usr: null }, '');
      }
    }
  }, [location.state, pushFeedback]);

  useEffect(() => {
    let active = true;
    loadOrSeedNotes(initialSeed)
      .then((loaded) => {
        if (!active) return;
        setNotes(loaded);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        pushFeedback({
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Gagal memuat detail catatan dari SQL D1.',
        });
      });
    return () => {
      active = false;
    };
  }, [initialSeed, pushFeedback]);

  useSqlRealtimeSubscription(['catatan'], () => {
    const snap = d1RealtimeCache.getCachedSnapshot('catatan');
    if (snap) {
      setNotes(snap);
    }
  });

  const note = useMemo(
    () => notes.find((item) => item.id === id) ?? null,
    [notes, id],
  );

  const images = note?.gambar ?? [];
  const tanggalUtama = note
    ? formatTanggalSingkatWib(note.createdAtIso || note.updatedAtIso)
    : '-';
  const waktuDiperbarui = note
    ? formatTanggalWaktuWib(note.updatedAtIso || note.createdAtIso, {
        shortMonth: true,
      })
    : '-';

  async function handleConfirmDelete() {
    if (!canWrite || !note || isDeleting) return;
    setIsDeleting(true);
    const remoteTargets = (note.gambar ?? [])
      .map((img) => ({ fileId: img.fileId, url: img.url }))
      .filter((item) => Boolean(item.fileId || item.url));
    let remoteWarning = '';
    if (remoteTargets.length > 0) {
      const delRes = await deleteImageKitAssetsBatch(
        '/api/admin/catatan-gambar',
        remoteTargets,
      );
      if (!delRes.ok) {
        remoteWarning = ` (${delRes.message || 'Sebagian gambar di ImageKit.io gagal dihapus.'})`;
      }
    }
    try {
      await deleteLocalNote(note.id);
      navigate('/admin/catatan', {
        state: {
          feedback: {
            ok: !remoteWarning,
            mediaKind: 'delete',
            message: `Catatan "${note.judul}" dihapus.${remoteWarning}`,
          },
        },
      });
    } catch (err) {
      setIsDeleting(false);
      setConfirmDeleteOpen(false);
      pushFeedback({
        ok: false,
        mediaKind: 'delete',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menghapus catatan dari SQL D1.',
      });
    }
  }

  return (
    <AdminLayout
      user={user}
      backHref="/admin/catatan"
      backLabel="Kembali ke Catatan Umum"
      title={note ? note.judul : 'Detail Catatan'}
      subtitle={
        note
          ? `${note.kategori} · ${tanggalUtama}`
          : 'Tampilan lengkap isi catatan dan lampiran gambar'
      }
      fullWidth
      actions={
        !loading && note && canWrite ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hapus</span>
            </Button>
            <Link
              to={`/admin/catatan/ubah/${note.id}`}
              state={{
                backTo: `/admin/catatan/${note.id}`,
                backLabel: 'Kembali ke Detail Catatan',
              }}
              className={buttonVariants({ variant: 'primary', size: 'sm' })}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ubah</span>
            </Link>
          </div>
        ) : undefined
      }
    >
      {loading ? (
        <div className="flex min-h-[240px] flex-1 items-center justify-center">
          <BrandLazyLoader mode="block" size="md" label="Memuat detail catatan..." />
        </div>
      ) : !note ? (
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
        <div className="space-y-5">
          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="whitespace-nowrap tabular-nums text-[var(--warna-teks-muted)]">
                    {tanggalUtama}
                  </span>
                  <span
                    className="text-[var(--warna-teks-muted)]"
                    aria-hidden="true"
                  >
                    ·
                  </span>
                  <span className="font-semibold text-[var(--warna-aksen-emas)]">
                    {note.kategori}
                  </span>
                </div>
                <h2 className="text-xl font-semibold leading-snug text-[var(--warna-teks-utama)]">
                  {note.judul}
                </h2>
              </div>

              <Badge
                variant={
                  note.status === 'selesai'
                    ? 'success'
                    : note.status === 'arsip'
                      ? 'default'
                      : 'accent'
                }
                size="md"
              >
                {note.status === 'terbuka'
                  ? 'Aktif'
                  : note.status === 'selesai'
                    ? 'Selesai'
                    : 'Arsip'}
              </Badge>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                  Ditulis Oleh
                </dt>
                <dd className="mt-1 font-semibold text-[var(--warna-teks-utama)]">
                  {note.ditulisOlehNama}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                  Diperbarui
                </dt>
                <dd className="mt-1 font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                  {waktuDiperbarui}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
                <dt className="text-[11px] text-[var(--warna-teks-muted)]">
                  Lampiran Gambar
                </dt>
                <dd className="mt-1 font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                  {images.length > 0 ? `${images.length} gambar` : 'Tidak ada'}
                </dd>
              </div>
            </dl>

            <section aria-labelledby="judul-isi-catatan" className="space-y-2 pt-1">
              <h3
                id="judul-isi-catatan"
                className="text-xs font-semibold text-[var(--warna-teks-muted)]"
              >
                Isi Catatan
              </h3>
              <div className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 sm:p-5">
                <p
                  className="whitespace-pre-line text-sm leading-relaxed text-[var(--warna-teks-utama)]"
                  data-testid="catatan-detail-isi"
                >
                  {note.isi}
                </p>
              </div>
            </section>
          </Card>

          <section aria-labelledby="judul-gambar-catatan" className="space-y-3">
            <h3
              id="judul-gambar-catatan"
              className="text-sm font-semibold text-[var(--warna-teks-utama)]"
            >
              Gambar Catatan{images.length > 0 ? ` (${images.length})` : ''}
            </h3>
            <CatatanGambarGallery images={images} noteTitle={note.judul} />
          </section>
        </div>
      )}

      <Modal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Konfirmasi Hapus Catatan"
        description={
          note
            ? `Apakah Anda yakin ingin menghapus catatan "${note.judul}" beserta seluruh lampiran gambarnya?`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isDeleting}
          onClick={handleConfirmDelete}
        >
          Ya, Hapus Catatan
        </Button>
      </Modal>
    </AdminLayout>
  );
}
