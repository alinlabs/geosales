import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { Plus, Settings } from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  BrandLazyLoader,
  Button,
  buttonVariants,
  Card,
  StepperInput,
  useToast,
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
  clampMilestoneProgress,
  computeMilestoneProgressDelta,
  formatMilestoneDate,
  formatMilestoneDeadline,
  formatMilestoneProgressDelta,
  hasMilestoneBeenUpdated,
  loadOrSeedMilestones,
  saveLocalMilestone,
} from '@/services/local-portal-db';
import type { MilestoneChecklistItem } from '@/types/blueprint';

export function meta() {
  return adminNoIndexMeta('Detail & Riwayat Milestone');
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

export default function AdminMilestoneDetailPage({
  loaderData,
}: Route.ComponentProps) {
  const { user, items: initialSeed, canWrite } = loaderData;
  const { id } = useParams();
  const { pushFeedback } = useToast();

  const [loading, setLoading] = useState(true);
  const [item, setItem] = useState<MilestoneChecklistItem | null>(null);
  const [showProgressForm, setShowProgressForm] = useState(false);
  const [progresText, setProgresText] = useState('0');
  const [catatanText, setCatatanText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    loadOrSeedMilestones(initialSeed)
      .then((loaded) => {
        if (!active) return;
        const found = loaded.find((m) => m.id === id) ?? null;
        setItem(found);
        if (found) {
          setProgresText(String(clampMilestoneProgress(found.progresPersen)));
        }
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
              : 'Gagal memuat detail milestone dari SQL D1.',
        });
      });
    return () => {
      active = false;
    };
  }, [initialSeed, id, pushFeedback]);

  useSqlRealtimeSubscription(['pencapaian'], () => {
    const snap = d1RealtimeCache.getCachedSnapshot('pencapaian');
    if (!snap || !id) return;
    const latest = snap.find((m) => m.id === id) ?? null;
    if (latest) {
      setItem(latest);
      if (!showProgressForm) {
        setProgresText(String(clampMilestoneProgress(latest.progresPersen)));
      }
    }
  });

  const historyList = item?.riwayat ?? [];
  const isUpdated = item
    ? historyList.length > 0 || hasMilestoneBeenUpdated(item)
    : false;
  const currentProgress = item
    ? clampMilestoneProgress(item.progresPersen)
    : 0;
  const effectiveProgress = clampMilestoneProgress(
    progresText === '' ? 0 : progresText,
  );
  const isDirty = item
    ? effectiveProgress !== currentProgress || catatanText.trim().length > 0
    : false;

  function handleToggleProgressForm() {
    if (!item) return;
    setShowProgressForm((prev) => {
      const next = !prev;
      if (next) {
        setProgresText(String(clampMilestoneProgress(item.progresPersen)));
        setCatatanText('');
      }
      return next;
    });
  }

  async function handleSaveProgress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item || !canWrite || isSaving) return;

    const updated = appendMilestoneProgressUpdate(item, {
      progresPersen: effectiveProgress,
      catatanPencapaian: catatanText.trim(),
      olehNama: user.nama,
    });

    setIsSaving(true);
    try {
      await saveLocalMilestone(updated);
      setItem(updated);
      setProgresText(String(clampMilestoneProgress(updated.progresPersen)));
      setCatatanText('');
      setShowProgressForm(false);
      setIsSaving(false);
      pushFeedback({
        ok: true,
        mediaKind: 'update',
        message: `Progres diperbarui ke ${clampMilestoneProgress(updated.progresPersen)}% dan tercatat ke riwayat.`,
      });
    } catch (err) {
      setIsSaving(false);
      pushFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan progres milestone ke SQL D1.',
      });
    }
  }

  return (
    <AdminLayout
      user={user}
      backHref="/admin/milestone"
      backLabel="Kembali ke Target & Milestone"
      title={item ? item.judul : 'Detail Milestone'}
      subtitle={
        item ? item.fase : 'Ringkasan target dan riwayat perubahan progres'
      }
      actions={
        !loading && item ? (
          <div className="flex items-center gap-3">
            <span
              className="text-sm font-semibold tabular-nums text-[var(--warna-teks-utama)]"
              data-testid="milestone-header-progress"
            >
              {currentProgress}%
            </span>
            {canWrite && (
              <Link
                to={`/admin/milestone/ubah/${item.id}`}
                state={{
                  backTo: `/admin/milestone/${item.id}`,
                  backLabel: 'Kembali ke Detail Milestone',
                }}
                aria-label="Ubah Detail"
                title="Ubah Detail"
                data-testid="btn-edit-milestone-detail"
                className="inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border)] p-0 text-[var(--warna-teks-sekunder)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        ) : undefined
      }
    >
      {loading ? (
        <div className="flex min-h-[240px] flex-1 items-center justify-center">
          <BrandLazyLoader mode="block" size="md" label="Memuat detail dan riwayat milestone..." />
        </div>
      ) : !item ? (
        <Card className="space-y-4 p-8 text-center">
          <p className="text-sm text-[var(--warna-teks-sekunder)]">
            Target milestone tidak ditemukan atau sudah dihapus.
          </p>
          <div>
            <Link
              to="/admin/milestone"
              className={buttonVariants({ variant: 'outline' })}
            >
              Kembali ke Target &amp; Milestone
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          <dl
            className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4"
            data-testid="milestone-detail-stats"
          >
            <Card className="p-4">
              <dt className="text-xs text-[var(--warna-teks-muted)]">
                {isUpdated ? 'Diperbaharui' : 'Dibuat'}
              </dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                {formatMilestoneDate(
                  isUpdated
                    ? item.updatedAtIso
                    : (item.createdAtIso ?? item.updatedAtIso),
                )}
              </dd>
            </Card>
            <Card className="p-4">
              <dt className="text-xs text-[var(--warna-teks-muted)]">
                Deadline
              </dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-[var(--warna-teks-utama)]">
                {formatMilestoneDeadline(item.targetWaktu)}
              </dd>
            </Card>
            <Card className="p-4">
              <dt className="text-xs text-[var(--warna-teks-muted)]">PIC</dt>
              <dd className="mt-1 text-base font-semibold text-[var(--warna-teks-utama)]">
                {item.pic}
              </dd>
            </Card>
          </dl>

          <section aria-labelledby="judul-riwayat-milestone" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="judul-riwayat-milestone"
                className="text-sm font-semibold text-[var(--warna-teks-utama)]"
              >
                Riwayat Pembaruan Progres ({historyList.length})
              </h2>

              {canWrite && (
                <Button
                  type="button"
                  variant={showProgressForm ? 'outline' : 'primary'}
                  size="sm"
                  onClick={handleToggleProgressForm}
                  aria-expanded={showProgressForm}
                  aria-controls="form-update-progres-detail"
                  data-testid="btn-toggle-progress-form"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Progress</span>
                </Button>
              )}
            </div>

            {canWrite && showProgressForm && (
              <Card className="p-4">
                <form
                  id="form-update-progres-detail"
                  onSubmit={handleSaveProgress}
                  className="flex flex-col gap-3 sm:flex-row sm:items-end"
                  noValidate
                >
                  <div className="w-full shrink-0 sm:w-44">
                    <StepperInput
                      id="detail-progres-input"
                      label="Progress"
                      name="progresPersen"
                      min={0}
                      max={100}
                      step={1}
                      size="sm"
                      value={progresText}
                      onValueChange={(_, rawText) => setProgresText(rawText)}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor="detail-catatan-input"
                      className="block text-[11px] font-normal text-[var(--warna-teks-muted)]"
                    >
                      Catatan
                    </label>
                    <input
                      id="detail-catatan-input"
                      name="catatanPencapaian"
                      type="text"
                      value={catatanText}
                      onChange={(e) => setCatatanText(e.target.value)}
                      placeholder="Tulis pembaruan progres (akan tercatat ke riwayat)"
                      className="mt-1 h-9 w-full rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-2.5 text-[13px] text-[var(--warna-teks-utama)] placeholder:text-[var(--warna-teks-muted)]/80 transition-colors outline-none hover:border-[var(--warna-border-kuat)] focus:border-[var(--warna-aksen-emas)]"
                    />
                  </div>

                  <div className="shrink-0">
                    <Button
                      type="submit"
                      variant={isDirty ? 'primary' : 'outline'}
                      size="sm"
                      isLoading={isSaving}
                      className="w-full justify-center sm:w-auto"
                    >
                      Update
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {historyList.length === 0 ? (
              <Card className="p-6 text-center text-xs text-[var(--warna-teks-muted)]">
                Belum ada riwayat perubahan progres. Klik tombol + Progress di atas untuk menambahkan pembaruan pertama.
              </Card>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
                <table
                  className="w-full border-collapse text-left text-xs tabular-nums"
                  data-testid="milestone-history-table"
                >
                  <thead>
                    <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                      <th className="w-32 px-4 py-3 font-semibold whitespace-nowrap">
                        Progress
                      </th>
                      <th className="px-4 py-3 font-semibold">Catatan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyList.map((entry) => {
                      const prev =
                        typeof entry.previousProgresPersen === 'number'
                          ? clampMilestoneProgress(entry.previousProgresPersen)
                          : 0;
                      const curr = clampMilestoneProgress(entry.progresPersen);
                      const delta = computeMilestoneProgressDelta(curr, prev);
                      const deltaLabel = formatMilestoneProgressDelta(
                        curr,
                        prev,
                      );
                      const deltaColor =
                        delta > 0
                          ? 'text-[var(--warna-sukses)]'
                          : delta < 0
                            ? 'text-[var(--warna-error)]'
                            : 'text-[var(--warna-teks-muted)]';

                      return (
                        <tr
                          key={entry.id}
                          className="border-b border-[var(--warna-border)] last:border-b-0"
                        >
                          <td
                            className={`px-4 py-3 whitespace-nowrap font-semibold ${deltaColor}`}
                            title={`Dari ${prev}% menjadi ${curr}%`}
                          >
                            {deltaLabel}
                          </td>
                          <td className="px-4 py-3 text-[var(--warna-teks-sekunder)]">
                            {entry.catatanPencapaian || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
