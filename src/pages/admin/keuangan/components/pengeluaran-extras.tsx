import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ExternalLink, Loader2, Trash2 } from 'lucide-react';
import {
  Button,
  buttonVariants,
  ImageUploadField,
  Modal,
  Select,
  useImageCompressionPrefs,
  useToast,
} from '@/components';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import { logDiagError } from '@/lib/utilitas/dev-logger';
import {
  compressImageToOptimalWebp,
  readUploadOptimizationPrefs,
  shouldCompressForScope,
} from '@/lib/utilitas/image-compression';
import { deleteImageKitAsset } from '@/lib/utilitas/imagekit-client';
import { normalizeImageKitDeleteTarget } from '@/lib/utilitas/imagekit-crud';
import { formatTanggalSingkatWib } from '@/lib/utilitas/tanggal';
import { sanitizeSafeImageUrl } from '@/services/local-portal-db';
import type { LeanFinanceEntry } from '@/types/blueprint';

export interface RencanaOptionItem {
  id: string;
  deskripsi: string;
  sisaRp: number;
  anggaranAwalRp: number;
}

export interface RealisasiRencanaSelectProps {
  rencanaOptions: readonly RencanaOptionItem[];
  rencanaId: string;
  onRencanaIdChange: (value: string) => void;
}

export function RealisasiRencanaSelect({
  rencanaOptions,
  rencanaId,
  onRencanaIdChange,
}: RealisasiRencanaSelectProps) {
  return (
    <Select
      label="Realisasi dari Rencana (Opsional)"
      name="rencanaId"
      value={rencanaId}
      onChange={(e) => onRencanaIdChange(e.target.value)}
      options={[
        { value: '', label: 'Tidak terkait rencana' },
        ...rencanaOptions.map((opt) => ({
          value: opt.id,
          label: `${opt.deskripsi} — Sisa Rp ${opt.sisaRp.toLocaleString('id-ID')}`,
        })),
      ]}
      hint={
        rencanaOptions.length === 0
          ? 'Belum ada data rencana keuangan yang tersedia.'
          : 'Jika dipilih, nominal pengeluaran ini akan otomatis memotong angka rencana tersebut.'
      }
    />
  );
}

export interface BuktiTransaksiUploadProps {
  buktiUrl: string;
  buktiFileName: string;
  buktiFileId?: string;
  /** Optional transaction description used to build descriptive lowercase hyphenated ImageKit filenames. */
  contextTitle?: string;
  /** True when the current proof image is already saved in the database (defer delete until save). */
  isPersistedBukti?: boolean;
  /** Called when a persisted remote proof image is removed/replaced so parent deletes it on save. */
  onRemoteBuktiRemoved?: (target: { fileId?: string; url?: string }) => void;
  onBuktiChange: (next: {
    url: string;
    fileName: string;
    fileId: string;
  }) => void;
}

