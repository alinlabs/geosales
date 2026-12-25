import { useEffect, useRef, useState } from 'react';
import { Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';
import { cn } from '@/lib/utilitas/cn';

export interface RetinaPdfPreviewProps {
  pdfBytes: Uint8Array | null;
  pageCount: number;
  isGenerating?: boolean;
  className?: string;
}

const ZOOM_MIN = 0.6;
const ZOOM_MAX = 2.0;
const ZOOM_STEP = 0.15;

export function getEffectiveRetinaDpr(rawDpr?: number): number {
  const value = typeof rawDpr === 'number' && Number.isFinite(rawDpr) ? rawDpr : 2;
  return Math.min(3, Math.max(2, value));
}

export function RetinaPdfPreview({
  pdfBytes,
  isGenerating = false,
  className,
}: RetinaPdfPreviewProps) {
  const viewportContainerRef = useRef<HTMLDivElement>(null);
  const pagesHostRef = useRef<HTMLDivElement>(null);
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const activeTasksRef = useRef<RenderTask[]>([]);
  const renderIdRef = useRef(0);

  const [containerWidth, setContainerWidth] = useState<number>(640);
  const [zoomFactor, setZoomFactor] = useState<number>(1);
  const [rendering, setRendering] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  // Track right-panel width for accurate Fit-to-Width A4 scaling
  useEffect(() => {
    const el = viewportContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const updateWidth = () => {
      const next = Math.max(280, Math.floor(el.clientWidth - 40));
      setContainerWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
    };
    updateWidth();

    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load PDF bytes via PDF.js and render all pages onto Retina HiDPI canvases
  useEffect(() => {
    if (!pdfBytes || pdfBytes.byteLength === 0) return;

    let cancelled = false;
    const myRenderId = ++renderIdRef.current;

    const cancelActiveTasks = () => {
      for (const task of activeTasksRef.current) {
        try {
          task.cancel();
        } catch {
          // ignore already-completed tasks
        }
      }
      activeTasksRef.current = [];
    };

    const run = async () => {
      setRendering(true);
      setRenderError(null);

      try {
        const [pdfjsLib, workerModule] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        ]);

        if (cancelled || myRenderId !== renderIdRef.current) return;

        const workerUrl = workerModule.default;
        if (pdfjsLib.GlobalWorkerOptions.workerSrc !== workerUrl) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
        }

        cancelActiveTasks();

        // Clone Uint8Array so PDF.js worker transfer never detaches caller's download buffer
        const dataCopy = pdfBytes.slice();
        const loadingTask = pdfjsLib.getDocument({
          data: dataCopy,
        });

        const pdfDoc = await loadingTask.promise;
        if (cancelled || myRenderId !== renderIdRef.current) {
          void loadingTask.destroy();
          return;
        }

        const prevTask = loadingTaskRef.current;
        loadingTaskRef.current = loadingTask;
        if (prevTask) {
          void prevTask.destroy();
        }

        const host = pagesHostRef.current;
        if (!host) return;

        const dpr = getEffectiveRetinaDpr(window.devicePixelRatio);
        const total = pdfDoc.numPages;

        const renderedCanvases: HTMLDivElement[] = [];

        for (let pageNum = 1; pageNum <= total; pageNum++) {
          if (cancelled || myRenderId !== renderIdRef.current) return;

          const page = await pdfDoc.getPage(pageNum);
          const unscaled = page.getViewport({ scale: 1 });
          const fitScale = Math.min(1.85, Math.max(0.45, containerWidth / unscaled.width));
          const cssScale = fitScale * zoomFactor;
          const displayViewport = page.getViewport({ scale: cssScale });
          const retinaViewport = page.getViewport({ scale: cssScale * dpr });

          const wrapper = document.createElement('div');
          wrapper.className =
            'relative mx-auto overflow-hidden rounded-[2px] bg-white shadow-[0_10px_32px_rgba(0,0,0,0.45)] ring-1 ring-black/15';
          wrapper.setAttribute('data-testid', `pdf-preview-page-${pageNum}`);

          const canvas = document.createElement('canvas');
          canvas.width = Math.round(retinaViewport.width);
          canvas.height = Math.round(retinaViewport.height);
          canvas.style.width = `${Math.round(displayViewport.width)}px`;
          canvas.style.height = `${Math.round(displayViewport.height)}px`;
          canvas.style.display = 'block';
          canvas.setAttribute('aria-label', `Pratinjau PDF halaman ${pageNum} dari ${total}`);

          const ctx = canvas.getContext('2d', { alpha: false });
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          const task = page.render({
            canvasContext: ctx,
            canvas,
            viewport: retinaViewport,
          });
          activeTasksRef.current.push(task);

          await task.promise;
          if (cancelled || myRenderId !== renderIdRef.current) return;

          wrapper.appendChild(canvas);

          if (total > 1) {
            const badge = document.createElement('span');
            badge.className =
              'pointer-events-none absolute right-2 top-2 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white';
            badge.textContent = `${pageNum} / ${total}`;
            wrapper.appendChild(badge);
          }

          renderedCanvases.push(wrapper);
        }

        if (cancelled || myRenderId !== renderIdRef.current) return;

        host.replaceChildren(...renderedCanvases);
      } catch (err) {
        if (cancelled || myRenderId !== renderIdRef.current) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'RenderingCancelledException') return;
        setRenderError('Pratinjau PDF Retina gagal dimuat. Gunakan tombol Unduh PDF untuk membuka berkas.');
      } finally {
        if (!cancelled && myRenderId === renderIdRef.current) {
          setRendering(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
      cancelActiveTasks();
    };
  }, [pdfBytes, containerWidth, zoomFactor]);

  useEffect(() => {
    return () => {
      for (const task of activeTasksRef.current) {
        try {
          task.cancel();
        } catch {
          // ignore
        }
      }
      if (loadingTaskRef.current) {
        void loadingTaskRef.current.destroy();
        loadingTaskRef.current = null;
      }
    };
  }, []);

  const zoomPercent = Math.round(zoomFactor * 100);

  return (
    <div
      data-testid="retina-pdf-preview"
      className={cn(
        'relative flex h-full min-h-0 flex-col overflow-hidden bg-[#1b1d21]',
        className,
      )}
    >
      {/* Area Kanvas Retina PDF Penuh */}
      <div
        ref={viewportContainerRef}
        className="gmg-layout-scroll min-h-0 flex-1 overflow-auto p-4 pb-20 sm:p-5 sm:pb-20"
      >
        {renderError ? (
          <div className="flex h-full min-h-[240px] items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6 text-center text-xs text-[var(--warna-teks-sekunder)]">
            {renderError}
          </div>
        ) : (
          <div
            ref={pagesHostRef}
            className="flex min-h-full flex-col items-center gap-5"
          />
        )}
      </div>

      {/* Floating Kontrol Zoom In / Zoom Out di Kanan Bawah Dokumen PDF */}
      <div
        data-testid="pdf-floating-zoom-controls"
        className="absolute right-4 bottom-4 z-20 flex items-center gap-1 rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)]/95 p-1 shadow-[var(--bayangan-elevated)] backdrop-blur-sm"
      >
        {(isGenerating || rendering) && (
          <Loader2
            className="ml-1.5 mr-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[var(--warna-aksen-emas)]"
            aria-label="Memperbarui pratinjau PDF"
          />
        )}
        <button
          type="button"
          onClick={() =>
            setZoomFactor((z) =>
              Math.max(ZOOM_MIN, Number((z - ZOOM_STEP).toFixed(2))),
            )
          }
          disabled={zoomFactor <= ZOOM_MIN}
          aria-label="Perkecil pratinjau PDF"
          title="Perkecil"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] disabled:opacity-40 cursor-pointer"
        >
          <ZoomOut className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setZoomFactor(1)}
          aria-label="Reset zoom ke pas lebar"
          title="Pas Lebar"
          className="inline-flex h-8 min-w-[48px] items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tabular-nums text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)] cursor-pointer"
        >
          {zoomPercent}%
        </button>
        <button
          type="button"
          onClick={() =>
            setZoomFactor((z) =>
              Math.min(ZOOM_MAX, Number((z + ZOOM_STEP).toFixed(2))),
            )
          }
          disabled={zoomFactor >= ZOOM_MAX}
          aria-label="Perbesar pratinjau PDF"
          title="Perbesar"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] disabled:opacity-40 cursor-pointer"
        >
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
