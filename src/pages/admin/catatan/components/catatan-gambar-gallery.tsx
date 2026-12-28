import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageOff,
  Maximize2,
} from 'lucide-react';
import { Button, buttonVariants, Card, Modal } from '@/components';
import { formatFileSizeCompact } from '@/lib/utilitas/catatan-gambar';
import { logDiagError } from '@/lib/utilitas/dev-logger';
import {
  getLocalNoteImageBinary,
  sanitizeSafeImageUrl,
} from '@/services/local-portal-db';
import type { CatatanUmumGambar } from '@/types/blueprint';

export interface CatatanGambarGalleryProps {
  images: readonly CatatanUmumGambar[];
  noteTitle: string;
}

export function CatatanGambarGallery({
  images,
  noteTitle,
}: CatatanGambarGalleryProps) {
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const objectUrlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const blobIds = images
      .filter((img) => !img.url && img.mediaId)
      .map((img) => img.mediaId as string);

    const activeSet = new Set(blobIds);
    for (const [mediaId, url] of Object.entries(objectUrlsRef.current)) {
      if (!activeSet.has(mediaId)) {
        URL.revokeObjectURL(url);
        delete objectUrlsRef.current[mediaId];
      }
    }

    const missing = blobIds.filter((id) => !objectUrlsRef.current[id]);
    if (missing.length === 0) {
      setResolvedUrls({ ...objectUrlsRef.current });
      return () => {
        active = false;
      };
    }

    setLoadingMap((prev) => {
      const next = { ...prev };
      for (const id of missing) next[id] = true;
      return next;
    });

    Promise.all(
      missing.map(async (mediaId) => {
        const record = await getLocalNoteImageBinary(mediaId);
        if (!record) return { mediaId, url: '' };
        const blob = new Blob([record.buffer], {
          type: record.mimeType || 'image/png',
        });
        return { mediaId, url: URL.createObjectURL(blob) };
      }),
    ).then((results) => {
      if (!active) {
        for (const r of results) {
          if (r.url) URL.revokeObjectURL(r.url);
        }
        return;
      }
      for (const r of results) {
        if (r.url) {
          objectUrlsRef.current[r.mediaId] = r.url;
        }
      }
      setResolvedUrls({ ...objectUrlsRef.current });
      setLoadingMap((prev) => {
        const next = { ...prev };
        for (const r of results) next[r.mediaId] = false;
        return next;
      });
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

  if (images.length === 0) {
    return (
      <Card className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
        Belum ada lampiran gambar untuk catatan ini.
      </Card>
    );
  }

  function getImageSrc(img: CatatanUmumGambar): string {
    const remote = img.url ? sanitizeSafeImageUrl(img.url) : '';
    if (remote) return remote;
    if (img.mediaId) return resolvedUrls[img.mediaId] ?? '';
    return '';
  }

  const activeImage = activeIndex !== null ? images[activeIndex] ?? null : null;
  const activeSrc = activeImage ? getImageSrc(activeImage) : '';
  const isSingle = images.length === 1;

  return (
    <>
      <div
        className={
          isSingle
            ? 'grid grid-cols-1 gap-4'
            : 'grid grid-cols-1 gap-4 md:grid-cols-2'
        }
        data-testid="catatan-detail-gallery"
      >
        {images.map((img, index) => {
          const src = getImageSrc(img);
          const isLoading = Boolean(img.mediaId && !img.url && loadingMap[img.mediaId]);
          return (
            <figure
              key={img.id}
              className="overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]"
            >
              <div className="bg-[var(--warna-latar)]">
                {src && !brokenIds[img.id] ? (
                  <button
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    aria-label={`Perbesar gambar ${img.fileName}`}
                    className="group relative block w-full cursor-pointer overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--warna-aksen-emas)]"
                  >
                    <img
                      src={src}
                      alt={`${noteTitle} — ${img.fileName}`}
                      className={
                        isSingle
                          ? 'block max-h-[640px] w-full object-contain'
                          : 'block h-72 w-full object-cover transition-transform duration-200 group-hover:scale-[1.01]'
                      }
                      data-testid="catatan-detail-image"
                      onError={() => {
                        logDiagError({
                          scope: 'catatan-gambar-gallery',
                          event: 'image_load_failed',
                          message: `Gagal menampilkan gambar "${img.fileName}".`,
                          meta: { imageId: img.id, url: src },
                        });
                        setBrokenIds((prev) => ({ ...prev, [img.id]: true }));
                      }}
                    />
                    <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)]/90 px-2.5 py-1 text-[11px] font-medium text-[var(--warna-teks-utama)] opacity-90 transition-opacity group-hover:opacity-100">
                      <Maximize2 className="h-3 w-3" aria-hidden="true" />
                      <span>Perbesar</span>
                    </span>
                  </button>
                ) : isLoading ? (
                  <div className="flex h-60 items-center justify-center text-xs text-[var(--warna-teks-muted)]">
                    Memuat gambar...
                  </div>
                ) : (
                  <div className="flex h-60 flex-col items-center justify-center gap-2 text-xs text-[var(--warna-teks-muted)]">
                    <ImageOff className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {brokenIds[img.id]
                        ? 'Gambar gagal dimuat dari server media.'
                        : 'Berkas gambar tidak ditemukan di penyimpanan ini.'}
                    </span>
                  </div>
                )}
              </div>

              <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--warna-border)] px-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--warna-teks-utama)]">
                    {img.fileName}
                  </p>
                  <p className="text-[11px] text-[var(--warna-teks-muted)] tabular-nums">
                    {formatFileSizeCompact(img.sizeBytes)}
                  </p>
                </div>

                {src && (
                  <a
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={img.mediaId ? img.fileName : undefined}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{img.mediaId ? 'Unduh' : 'Buka Asli'}</span>
                  </a>
                )}
              </figcaption>
            </figure>
          );
        })}
      </div>

      <Modal
        open={Boolean(activeImage && activeSrc)}
        onClose={() => setActiveIndex(null)}
        title={activeImage?.fileName ?? 'Pratinjau Gambar'}
        description={
          activeImage && activeIndex !== null
            ? `Gambar ${activeIndex + 1} dari ${images.length} · ${formatFileSizeCompact(activeImage.sizeBytes)}`
            : undefined
        }
        size="lg"
      >
        {activeImage && activeSrc && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)]">
              <img
                src={activeSrc}
                alt={`${noteTitle} — ${activeImage.fileName}`}
                className="mx-auto block max-h-[70vh] w-auto object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {images.length > 1 && activeIndex !== null && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setActiveIndex(
                          (activeIndex - 1 + images.length) % images.length,
                        )
                      }
                      aria-label="Gambar sebelumnya"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Sebelumnya</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setActiveIndex((activeIndex + 1) % images.length)
                      }
                      aria-label="Gambar berikutnya"
                    >
                      <span>Berikutnya</span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </>
                )}
              </div>

              <a
                href={activeSrc}
                target="_blank"
                rel="noopener noreferrer"
                download={activeImage.mediaId ? activeImage.fileName : undefined}
                className={buttonVariants({ variant: 'primary', size: 'sm' })}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{activeImage.mediaId ? 'Unduh Gambar' : 'Buka Asli'}</span>
              </a>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
