import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Eye, ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Route } from './+types/route';
import {
  ActionMenu,
  AdminLayout,
  Badge,
  Button,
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
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import { getNoteImageCount } from '@/lib/utilitas/catatan-gambar';
import { deleteImageKitAssetsBatch } from '@/lib/utilitas/imagekit-client';
import { listCatatanUmumForAdmin } from '@/services/blueprint-portal-store';
import {
  deleteLocalNote,
  loadOrSeedNotes,
} from '@/services/local-portal-db';
import type {
  CatatanUmumKategori,
  CatatanUmumRecord,
} from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Catatan Umum Tim Internal');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'notes:read');
  const url = new URL(request.url);
  const kategori = url.searchParams.get('kategori') ?? 'semua';
  const q = url.searchParams.get('q') ?? '';
  const res = listCatatanUmumForAdmin(session, { kategori, q });
  return {
    user: session.user,
    items: res.ok ? res.items : [],
    canWrite: canPerformAdminAction(session.user, 'notes:write'),
  };
}

const KATEGORI_OPTIONS: { value: CatatanUmumKategori; label: string }[] = [
  { value: 'Rapat & Koordinasi', label: 'Rapat & Koordinasi' },
  { value: 'Keputusan Manajemen', label: 'Keputusan Manajemen' },
  { value: 'Operasional Lapangan', label: 'Operasional Lapangan' },
  { value: 'Tindak Lanjut Klien', label: 'Tindak Lanjut Klien' },
  { value: 'Umum', label: 'Umum' },
];

