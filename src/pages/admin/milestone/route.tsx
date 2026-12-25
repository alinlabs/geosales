import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Plus } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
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
import { listMilestonesForAdmin } from '@/services/blueprint-portal-store';
import {
  appendMilestoneProgressUpdate,
  computeMilestoneSummary,
  deleteLocalMilestone,
  deriveMilestoneStatusFromProgress,
  loadOrSeedMilestones,
  normalizeMilestoneItem,
  saveLocalMilestone,
} from '@/services/local-portal-db';
import type { MilestoneChecklistItem } from '@/types/blueprint';
import {
  MILESTONE_FASE_OPTIONS,
  MilestoneCard,
} from './components/milestone-card';

export function meta() {
  return adminNoIndexMeta('Target Pencapaian & Milestone Checklist');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'operations:read');
  const res = listMilestonesForAdmin(session);
  return {
    user: session.user,
    items: res.ok ? res.items : [],
    canWrite: canPerformAdminAction(session.user, 'operations:write'),
  };
}

export default function AdminMilestonePage({
  loaderData,
}: Route.ComponentProps) {
  const { user, items: initialSeed, canWrite } = loaderData;
  const location = useLocation();
  const { pushFeedback } = useToast();

  const [items, setItems] = useState<MilestoneChecklistItem[]>(() =>
    initialSeed.map(normalizeMilestoneItem),
  );
  const [searchText, setSearchText] = useState('');
  const [filterFase, setFilterFase] = useState<string>('semua');
  const [filterStatus, setFilterStatus] = useState<string>('semua');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [deleteTarget, setDeleteTarget] =
    useState<MilestoneChecklistItem | null>(null);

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
    loadOrSeedMilestones().then((loaded) => {
      if (active) {
        setItems(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useSqlRealtimeSubscription(['pencapaian'], () => {
    const snap = d1RealtimeCache.getCachedSnapshot('pencapaian');
    if (snap) {
      setItems(snap.map(normalizeMilestoneItem));
    }
  });

  const summary = useMemo(() => computeMilestoneSummary(items), [items]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return items.filter((item) => {
      if (filterFase !== 'semua' && item.fase !== filterFase) return false;
      const derivedStatus = deriveMilestoneStatusFromProgress(
        item.progresPersen,
      );
      if (filterStatus !== 'semua' && derivedStatus !== filterStatus) {
        return false;
      }
      if (q) {
        return (
          item.judul.toLowerCase().includes(q) ||
          item.deskripsi.toLowerCase().includes(q) ||
          item.pic.toLowerCase().includes(q) ||
          item.fase.toLowerCase().includes(q) ||
          item.targetWaktu.toLowerCase().includes(q) ||
          item.buktiPencapaian.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, searchText, filterFase, filterStatus]);

  async function handleSaveProgress(
    target: MilestoneChecklistItem,
    payload: { progresPersen: number; catatanPencapaian: string },
  ) {
    if (!canWrite || savingId) return;

    const updated = appendMilestoneProgressUpdate(target, {
      progresPersen: payload.progresPersen,
      catatanPencapaian: payload.catatanPencapaian,
      olehNama: user.nama,
    });

    setSavingId(updated.id);
    try {
      await saveLocalMilestone(updated);
      setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      const statusLabel =
        updated.status === 'tercapai'
          ? 'Tercapai'
          : updated.status === 'proses'
            ? 'Berjalan'
            : 'Belum Mulai';
      pushFeedback({
        ok: true,
        mediaKind: 'update',
        message: `Progres "${updated.judul}" disimpan ke SQL D1 (${statusLabel} · ${updated.progresPersen}%).`,
      });
    } catch (err) {
      pushFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan progres milestone ke SQL D1.',
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!canWrite || !deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteLocalMilestone(deleteTarget.id);
      const removedJudul = deleteTarget.judul;
      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      setDeleteTarget(null);
      pushFeedback({
        ok: true,
        mediaKind: 'delete',
        message: `Milestone "${removedJudul}" dihapus dari SQL D1.`,
      });
    } catch (err) {
      setDeleteTarget(null);
      pushFeedback({
        ok: false,
        mediaKind: 'delete',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menghapus milestone dari SQL D1.',
      });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Internal', href: '/admin' },
        { label: 'Target & Milestone' },
      ]}
      title="Milestone"
      subtitle="Checklist target"
      headerSearch={{
        value: searchText,
        onChange: setSearchText,
        placeholder: 'Cari target, PIC, kategori, deadline, atau bukti...',
        filters: [
          {
            id: 'milestone-fase',
            label: 'Filter Kategori',
            value: filterFase,
            defaultValue: 'semua',
            onChange: setFilterFase,
            options: [
              { value: 'semua', label: 'Semua Kategori' },
              ...MILESTONE_FASE_OPTIONS,
            ],
          },
          {
            id: 'milestone-status',
            label: 'Filter Status',
            value: filterStatus,
            defaultValue: 'semua',
            onChange: setFilterStatus,
            options: [
              { value: 'semua', label: 'Semua Status' },
              { value: 'tercapai', label: 'Tercapai' },
              { value: 'proses', label: 'Sedang Berjalan' },
              { value: 'belum', label: 'Belum Mulai' },
            ],
          },
        ],
      }}
      actions={
        canWrite ? (
          <Link
            to="/admin/milestone/tambah"
            data-testid="btn-tambah-milestone"
            aria-label="Tambah milestone"
            title="Tambah milestone"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] whitespace-nowrap transition-colors duration-150 hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] sm:h-9 sm:w-auto sm:gap-2 sm:px-3"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Tambah</span>
          </Link>
        ) : undefined
      }
    >
      <div
        className="grid grid-cols-3 gap-2 sm:gap-4 tabular-nums"
        data-testid="milestone-stat-grid"
      >
        <Card className="p-2.5 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">Target</p>
          <p
            className="mt-0.5 text-lg font-semibold text-[var(--warna-teks-utama)] sm:mt-1 sm:text-xl"
            data-testid="stat-target"
          >
            {summary.total}
          </p>
        </Card>
        <Card className="p-2.5 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">Tercapai</p>
          <p
            className="mt-0.5 text-lg font-semibold text-[var(--warna-sukses)] sm:mt-1 sm:text-xl"
            data-testid="stat-tercapai"
          >
            {summary.tercapai}
          </p>
        </Card>
        <Card className="p-2.5 sm:p-4">
          <p className="text-[11px] text-[var(--warna-teks-muted)] sm:text-xs">Berjalan</p>
          <p
            className="mt-0.5 text-lg font-semibold text-[var(--warna-peringatan)] sm:mt-1 sm:text-xl"
            data-testid="stat-berjalan"
          >
            {summary.proses}
          </p>
        </Card>
      </div>

      <div className="space-y-3 sm:space-y-4">
        {filtered.length === 0 ? (
          <Card className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
            Tidak ada target milestone yang cocok dengan pencarian atau filter.
          </Card>
        ) : (
          filtered.map((item) => (
            <MilestoneCard
              key={item.id}
              item={item}
              canWrite={canWrite}
              isSaving={savingId === item.id}
              onSaveProgress={handleSaveProgress}
              onRequestDelete={setDeleteTarget}
            />
          ))
        )}
      </div>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Konfirmasi Hapus Milestone"
        description={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus milestone "${deleteTarget.judul}"?`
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
          Ya, Hapus Milestone
        </Button>
      </Modal>
    </AdminLayout>
  );
}
