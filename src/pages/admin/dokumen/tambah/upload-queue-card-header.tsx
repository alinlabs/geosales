import { CheckCircle2, File as FileIcon, Trash2 } from 'lucide-react';
import { Badge, Button } from '@/components';
import type { UploadQueueItem } from './upload-queue-helpers';

export function UploadQueueCardHeader({
  item,
  idx,
  totalCount,
  isBulkMode,
  isSaving,
  formatUploadSize,
  onReplaceClick,
  onRemoveItem,
}: {
  item: UploadQueueItem;
  idx: number;
  totalCount: number;
  isBulkMode: boolean;
  isSaving: boolean;
  formatUploadSize: (bytes: number) => string;
  onReplaceClick: () => void;
  onRemoveItem: (key: string) => void;
}) {
  return (
    <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-aksen-emas)]">
                        {item.status === 'done' ? (
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <FileIcon className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--warna-teks-utama)]">
                          {item.file.name}
                        </p>
                        <p className="text-[11px] tabular-nums text-[var(--warna-teks-muted)]">
                          {formatUploadSize(item.file.size)}
                          {isBulkMode ? ` · File ${idx + 1} dari ${totalCount}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isBulkMode && item.status !== 'done' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSaving}
                          onClick={onReplaceClick}
                        >
                          Ganti File
                        </Button>
                      )}
                      {item.status === 'done' ? (
                        <Badge variant="success">Selesai</Badge>
                      ) : item.status === 'uploading' ? (
                        <Badge variant="accent">Mengunggah...</Badge>
                      ) : (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => onRemoveItem(item.key)}
                          aria-label={`Hapus ${item.file.name} dari antrean`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--warna-teks-muted)] transition-colors hover:bg-[var(--warna-error-bg)] hover:text-[var(--warna-error)] cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {item.error && (
                    <p
                      role="alert"
                      className="rounded-md border border-[var(--warna-error)]/40 bg-[var(--warna-error-bg)] px-3 py-2 text-xs text-[var(--warna-error)]"
                    >
                      {item.error}
                    </p>
                  )}
    </>
  );
}
