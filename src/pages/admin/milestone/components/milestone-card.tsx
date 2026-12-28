import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { History, Pencil, Trash2 } from 'lucide-react';
import { ActionMenu, Badge, Button, Card, StepperInput } from '@/components';
import {
  clampMilestoneProgress,
  deriveMilestoneStatusFromProgress,
  formatMilestoneDate,
  formatMilestoneDeadline,
  hasMilestoneBeenUpdated,
} from '@/services/local-portal-db';
import type {
  MilestoneChecklistItem,
  MilestoneFase,
  MilestoneStatus,
} from '@/types/blueprint';

export const MILESTONE_FASE_OPTIONS: { value: MilestoneFase; label: string }[] =
  [
    { value: 'Legalitas & Pajak', label: 'Legalitas & Pajak' },
    {
      value: 'Operasional & Infrastruktur',
      label: 'Operasional & Infrastruktur',
    },
    { value: 'Komersial & 90 Hari', label: 'Komersial & 90 Hari' },
    { value: 'Target Internal', label: 'Target Internal' },
  ];

export function getMilestoneStatusBadgeProps(
  status: MilestoneStatus,
): {
  variant: 'success' | 'warning' | 'default';
  label: string;
} {
  if (status === 'tercapai') {
    return { variant: 'success', label: 'Tercapai' };
  }
  if (status === 'proses') {
    return { variant: 'warning', label: 'Berjalan' };
  }
  return { variant: 'default', label: 'Belum Mulai' };
}

export interface MilestoneCardProps {
  item: MilestoneChecklistItem;
  canWrite: boolean;
  isSaving: boolean;
  onSaveProgress: (
    item: MilestoneChecklistItem,
    payload: { progresPersen: number; catatanPencapaian: string },
  ) => Promise<void>;
  onRequestDelete: (item: MilestoneChecklistItem) => void;
}

