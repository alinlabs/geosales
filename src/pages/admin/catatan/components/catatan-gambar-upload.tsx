import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import {
  Button,
  ImageUploadField,
  useImageCompressionPrefs,
  useToast,
} from '@/components';
import { adminFetch } from '@/lib/keamanan/admin-session-client';
import {
  CATATAN_IMAGE_MAX_COUNT,
  formatFileSizeCompact,
  hasValidImageMagicBytes,
  validateNoteImageFileMeta,
} from '@/lib/utilitas/catatan-gambar';
import { logDiagError } from '@/lib/utilitas/dev-logger';
import {
  compressImageToOptimalWebp,
  readUploadOptimizationPrefs,
  shouldCompressForScope,
} from '@/lib/utilitas/image-compression';
import { deleteImageKitAsset } from '@/lib/utilitas/imagekit-client';
import {
  buildImageKitFileName,
  normalizeImageKitDeleteTarget,
} from '@/lib/utilitas/imagekit-crud';
import {
  getLocalNoteImageBinary,
  sanitizeSafeImageUrl,
  saveLocalNoteImageBinary,
} from '@/services/local-portal-db';
import type { CatatanUmumGambar } from '@/types/blueprint';

export interface CatatanGambarUploadProps {
  images: CatatanUmumGambar[];
  remoteUploadEnabled: boolean;
  /** Optional note title used to build descriptive lowercase hyphenated ImageKit filenames. */
  contextTitle?: string;
  onImagesChange: (next: CatatanUmumGambar[]) => void;
  onBinaryRemoved?: (mediaId: string) => void;
  onBinaryAdded?: (mediaId: string) => void;
  /** Returns true when an image already exists in the saved record (deferred delete on save). */
  isPersistedImage?: (img: CatatanUmumGambar) => boolean;
  /** Called when a persisted remote image is removed so parent deletes it from ImageKit on save. */
  onRemoteImageRemoved?: (img: CatatanUmumGambar) => void;
}