export default function AdminCatatanUmumPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, items: initialSeed, canWrite } = loaderData;
  const location = useLocation();
  const { pushFeedback } = useToast();

  const [items, setItems] = useState<CatatanUmumRecord[]>(initialSeed);
  const [isSaving, setIsSaving] = useState(false);

  const [filterKategori, setFilterKategori] = useState('semua');
  const [searchText, setSearchText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CatatanUmumRecord | null>(
    null,
  );

  useEffect(() => {
    const state = location.state as {
      feedback?: RichFeedbackPayload;
    } | null;
    if (state?.feedback) {
      pushFeedback(state.feedback);
      if (window.history.state) {
        window.history.replaceState(
          { ...window.history.state, usr: null },
          '',
        );
      }
    }
  }, [location.state, pushFeedback]);

  useEffect(() => {
    let active = true;
    loadOrSeedNotes().then((loaded) => {
      if (active) {
        setItems(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useSqlRealtimeSubscription(['catatan'], () => {
    const snap = d1RealtimeCache.getCachedSnapshot('catatan');
    if (snap) {
      setItems(snap);
    }
  });

  async function handleConfirmDelete() {
    if (!canWrite || !deleteTarget || isSaving) return;
    setIsSaving(true);
    const remoteTargets = (deleteTarget.gambar ?? [])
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
      await deleteLocalNote(deleteTarget.id);
      const removedTitle = deleteTarget.judul;
      setItems((prev) => prev.filter((n) => n.id !== deleteTarget.id));
      setDeleteTarget(null);
      pushFeedback({
        ok: !remoteWarning,
        mediaKind: 'delete',
        message: `Catatan "${removedTitle}" dihapus dari SQL D1.${remoteWarning}`,
      });
    } catch (err) {
      setDeleteTarget(null);
      pushFeedback({
        ok: false,
        mediaKind: 'delete',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menghapus catatan dari SQL D1.',
      });
    } finally {
      setIsSaving(false);
    }
  }

  const visibleItems = items.filter((item) => {
    if (filterKategori !== 'semua' && item.kategori !== filterKategori)
      return false;
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      return (
        item.judul.toLowerCase().includes(q) ||
        item.isi.toLowerCase().includes(q) ||
        item.ditulisOlehNama.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Internal', href: '/admin' },
        { label: 'Catatan Umum' },
      ]}
      title="Catatan"
      subtitle="Notulensi & pengingat"
      headerSearch={{
        value: searchText,
        onChange: setSearchText,
        placeholder: 'Cari judul, isi, atau penulis catatan...',
        filters: [
          {
            id: 'catatan-kategori',
            label: 'Filter Kategori',
            value: filterKategori,
            defaultValue: 'semua',
            onChange: setFilterKategori,
            options: [
              { value: 'semua', label: 'Semua Kategori' },
              ...KATEGORI_OPTIONS,
            ],
          },
        ],
      }}
      actions={
        canWrite ? (
          <Link
            to="/admin/catatan/tambah"
            data-testid="btn-tambah-catatan"
            aria-label="Tambah catatan"
            title="Tambah catatan"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] whitespace-nowrap transition-colors duration-150 hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] sm:h-9 sm:w-auto sm:gap-2 sm:px-3"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Tambah</span>
          </Link>
        ) : undefined
      }
    >
      {visibleItems.length === 0 ? (
        <Card className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
          Belum ada catatan umum yang tersimpan. Klik tombol Tambah untuk mencatat poin rapat atau keputusan operasional tim.
        </Card>
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          {visibleItems.map((note) => {
            const imageCount = getNoteImageCount(note);
            return (
              <Card
                key={note.id}
                className="p-3.5 transition-colors hover:border-[var(--warna-border-kuat)] sm:p-5"
                data-testid={`catatan-card-${note.id}`}
              >
                <div className="flex items-start justify-between gap-2 sm:gap-3">
                  <div className="min-w-0 space-y-0.5 sm:space-y-1">
                    <div
                      className="flex flex-wrap items-center gap-1.5 text-[11px] sm:gap-2 sm:text-xs"
                      data-testid={`catatan-meta-${note.id}`}
                    >
                      <span className="whitespace-nowrap tabular-nums text-[var(--warna-teks-muted)]">
                        {formatTanggalSingkatWib(
                          note.createdAtIso || note.updatedAtIso,
                        )}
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
                    <h3 className="text-sm font-semibold leading-snug text-[var(--warna-teks-utama)] sm:text-base">
                      <Link
                        to={`/admin/catatan/${note.id}`}
                        className="transition-colors hover:text-[var(--warna-aksen-emas)]"
                      >
                        {note.judul}
                      </Link>
                    </h3>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {imageCount > 0 && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--warna-teks-muted)] tabular-nums"
                        title={`${imageCount} lampiran gambar`}
                        aria-label={`${imageCount} lampiran gambar`}
                      >
                        <ImageIcon
                          className="h-3.5 w-3.5 text-[var(--warna-aksen-emas)]"
                          aria-hidden="true"
                        />
                        <span>{imageCount}</span>
                      </span>
                    )}
                    <Badge
                      variant={
                        note.status === 'selesai'
                          ? 'success'
                          : note.status === 'arsip'
                            ? 'default'
                            : 'accent'
                      }
                    >
                      {note.status === 'terbuka'
                        ? 'Aktif'
                        : note.status === 'selesai'
                          ? 'Selesai'
                          : 'Arsip'}
                    </Badge>

                    <ActionMenu
                      ariaLabel={`Aksi untuk ${note.judul}`}
                      items={[
                        {
                          label: 'Lihat Detail',
                          href: `/admin/catatan/${note.id}`,
                          icon: Eye,
                        },
                        ...(canWrite
                          ? [
                              {
                                label: 'Ubah',
                                href: `/admin/catatan/ubah/${note.id}`,
                                icon: Pencil,
                              },
                              {
                                label: 'Hapus',
                                icon: Trash2,
                                variant: 'danger' as const,
                                onClick: () => setDeleteTarget(note),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Konfirmasi Hapus Catatan"
        description={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus catatan "${deleteTarget.judul}"?`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isSaving}
          onClick={handleConfirmDelete}
        >
          Ya, Hapus Catatan
        </Button>
      </Modal>
    </AdminLayout>
  );
}