export function BuktiTransaksiUpload({
  buktiUrl,
  buktiFileName,
  buktiFileId = '',
  contextTitle,
  isPersistedBukti = false,
  onRemoteBuktiRemoved,
  onBuktiChange,
}: BuktiTransaksiUploadProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { pushToast } = useToast();
  const [compressionPrefs] = useImageCompressionPrefs();
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);

  const safePreviewUrl = sanitizeSafeImageUrl(buktiUrl);

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const rawFile = event.target.files?.[0];
    event.target.value = '';
    if (!rawFile) return;

    setIsUploading(true);

    try {
      const activePrefs = readUploadOptimizationPrefs();
      const shouldCompress = shouldCompressForScope(activePrefs, 'keuangan');
      const compressed = await compressImageToOptimalWebp(rawFile, {
        enabled: shouldCompress,
        maxDimensionPx: activePrefs.maxDimensionPx ?? compressionPrefs.maxDimensionPx,
        qualityPercent: activePrefs.qualityPercent ?? compressionPrefs.qualityPercent,
      });
      const file = compressed.file;

      const formData = new FormData();
      formData.append('file', file);
      const cleanContext = (contextTitle ?? '').trim();
      if (cleanContext) {
        formData.append('context', cleanContext);
      }

      const previousRemote = normalizeImageKitDeleteTarget({
        fileId: buktiFileId,
        url: buktiUrl,
      });
      // For unsaved replacements, ask the server to clean up the previous ImageKit file right away.
      if (previousRemote && !isPersistedBukti) {
        if (previousRemote.fileId) {
          formData.append('replaceFileId', previousRemote.fileId);
        }
        if (previousRemote.url) {
          formData.append('replaceUrl', previousRemote.url);
        }
      }

      const response = await adminFetch('/api/admin/keuangan-bukti', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        code?: string;
        url?: string;
        fileName?: string;
        fileId?: string;
        message?: string;
        pesan?: string;
      } | null;

      if (!response.ok || !payload?.ok || !payload.url) {
        const msg =
          payload?.message ||
          payload?.pesan ||
          'Gagal mengunggah bukti transaksi.';
        logDiagError({
          scope: 'keuangan-bukti-upload',
          event: 'upload_failed',
          status: response.status,
          code: payload?.code,
          message: msg,
          meta: {
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
          },
        });
        pushToast({
          status: 'error',
          title: 'Gagal Mengunggah Bukti',
          description: msg,
          fileName: file.name,
          mediaKind: 'image',
        });
        return;
      }

      const cleanUrl = sanitizeSafeImageUrl(payload.url);
      if (!cleanUrl) {
        logDiagError({
          scope: 'keuangan-bukti-upload',
          event: 'invalid_returned_url',
          meta: { fileName: file.name, rawUrl: payload.url },
        });
        pushToast({
          status: 'error',
          title: 'URL Gambar Tidak Valid',
          description: 'URL gambar yang dikembalikan server tidak valid.',
          mediaKind: 'image',
        });
        return;
      }

      if (previousRemote && isPersistedBukti && onRemoteBuktiRemoved) {
        onRemoteBuktiRemoved({
          fileId: previousRemote.fileId,
          url: previousRemote.url,
        });
      }

      setPreviewBroken(false);
      const uploadedName = payload.fileName || file.name;
      onBuktiChange({
        url: cleanUrl,
        fileName: uploadedName,
        fileId: payload.fileId || '',
      });
      pushToast({
        status: 'sukses',
        title: 'Bukti Transaksi Diunggah',
        description: `Gambar bukti berhasil diunggah ke ImageKit.io.`,
        imageUrl: cleanUrl,
        fileName: uploadedName,
        mimeType: file.type || 'image/webp',
      });
    } catch (err) {
      logDiagError({
        scope: 'keuangan-bukti-upload',
        event: 'upload_network_error',
        message: err instanceof Error ? err.message : String(err),
        meta: { fileName: rawFile.name },
      });
      pushToast({
        status: 'error',
        title: 'Koneksi Gagal',
        description: 'Koneksi gagal saat mengunggah bukti transaksi.',
        mediaKind: 'image',
      });
    } finally {
      setIsUploading(false);
    }
  }

  async function handleRemoveBukti() {
    if (isDeleting) return;

    const remoteTarget = normalizeImageKitDeleteTarget({
      fileId: buktiFileId,
      url: buktiUrl,
    });

    if (remoteTarget) {
      if (isPersistedBukti && onRemoteBuktiRemoved) {
        onRemoteBuktiRemoved({
          fileId: remoteTarget.fileId,
          url: remoteTarget.url,
        });
      } else {
        setIsDeleting(true);
        const delRes = await deleteImageKitAsset(
          '/api/admin/keuangan-bukti',
          remoteTarget,
        );
        setIsDeleting(false);
        if (!delRes.ok) {
          pushToast({
            status: 'error',
            title: 'Gagal Menghapus Bukti',
            description:
              delRes.message || 'Gagal menghapus bukti transaksi dari ImageKit.io.',
            fileName: buktiFileName || undefined,
            mediaKind: 'delete',
          });
          return;
        }
        if (!delRes.skipped) {
          pushToast({
            status: 'sukses',
            title: 'Bukti Transaksi Dihapus',
            description: 'Bukti transaksi telah dihapus dari ImageKit.io.',
            fileName: buktiFileName || undefined,
            mediaKind: 'delete',
          });
        }
      }
    }

    onBuktiChange({ url: '', fileName: '', fileId: '' });
  }

  return (
    <div className="space-y-3 pt-1">
      <input type="hidden" name="buktiUrl" value={buktiUrl} />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handleFileSelect}
        data-testid="input-upload-bukti-file"
      />

      <ImageUploadField
        title="Bukti Transaksi"
        hasImages={Boolean(safePreviewUrl)}
        isUploading={isUploading}
        disabled={isDeleting}
        onTriggerUpload={() => fileInputRef.current?.click()}
        triggerTestId="btn-upload-bukti"
        emptyCardTestId="bukti-upload-empty-card"
      >
        <div className="space-y-2 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[11px] font-medium text-[var(--warna-teks-sekunder)]">
              {buktiFileName || 'Gambar bukti transaksi'}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={() => void handleRemoveBukti()}
            >
              {isDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isDeleting ? 'Menghapus...' : 'Hapus Bukti'}</span>
            </Button>
          </div>
          {previewBroken ? (
            <div className="flex h-44 items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-4 text-center text-xs text-[var(--warna-teks-muted)]">
              Pratinjau gambar gagal dimuat dari server media.
            </div>
          ) : (
            <img
              src={safePreviewUrl}
              alt="Pratinjau bukti transaksi"
              className="block max-h-72 w-full rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] object-contain"
              data-testid="preview-bukti-image"
              onError={() => {
                logDiagError({
                  scope: 'keuangan-bukti-upload',
                  event: 'preview_load_failed',
                  message: 'Gagal memuat pratinjau bukti transaksi.',
                  meta: { url: safePreviewUrl },
                });
                setPreviewBroken(true);
              }}
            />
          )}
        </div>
      </ImageUploadField>
    </div>
  );
}