export function CatatanGambarUpload({
  images,
  remoteUploadEnabled,
  contextTitle,
  onImagesChange,
  onBinaryRemoved,
  onBinaryAdded,
  isPersistedImage,
  onRemoteImageRemoved,
}: CatatanGambarUploadProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { pushToast } = useToast();
  const [compressionPrefs] = useImageCompressionPrefs();
  const [isUploading, setIsUploading] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Record<string, boolean>>({});
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});
  const objectUrlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const currentMediaIds = new Set(
      images.map((img) => img.mediaId).filter((id): id is string => Boolean(id)),
    );

    // Revoke blob URLs for removed items
    for (const [mediaId, url] of Object.entries(objectUrlsRef.current)) {
      if (!currentMediaIds.has(mediaId)) {
        URL.revokeObjectURL(url);
        delete objectUrlsRef.current[mediaId];
      }
    }

    const missingIds = [...currentMediaIds].filter(
      (id) => !objectUrlsRef.current[id],
    );

    if (missingIds.length === 0) {
      setPreviewUrls({ ...objectUrlsRef.current });
      return () => {
        active = false;
      };
    }

    Promise.all(
      missingIds.map(async (mediaId) => {
        const record = await getLocalNoteImageBinary(mediaId);
        if (!record) return null;
        const blob = new Blob([record.buffer], {
          type: record.mimeType || 'image/png',
        });
        return { mediaId, url: URL.createObjectURL(blob) };
      }),
    ).then((loaded) => {
      if (!active) {
        for (const item of loaded) {
          if (item) URL.revokeObjectURL(item.url);
        }
        return;
      }
      for (const item of loaded) {
        if (item) {
          objectUrlsRef.current[item.mediaId] = item.url;
        }
      }
      setPreviewUrls({ ...objectUrlsRef.current });
    });

    return () => {
      active = false;
    };
  }, [images]);

  useEffect(() => {
    const urlsMap = objectUrlsRef.current;
    return () => {
      for (const url of Object.values(urlsMap)) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  async function uploadSingleFile(rawFile: File): Promise<
    | { ok: true; item: CatatanUmumGambar }
    | { ok: false; message: string }
  > {
    const activePrefs = readUploadOptimizationPrefs();
    const shouldCompress = shouldCompressForScope(activePrefs, 'catatan');
    const compressed = await compressImageToOptimalWebp(rawFile, {
      enabled: shouldCompress,
      maxDimensionPx: activePrefs.maxDimensionPx ?? compressionPrefs.maxDimensionPx,
      qualityPercent: activePrefs.qualityPercent ?? compressionPrefs.qualityPercent,
    });
    const file = compressed.file;

    const metaCheck = validateNoteImageFileMeta({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!metaCheck.ok) {
      return metaCheck;
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (!hasValidImageMagicBytes(bytes, metaCheck.mimeType)) {
      return {
        ok: false,
        message: `"${file.name}": isi berkas tidak cocok dengan format gambar yang valid.`,
      };
    }

    const imageId = `nimg_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`}`;
    const nowIso = new Date().toISOString();

    const cleanContext = (contextTitle ?? '').trim();
    const renamedLocalName = buildImageKitFileName({
      ruang: 'catatan',
      contextText: cleanContext,
      originalName: file.name,
      mimeType: metaCheck.mimeType,
    });

    if (remoteUploadEnabled) {
      try {
        const formData = new FormData();
        formData.append('file', file);
        if (cleanContext) {
          formData.append('context', cleanContext);
        }
        const response = await adminFetch('/api/admin/catatan-gambar', {
          method: 'POST',
          body: formData,
        });
        const payload = (await response.json().catch(() => null)) as {
          ok?: boolean;
          code?: string;
          url?: string;
          fileId?: string;
          fileName?: string;
          mimeType?: string;
          sizeBytes?: number;
          message?: string;
          pesan?: string;
        } | null;

        if (!response.ok || !payload?.ok || !payload.url) {
          const msg =
            payload?.message ||
            payload?.pesan ||
            `Gagal mengunggah "${file.name}" ke server.`;
          logDiagError({
            scope: 'catatan-gambar-upload',
            event: 'upload_failed',
            status: response.status,
            code: payload?.code,
            message: msg,
            meta: {
              fileName: file.name,
              mimeType: metaCheck.mimeType,
              sizeBytes: file.size,
            },
          });
          return { ok: false, message: msg };
        }

        const safeUrl = sanitizeSafeImageUrl(payload.url);
        if (!safeUrl) {
          logDiagError({
            scope: 'catatan-gambar-upload',
            event: 'invalid_returned_url',
            meta: { fileName: file.name, rawUrl: payload.url },
          });
          return {
            ok: false,
            message: `URL gambar "${file.name}" dari server tidak valid.`,
          };
        }

        return {
          ok: true,
          item: {
            id: imageId,
            fileName: payload.fileName || metaCheck.safeName,
            mimeType: payload.mimeType || metaCheck.mimeType,
            sizeBytes: payload.sizeBytes || file.size,
            url: safeUrl,
            ...(payload.fileId ? { fileId: payload.fileId } : {}),
            uploadedAtIso: nowIso,
          },
        };
      } catch (err) {
        logDiagError({
          scope: 'catatan-gambar-upload',
          event: 'upload_network_error',
          message: err instanceof Error ? err.message : String(err),
          meta: { fileName: file.name },
        });
        return {
          ok: false,
          message: `Koneksi gagal saat mengunggah "${file.name}".`,
        };
      }
    }

    const mediaId = `note_img_${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`}`;
    const saved = await saveLocalNoteImageBinary(mediaId, {
      fileName: renamedLocalName,
      mimeType: metaCheck.mimeType,
      buffer,
    });
    if (!saved) {
      return {
        ok: false,
        message: `Gagal menyimpan gambar "${file.name}" di penyimpanan lokal browser.`,
      };
    }

    onBinaryAdded?.(mediaId);
    return {
      ok: true,
      item: {
        id: imageId,
        fileName: renamedLocalName,
        mimeType: metaCheck.mimeType,
        sizeBytes: file.size,
        mediaId,
        uploadedAtIso: nowIso,
      },
    };
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (selectedFiles.length === 0) return;

    const remainingSlots = CATATAN_IMAGE_MAX_COUNT - images.length;
    if (remainingSlots <= 0) {
      pushToast({
        status: 'peringatan',
        title: 'Batas Gambar Tercapai',
        description: `Maksimal ${CATATAN_IMAGE_MAX_COUNT} gambar per catatan.`,
        mediaKind: 'image',
      });
      return;
    }

    const filesToProcess = selectedFiles.slice(0, remainingSlots);
    const truncated = selectedFiles.length > remainingSlots;

    setIsUploading(true);

    const added: CatatanUmumGambar[] = [];
    const errors: string[] = [];

    for (const file of filesToProcess) {
      const result = await uploadSingleFile(file);
      if (result.ok) {
        added.push(result.item);
      } else {
        errors.push(result.message);
      }
    }

    if (added.length > 0) {
      onImagesChange([...images, ...added]);
      const firstAdded = added[0];
      pushToast({
        status: 'sukses',
        title:
          added.length === 1
            ? 'Gambar Berhasil Diunggah'
            : `${added.length} Gambar Berhasil Diunggah`,
        description:
          added.length === 1
            ? `Lampiran "${firstAdded?.fileName ?? 'gambar'}" siap disimpan.`
            : `${added.length} lampiran gambar berhasil ditambahkan ke catatan.`,
        imageUrl: firstAdded?.url ?? null,
        fileName: firstAdded?.fileName ?? null,
        mimeType: firstAdded?.mimeType ?? null,
        mediaKind: firstAdded?.url ? 'image' : 'upload',
      });
    }

    if (errors.length > 0 || truncated) {
      const extraNote = truncated
        ? ` Hanya ${remainingSlots} gambar pertama yang diproses (maks. ${CATATAN_IMAGE_MAX_COUNT} gambar).`
        : '';
      pushToast({
        status: 'error',
        title: 'Sebagian Gambar Gagal Diunggah',
        description: `${errors.join(' ')}${extraNote}`.trim(),
        mediaKind: 'image',
      });
    }

    setIsUploading(false);
  }

  async function handleRemoveImage(target: CatatanUmumGambar) {
    if (deletingIds[target.id]) return;

    const remoteTarget = normalizeImageKitDeleteTarget({
      fileId: target.fileId,
      url: target.url,
    });
    const isPersisted = isPersistedImage ? isPersistedImage(target) : false;

    if (remoteTarget) {
      if (isPersisted && onRemoteImageRemoved) {
        // Deferred until parent form saves so canceling edit never breaks saved images.
        onRemoteImageRemoved(target);
      } else {
        setDeletingIds((prev) => ({ ...prev, [target.id]: true }));
        const deleteRes = await deleteImageKitAsset(
          '/api/admin/catatan-gambar',
          remoteTarget,
        );
        setDeletingIds((prev) => {
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
        if (!deleteRes.ok) {
          pushToast({
            status: 'error',
            title: 'Gagal Menghapus Gambar',
            description:
              deleteRes.message ||
              `Gagal menghapus "${target.fileName}" dari ImageKit.io.`,
            fileName: target.fileName,
            mediaKind: 'delete',
          });
          return;
        }
        if (!deleteRes.skipped) {
          pushToast({
            status: 'sukses',
            title: 'Gambar Dihapus',
            description: `Gambar "${target.fileName}" telah dihapus dari ImageKit.io.`,
            fileName: target.fileName,
            mediaKind: 'delete',
          });
        }
      }
    }

    if (target.mediaId) {
      onBinaryRemoved?.(target.mediaId);
    }
    onImagesChange(images.filter((item) => item.id !== target.id));
  }

  return (
    <div className="space-y-3 pt-1">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handleFileSelect}
        data-testid="input-upload-catatan-gambar"
      />

      <ImageUploadField
        title={`Lampiran Gambar (${images.length})`}
        hasImages={images.length > 0}
        isUploading={isUploading}
        disabled={images.length >= CATATAN_IMAGE_MAX_COUNT}
        onTriggerUpload={() => fileInputRef.current?.click()}
        triggerTestId="btn-upload-catatan-gambar"
        emptyCardTestId="catatan-upload-empty-card"
      >
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
          data-testid="catatan-upload-preview-grid"
        >
          {images.map((img) => {
            const safeRemote = img.url ? sanitizeSafeImageUrl(img.url) : '';
            const src = safeRemote || (img.mediaId ? previewUrls[img.mediaId] : '');
            const isDeleting = Boolean(deletingIds[img.id]);
            return (
              <div
                key={img.id}
                className="overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)]"
              >
                <div className="flex h-40 items-center justify-center bg-[var(--warna-permukaan)]">
                  {src && !brokenImageIds[img.id] ? (
                    <img
                      src={src}
                      alt={img.fileName}
                      className="h-full w-full object-cover"
                      onError={() => {
                        logDiagError({
                          scope: 'catatan-gambar-upload',
                          event: 'preview_load_failed',
                          message: `Gagal memuat pratinjau gambar "${img.fileName}".`,
                          meta: { imageId: img.id, url: src },
                        });
                        setBrokenImageIds((prev) => ({
                          ...prev,
                          [img.id]: true,
                        }));
                      }}
                    />
                  ) : brokenImageIds[img.id] ? (
                    <span className="px-3 text-center text-[11px] text-[var(--warna-teks-muted)]">
                      Pratinjau gambar gagal dimuat.
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--warna-teks-muted)]">
                      Memuat pratinjau...
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[var(--warna-teks-utama)]">
                      {img.fileName}
                    </p>
                    <p className="text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
                      {formatFileSizeCompact(img.sizeBytes)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isDeleting}
                    aria-label={`Hapus gambar ${img.fileName}`}
                    onClick={() => void handleRemoveImage(img)}
                  >
                    {isDeleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </ImageUploadField>
    </div>
  );
}
