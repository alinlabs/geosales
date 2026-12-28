import {
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Layers,
  Maximize,
  Maximize2,
  Minimize,
  Minus,
  Plus,
  Scan,
} from 'lucide-react';
import {
  MAP_TILE_MODE_LABELS,
  type MapTileMode,
} from '@/lib/peta/road-routing';
import { cn } from '@/lib/utilitas/cn';

const TILE_MODES: readonly MapTileMode[] = ['minimal', 'jalan', 'satelit'];

export interface MapControlsOverlayProps {
  mapReady: boolean;
  isFullView: boolean;
  onToggleFullView: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  canZoomIn: boolean;
  canZoomOut: boolean;
  onFit: () => void;
  onExpandScope: () => void;
  tileMode: MapTileMode;
  onChangeTileMode: (mode: MapTileMode) => void;
  /** Prefix test ID agar tetap kompatibel dengan pengujian eksisting */
  testIdPrefix?: 'map' | 'route-map';
  fitTestId?: string;
  expandScopeTitle?: string;
  fitTitle?: string;
}

/**
 * Kontrol peta terstandar (acuan: Peta Database & Peta Rute):
 * - Kiri atas: Layar penuh (di atas +), Zoom In (+), Zoom Out (-)
 * - Kanan atas: Ganti sumber peta (Minimalis / Jalan / Satelit), Fit, Perluas
 */
export function MapControlsOverlay({
  mapReady,
  isFullView,
  onToggleFullView,
  onZoomIn,
  onZoomOut,
  canZoomIn,
  canZoomOut,
  onFit,
  onExpandScope,
  tileMode,
  onChangeTileMode,
  testIdPrefix = 'map',
  fitTestId,
  expandScopeTitle = 'Perluas cakupan peta',
  fitTitle = 'Fit titik data',
}: MapControlsOverlayProps) {
  const [layerOpen, setLayerOpen] = useState(false);
  const layerWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!layerOpen) return;
    function handleOutside(event: PointerEvent) {
      const target = event.target as Node | null;
      if (target && layerWrapRef.current?.contains(target)) return;
      setLayerOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setLayerOpen(false);
    }
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('keydown', handleKey);
    };
  }, [layerOpen]);

  const resolvedFitTestId =
    fitTestId ?? (testIdPrefix === 'route-map' ? 'route-map-fit' : 'fit-all-pins');

  return (
    <>
      {/* Kiri atas: Full View (di atas +), Zoom In (+), Zoom Out (-) */}
      <div
        data-map-control="true"
        data-testid={`${testIdPrefix}-controls-stack`}
        className="pointer-events-auto absolute left-2 top-2 z-[400] flex flex-col overflow-hidden rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)]/95 shadow-[var(--bayangan-halus)] sm:left-3 sm:top-3"
      >
        <button
          type="button"
          onClick={onToggleFullView}
          aria-pressed={isFullView}
          data-testid={`${testIdPrefix}-fullscreen-toggle`}
          aria-label={
            isFullView
              ? 'Keluar dari tampilan penuh peta'
              : 'Tampilkan peta layar penuh'
          }
          title={isFullView ? 'Keluar layar penuh' : 'Tampilan penuh peta'}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center border-b border-[var(--warna-border)] text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)] sm:h-8 sm:w-8"
        >
          {isFullView ? (
            <Minimize className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Maximize className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          disabled={!canZoomIn}
          data-testid={`${testIdPrefix}-zoom-in`}
          aria-label="Perbesar peta"
          title="Perbesar peta"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center border-b border-[var(--warna-border)] text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)] disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          disabled={!canZoomOut}
          data-testid={`${testIdPrefix}-zoom-out`}
          aria-label="Perkecil peta"
          title="Perkecil peta"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)] disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Kanan atas: Layer (Minimalis / Jalan / Satelit), Fit & Perluas */}
      <div
        data-map-control="true"
        data-testid={`${testIdPrefix}-action-buttons`}
        className="pointer-events-auto absolute right-2 top-2 z-[400] flex items-center gap-1.5 sm:right-3 sm:top-3"
      >
        <div ref={layerWrapRef} className="relative">
          <button
            type="button"
            onClick={() => setLayerOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={layerOpen}
            aria-label={`Tipe peta: ${MAP_TILE_MODE_LABELS[tileMode]}`}
            title={`Tipe peta: ${MAP_TILE_MODE_LABELS[tileMode]}`}
            data-testid={`${testIdPrefix}-layer-toggle`}
            className={cn(
              'inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-md border bg-[var(--warna-permukaan)]/95 px-2.5 text-[11px] font-medium shadow-[var(--bayangan-halus)] transition-colors sm:h-8 sm:px-2',
              layerOpen
                ? 'border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
                : 'border-[var(--warna-border-kuat)] text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]',
            )}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">
              {MAP_TILE_MODE_LABELS[tileMode]}
            </span>
          </button>

          {layerOpen && (
            <div
              role="menu"
              aria-label="Pilih tipe peta"
              data-testid={`${testIdPrefix}-layer-menu`}
              className="absolute right-0 top-full mt-1.5 w-32 overflow-hidden rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] p-1 shadow-[var(--bayangan-elevated)]"
            >
              {TILE_MODES.map((mode) => {
                const active = tileMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    data-testid={`${testIdPrefix}-layer-${mode}`}
                    onClick={() => {
                      onChangeTileMode(mode);
                      setLayerOpen(false);
                    }}
                    className={cn(
                      'flex min-h-9 w-full cursor-pointer items-center gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors sm:min-h-0 sm:py-1.5',
                      active
                        ? 'font-semibold text-[var(--warna-aksen-emas)]'
                        : 'text-[var(--warna-teks-sekunder)] hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)]',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'h-1.5 w-1.5 shrink-0 rounded-full',
                        active
                          ? 'bg-[var(--warna-aksen-emas)]'
                          : 'bg-[var(--warna-border-kuat)]',
                      )}
                    />
                    <span>{MAP_TILE_MODE_LABELS[mode]}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onFit}
          disabled={!mapReady}
          data-testid={resolvedFitTestId}
          aria-label={fitTitle}
          title={fitTitle}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)]/95 text-[var(--warna-teks-utama)] shadow-[var(--bayangan-halus)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
        >
          <Scan className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onExpandScope}
          disabled={!mapReady}
          data-testid={`${testIdPrefix}-expand-scope`}
          aria-label={expandScopeTitle}
          title={expandScopeTitle}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)]/95 text-[var(--warna-teks-utama)] shadow-[var(--bayangan-halus)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] disabled:cursor-not-allowed disabled:opacity-45 sm:h-8 sm:w-8"
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