export interface BuktiTransaksiPreviewModalProps {
  entry: LeanFinanceEntry | null;
  onClose: () => void;
}

export function BuktiTransaksiPreviewModal({
  entry,
  onClose,
}: BuktiTransaksiPreviewModalProps) {
  const [imageBroken, setImageBroken] = useState(false);
  const safeBuktiUrl = entry ? sanitizeSafeImageUrl(entry.buktiUrl) : '';

  useEffect(() => {
    setImageBroken(false);
  }, [entry?.id, entry?.buktiUrl]);

  return (
    <Modal
      open={Boolean(entry)}
      onClose={onClose}
      title={entry ? `Bukti Transaksi: ${entry.deskripsi}` : 'Bukti Transaksi'}
      description={
        entry
          ? `${formatTanggalSingkatWib(entry.tanggal)} · ${entry.kategoriPos || '-'} · Rp ${entry.nominalRp.toLocaleString('id-ID')}`
          : undefined
      }
      size="lg"
      footer={
        <>
          {safeBuktiUrl && (
            <a
              href={safeBuktiUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Buka Gambar Asli</span>
            </a>
          )}
          <Button type="button" variant="primary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </>
      }
    >
      {safeBuktiUrl && !imageBroken ? (
        <div className="w-full overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)]">
          <img
            src={safeBuktiUrl}
            alt={entry ? `Bukti transaksi ${entry.deskripsi}` : 'Bukti transaksi'}
            className="block max-h-[65vh] w-full object-contain"
            data-testid="keuangan-bukti-preview-image"
            onError={() => {
              if (entry) {
                logDiagError({
                  scope: 'keuangan-bukti-preview',
                  event: 'bukti_image_load_failed',
                  message: `Gagal menampilkan bukti transaksi "${entry.deskripsi}".`,
                  meta: { entryId: entry.id, url: safeBuktiUrl },
                });
              }
              setImageBroken(true);
            }}
          />
        </div>
      ) : imageBroken ? (
        <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-8 text-center text-xs text-[var(--warna-teks-muted)]">
          Gambar bukti transaksi gagal dimuat dari server media. Periksa URL ImageKit pada konsol pengembang.
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-8 text-center text-xs text-[var(--warna-teks-muted)]">
          Belum ada gambar bukti transaksi untuk transaksi ini.
        </div>
      )}
    </Modal>
  );
}
