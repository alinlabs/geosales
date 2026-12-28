import { Folder } from 'lucide-react';
import { Button, Card, Modal } from '@/components';

export interface DokumenFolderItem {
  name: string;
  count: number;
}

export function DokumenFolderView({
  folders,
  layout,
  onOpenFolder,
}: {
  folders: DokumenFolderItem[];
  layout: 'grid' | 'list';
  onOpenFolder: (name: string) => void;
}) {
  if (folders.length === 0) {
    return (
      <Card className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
        Belum ada folder di G-Drive. Klik tombol Tambah untuk mulai mengunggah berkas.
      </Card>
    );
  }
  if (layout === 'grid') {
    return (
            <div
              data-testid="gdrive-folder-grid"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5"
            >
              {folders.map((folder) => (
                <button
                  key={folder.name}
                  type="button"
                  data-testid={`gdrive-folder-card-${folder.name}`}
                  onClick={() => onOpenFolder(folder.name)}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] text-left transition-colors hover:border-[var(--warna-aksen-emas)] cursor-pointer"
                >
                  <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 bg-[var(--warna-permukaan-sekunder)]">
                    <Folder
                      className="h-10 w-10 text-[var(--warna-aksen-emas)] transition-transform duration-150 group-hover:scale-105"
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-medium text-[var(--warna-teks-muted)] tabular-nums">
                      {folder.count} berkas
                    </span>
                  </div>
                  <div className="flex min-w-0 items-center px-3 py-2.5">
                    <span
                      title={folder.name}
                      className="truncate text-xs font-semibold text-[var(--warna-teks-utama)]"
                    >
                      {folder.name}
                    </span>
                  </div>
                </button>
              ))}
            </div>
    );
  }
  return (
            <div data-testid="gdrive-folder-list" className="space-y-2">
              {folders.map((folder) => (
                <button
                  key={folder.name}
                  type="button"
                  data-testid={`gdrive-folder-row-${folder.name}`}
                  onClick={() => onOpenFolder(folder.name)}
                  className="flex w-full min-w-0 items-center justify-between gap-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3 py-2.5 text-left transition-colors hover:border-[var(--warna-aksen-emas)] cursor-pointer"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]">
                      <Folder
                        className="h-5 w-5 text-[var(--warna-aksen-emas)]"
                        aria-hidden="true"
                      />
                    </span>
                    <span
                      title={folder.name}
                      className="truncate text-sm font-semibold text-[var(--warna-teks-utama)]"
                    >
                      {folder.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-[var(--warna-teks-muted)] tabular-nums">
                    {folder.count} berkas
                  </span>
                </button>
              ))}
            </div>
  );
}

export function DokumenDeleteModal({
  deleteTarget,
  isSaving,
  onClose,
  onConfirm,
}: {
  deleteTarget: { judul: string } | null;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
      <Modal
        open={Boolean(deleteTarget)}
        onClose={onClose}
        title="Konfirmasi Hapus Berkas"
        description={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus "${deleteTarget.judul}" dari G-Drive?`
            : undefined
        }
        size="sm"
      >
        <Button
          type="button"
          variant="danger"
          className="w-full"
          isLoading={isSaving}
          onClick={onConfirm}
        >
          Ya, Hapus
        </Button>
      </Modal>
  );
}