export function MilestoneCard({
  item,
  canWrite,
  isSaving,
  onSaveProgress,
  onRequestDelete,
}: MilestoneCardProps) {
  const [progresText, setProgresText] = useState(() =>
    String(clampMilestoneProgress(item.progresPersen)),
  );
  const [catatanText, setCatatanText] = useState('');

  useEffect(() => {
    setProgresText(String(clampMilestoneProgress(item.progresPersen)));
    setCatatanText('');
  }, [item.id, item.updatedAtIso, item.progresPersen]);

  const effectiveProgress = clampMilestoneProgress(
    progresText === '' ? 0 : progresText,
  );
  const effectiveStatus = deriveMilestoneStatusFromProgress(effectiveProgress);
  const badge = getMilestoneStatusBadgeProps(effectiveStatus);
  const historyCount = item.riwayat?.length ?? 0;
  const isUpdated = hasMilestoneBeenUpdated(item);
  const timestampLabel = isUpdated ? 'Diperbaharui' : 'Dibuat';
  const timestampValue = formatMilestoneDate(
    isUpdated ? item.updatedAtIso : (item.createdAtIso ?? item.updatedAtIso),
  );

  const isDirty =
    effectiveProgress !== clampMilestoneProgress(item.progresPersen) ||
    catatanText.trim().length > 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || isSaving) return;

    await onSaveProgress(item, {
      progresPersen: effectiveProgress,
      catatanPencapaian: catatanText.trim(),
    });
  }

  const idPrefix = `ms-${item.id}`;

  return (
    <Card className="p-3.5 space-y-2.5 sm:p-5 sm:space-y-4" data-testid={`milestone-card-${item.id}`}>
      <div className="space-y-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
              {item.fase}
            </p>
            <h3 className="hidden text-base font-semibold leading-snug text-[var(--warna-teks-utama)] sm:block">
              <Link
                to={`/admin/milestone/${item.id}`}
                className="hover:text-[var(--warna-aksen-emas)] transition-colors"
              >
                {item.judul}
              </Link>
            </h3>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Badge
              variant={badge.variant}
              size="md"
              className="tabular-nums shrink-0"
              data-testid={`milestone-badge-${item.id}`}
            >
              {badge.label}
            </Badge>
            <ActionMenu
              ariaLabel={`Aksi untuk ${item.judul}`}
              items={[
                {
                  label:
                    historyCount > 0
                      ? `Lihat Riwayat (${historyCount})`
                      : 'Lihat Riwayat',
                  href: `/admin/milestone/${item.id}`,
                  icon: History,
                },
                ...(canWrite
                  ? [
                      {
                        label: 'Ubah Detail',
                        href: `/admin/milestone/ubah/${item.id}`,
                        icon: Pencil,
                      },
                    ]
                  : []),
                ...(canWrite && item.custom
                  ? [
                      {
                        label: 'Hapus',
                        icon: Trash2,
                        variant: 'danger' as const,
                        onClick: () => onRequestDelete(item),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>

        <h3 className="text-base font-semibold leading-snug text-[var(--warna-teks-utama)] sm:hidden">
          <Link
            to={`/admin/milestone/${item.id}`}
            className="hover:text-[var(--warna-aksen-emas)] transition-colors"
          >
            {item.judul}
          </Link>
        </h3>
      </div>

      <dl
        className="grid grid-cols-3 gap-1.5 pt-0.5 text-[11px] sm:gap-3 sm:pt-1 sm:text-xs"
        data-testid={`milestone-meta-${item.id}`}
      >
        <div className="min-w-0 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-2 sm:p-3">
          <dt className="truncate text-[10px] text-[var(--warna-teks-muted)] sm:text-[11px]">
            {timestampLabel}
          </dt>
          <dd className="mt-0.5 truncate font-semibold tabular-nums text-[var(--warna-teks-utama)] sm:mt-1">
            {timestampValue}
          </dd>
        </div>
        <div className="min-w-0 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-2 sm:p-3">
          <dt className="truncate text-[10px] text-[var(--warna-teks-muted)] sm:text-[11px]">
            Deadline
          </dt>
          <dd className="mt-0.5 truncate font-semibold text-[var(--warna-teks-utama)] sm:mt-1">
            {formatMilestoneDeadline(item.targetWaktu)}
          </dd>
        </div>
        <div className="min-w-0 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-2 sm:p-3">
          <dt className="truncate text-[10px] text-[var(--warna-teks-muted)] sm:text-[11px]">PIC</dt>
          <dd className="mt-0.5 truncate font-semibold text-[var(--warna-teks-utama)] sm:mt-1">
            {item.pic}
          </dd>
        </div>
      </dl>

      {canWrite ? (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-end"
          noValidate
        >
          <div className="w-full shrink-0 sm:w-44">
            <StepperInput
              id={`${idPrefix}-progres`}
              label="Progres"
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
              htmlFor={`${idPrefix}-catatan`}
              className="block text-[11px] font-normal text-[var(--warna-teks-muted)]"
            >
              Catatan Pencapaian
            </label>
            <input
              id={`${idPrefix}-catatan`}
              name="catatanPencapaian"
              type="text"
              value={catatanText}
              onChange={(e) => setCatatanText(e.target.value)}
              placeholder={
                item.buktiPencapaian ||
                'Tulis pembaruan progres (akan tercatat ke riwayat)'
              }
              className="mt-1 h-9 w-full rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-2.5 text-[13px] text-[var(--warna-teks-utama)] placeholder:text-[var(--warna-teks-muted)]/80 transition-colors outline-none hover:border-[var(--warna-border-kuat)] focus:border-[var(--warna-aksen-emas)]"
            />
          </div>

          <div className="shrink-0">
            <Button
              type="submit"
              variant={isDirty ? 'primary' : 'outline'}
              size="sm"
              isLoading={isSaving}
              aria-label={`Update progres ${item.judul}`}
              className="w-full sm:w-auto justify-center"
            >
              Update
            </Button>
          </div>
        </form>
      ) : (
        item.buktiPencapaian && (
          <p className="pt-1 text-xs text-[var(--warna-teks-sekunder)]">
            Catatan terakhir: {item.buktiPencapaian}
          </p>
        )
      )}

      {!canWrite && historyCount > 0 && (
        <div className="flex justify-end">
          <Link
            to={`/admin/milestone/${item.id}`}
            className="text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline"
          >
            Lihat Riwayat ({historyCount}) →
          </Link>
        </div>
      )}
    </Card>
  );
}
