import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import {
  ChevronLeft,
  Download,
  ExternalLink,
  Eye,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import { BrandLazyLoader, Button, buttonVariants } from '@/components';
import {
  PREVIEW_ZOOM_MAX,
  PREVIEW_ZOOM_MIN,
  clampFabPosition,
  clampPreviewPan,
  clampPreviewZoom,
  computePinchZoomScale,
  computeWheelZoomScale,
  formatPreviewZoomPercent,
  getDefaultFabPosition,
  getDocumentDisplayName,
  getFabMenuPlacement,
  getPreviewSurfaceClasses,
  getSafePreviewSpec,
  hasExceededDragThreshold,
  isGoogleDriveFilePreviewUrl,
  isImageDocument,
  isSpreadsheetDocument,
  readFabPosition,
  saveFabPosition,
  stepPreviewZoom,
  type DokumenInteractionMode,
  type FloatingFabPosition,
  type PreviewPanOffset,
} from '@/lib/utilitas/dokumen-view';
import { getLocalFilingBinaryRecord } from '@/services/local-portal-db';
import type { DokumenFilingRecord } from '@/types/blueprint';

import {
  DokumenPreviewZoomStage,
  GoogleDrivePopoutShield,
  useDocumentPreviewZoom,
  type DokumenPreviewZoomStageProps,
} from './dokumen-preview-stage';

export {
  DokumenPreviewZoomStage,
  GoogleDrivePopoutShield,
  useDocumentPreviewZoom,
  type DokumenPreviewZoomStageProps,
};

export interface DokumenPreviewFabExtraItem {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  variant?: 'default' | 'danger';
}

export interface DokumenPreviewFabProps {
  doc: DokumenFilingRecord;
  activeFolder?: string | null;
  backLabel?: string;
  interactionMode?: DokumenInteractionMode;
  onModeChange?: (mode: DokumenInteractionMode) => void;
  sidebarHidden?: boolean;
  onToggleSidebar?: () => void;
  showWorkspaceLink?: boolean;
  zoom?: number;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
  extraItems?: DokumenPreviewFabExtraItem[];
  onBack: () => void;
  onDownload?: (doc: DokumenFilingRecord) => void;
}

export function DokumenPreviewFab({
  doc,
  activeFolder,
  backLabel = 'Kembali',
  interactionMode = 'preview',
  onModeChange,
  sidebarHidden = false,
  onToggleSidebar,
  showWorkspaceLink = true,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  extraItems,
  onBack,
  onDownload,
}: DokumenPreviewFabProps) {
  const [open, setOpen] = useState(false);
  const [fabPos, setFabPos] = useState<FloatingFabPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    currentX: number;
    currentY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const saved = readFabPosition();
    if (saved) {
      setFabPos(clampFabPosition(saved, window.innerWidth, window.innerHeight));
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (fabPos) {
      el.style.left = `${fabPos.x}px`;
      el.style.top = `${fabPos.y}px`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    } else {
      el.style.left = '';
      el.style.top = '';
      el.style.right = '';
      el.style.bottom = '';
    }
  }, [fabPos]);

  useEffect(() => {
    const handleResize = () => {
      setFabPos((prev) => {
        if (!prev) return null;
        return clampFabPosition(prev, window.innerWidth, window.innerHeight);
      });
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (open) {
          setOpen(false);
        } else {
          onBack();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onBack, open]);

  const applyLivePosition = (pos: FloatingFabPosition) => {
    const el = containerRef.current;
    if (!el) return;
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = containerRef.current?.getBoundingClientRect();
    const origin =
      fabPos ??
      (rect
        ? { x: rect.left, y: rect.top }
        : getDefaultFabPosition(window.innerWidth, window.innerHeight));

    dragStateRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: origin.x,
      originY: origin.y,
      currentX: origin.x,
      currentY: origin.y,
      moved: false,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Abaikan jika pointer capture tidak didukung
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;

    if (!state.moved) {
      if (
        !hasExceededDragThreshold(
          state.startClientX,
          state.startClientY,
          event.clientX,
          event.clientY,
        )
      ) {
        return;
      }
      state.moved = true;
      setIsDragging(true);
      setOpen(false);
    }

    const next = clampFabPosition(
      {
        x: state.originX + (event.clientX - state.startClientX),
        y: state.originY + (event.clientY - state.startClientY),
      },
      window.innerWidth,
      window.innerHeight,
    );
    state.currentX = next.x;
    state.currentY = next.y;
    applyLivePosition(next);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Abaikan jika capture sudah dilepas
    }
    if (state.moved) {
      const finalPos = clampFabPosition(
        { x: state.currentX, y: state.currentY },
        window.innerWidth,
        window.innerHeight,
      );
      suppressClickRef.current = true;
      setIsDragging(false);
      setFabPos(finalPos);
      saveFabPosition(finalPos);
    }
  };

  const tipe = doc.tipe ?? 'file';
  const isWorkspace = tipe === 'docs' || tipe === 'sheets';
  const isEditMode = isWorkspace && interactionMode === 'edit';
  const canToggleMode =
    isWorkspace && Boolean(onModeChange) && Boolean(doc.googleFileId || doc.googleEmbedUrl || doc.urlBerkas);
  const linkState = activeFolder ? { backToFolder: activeFolder } : undefined;
  const displayName = getDocumentDisplayName(doc);

  const placement =
    fabPos && typeof window !== 'undefined'
      ? getFabMenuPlacement(fabPos, window.innerWidth, window.innerHeight)
      : { vertical: 'top' as const, horizontal: 'right' as const };
  const menuPositionClass = `${
    placement.vertical === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
  } ${placement.horizontal === 'left' ? 'left-0' : 'right-0'}`;

  const itemClass =
    'flex w-full items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-left text-xs font-medium text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] cursor-pointer';

  const FabIcon = open ? X : isEditMode ? Pencil : Eye;

  return (
    <>
      {isDragging && (
        <div
          aria-hidden="true"
          data-testid="gdrive-preview-fab-drag-shield"
          className="fixed inset-0 z-40 cursor-grabbing bg-transparent"
        />
      )}
      <div
        ref={containerRef}
        data-testid="gdrive-preview-fab-wrapper"
        data-mode={isEditMode ? 'edit' : 'preview'}
        data-dragging={isDragging ? 'true' : 'false'}
        className="fixed right-4 bottom-4 z-50 h-11 w-11"
      >
        {open && (
          <div
            role="menu"
            aria-label={`Menu pratinjau ${displayName}`}
            data-testid="gdrive-preview-fab-menu"
            className={`absolute ${menuPositionClass} w-max max-w-[calc(100vw-24px)] min-w-[192px] space-y-0.5 rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] p-1.5 shadow-[var(--bayangan-elevated)]`}
          >
          <div
            data-testid="gdrive-preview-mode-label"
            className="mb-1 flex items-center gap-2 border-b border-[var(--warna-border)] px-3 pt-1 pb-2 text-[11px] font-semibold text-[var(--warna-teks-sekunder)]"
          >
            {isEditMode ? (
              <>
                <Pencil className="h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                <span className="whitespace-nowrap">Mode Edit</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 shrink-0 text-[var(--warna-teks-sekunder)]" aria-hidden="true" />
                <span className="whitespace-nowrap">Mode Pratinjau</span>
              </>
            )}
          </div>

          {typeof zoom === 'number' && onZoomIn && onZoomOut && onZoomReset && (
            <div
              data-testid="gdrive-preview-fab-zoom-controls"
              className="mb-1 flex items-center justify-between gap-1 border-b border-[var(--warna-border)] px-1 pb-1.5"
            >
              <button
                type="button"
                aria-label="Perkecil dokumen"
                title="Perkecil"
                data-testid="gdrive-preview-fab-zoom-out"
                disabled={zoom <= PREVIEW_ZOOM_MIN}
                onClick={onZoomOut}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--warna-border)] text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom ke 100%"
                title="Reset ke 100%"
                data-testid="gdrive-preview-fab-zoom-reset"
                onClick={onZoomReset}
                className="flex h-8 min-w-[54px] flex-1 cursor-pointer items-center justify-center rounded-md px-2 text-xs font-semibold text-[var(--warna-teks-utama)] tabular-nums transition-colors hover:bg-[var(--warna-permukaan-sekunder)]"
              >
                {formatPreviewZoomPercent(zoom)}
              </button>
              <button
                type="button"
                aria-label="Perbesar dokumen"
                title="Perbesar"
                data-testid="gdrive-preview-fab-zoom-in"
                disabled={zoom >= PREVIEW_ZOOM_MAX}
                onClick={onZoomIn}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--warna-border)] text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            role="menuitem"
            data-testid="gdrive-preview-fab-back"
            onClick={() => {
              setOpen(false);
              onBack();
            }}
            className={itemClass}
          >
            <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--warna-teks-sekunder)]" aria-hidden="true" />
            <span>{backLabel}</span>
          </button>

          {onToggleSidebar && (
            <button
              type="button"
              role="menuitem"
              data-testid="gdrive-preview-fab-toggle-sidebar"
              onClick={() => {
                setOpen(false);
                onToggleSidebar();
              }}
              className="hidden w-full items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-left text-xs font-medium text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] lg:flex cursor-pointer"
            >
              {sidebarHidden ? (
                <>
                  <PanelLeftOpen className="h-4 w-4 shrink-0 text-[var(--warna-teks-sekunder)]" aria-hidden="true" />
                  <span>Tampilkan Sidebar</span>
                </>
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0 text-[var(--warna-teks-sekunder)]" aria-hidden="true" />
                  <span>Sembunyikan Sidebar</span>
                </>
              )}
            </button>
          )}

          {canToggleMode && onModeChange && (
            <button
              type="button"
              role="menuitem"
              data-testid="gdrive-preview-fab-toggle-mode"
              onClick={() => {
                setOpen(false);
                onModeChange(isEditMode ? 'preview' : 'edit');
              }}
              className={itemClass}
            >
              {isEditMode ? (
                <>
                  <Eye className="h-4 w-4 shrink-0 text-[var(--warna-teks-sekunder)]" aria-hidden="true" />
                  <span>Pindah ke Pratinjau</span>
                </>
              ) : (
                <>
                  <Pencil className="h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                  <span>Pindah ke Mode Edit</span>
                </>
              )}
            </button>
          )}

          {showWorkspaceLink && isWorkspace && (
            <Link
              to={`/admin/dokumen/${doc.id}`}
              state={linkState}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              <FileText className="h-4 w-4 shrink-0 text-[var(--warna-teks-sekunder)]" aria-hidden="true" />
              <span>Ruang Kerja</span>
            </Link>
          )}

          {onDownload && (doc.mediaId || doc.urlBerkas) && !isWorkspace && (
            <button
              type="button"
              role="menuitem"
              data-testid="gdrive-preview-fab-download"
              onClick={() => {
                setOpen(false);
                onDownload(doc);
              }}
              className={itemClass}
            >
              <Download className="h-4 w-4 shrink-0 text-[var(--warna-teks-sekunder)]" aria-hidden="true" />
              <span>Unduh</span>
            </button>
          )}

          {doc.urlBerkas && (
            <a
              href={doc.urlBerkas}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              data-testid="gdrive-preview-fab-newtab"
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              <ExternalLink className="h-4 w-4 shrink-0 text-[var(--warna-teks-sekunder)]" aria-hidden="true" />
              <span>Buka Tab Baru</span>
            </a>
          )}

          {extraItems && extraItems.length > 0 && (
            <div className="my-1 border-t border-[var(--warna-border)] pt-1">
              {extraItems.map((item) => {
                const Icon = item.icon;
                const isDanger = item.variant === 'danger';
                return (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      item.onClick();
                    }}
                    className={
                      isDanger
                        ? 'flex w-full items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-left text-xs font-medium text-[var(--warna-error)] transition-colors hover:bg-[var(--warna-error-bg)] cursor-pointer'
                        : itemClass
                    }
                  >
                    <Icon
                      className={
                        isDanger
                          ? 'h-4 w-4 shrink-0 text-[var(--warna-error)]'
                          : 'h-4 w-4 shrink-0 text-[var(--warna-teks-sekunder)]'
                      }
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <button
        ref={buttonRef}
        type="button"
        aria-label={
          isEditMode
            ? 'Opsi berkas (Mode Edit) — geser untuk memindahkan'
            : 'Opsi berkas (Mode Pratinjau) — geser untuk memindahkan'
        }
        aria-expanded={open}
        aria-haspopup="menu"
        title={
          isEditMode
            ? 'Mode Edit — Klik untuk opsi, geser untuk memindahkan'
            : 'Mode Pratinjau — Klik untuk opsi, geser untuk memindahkan'
        }
        data-testid="gdrive-preview-fab"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          setOpen((prev) => !prev);
        }}
        className={`inline-flex h-11 w-11 touch-none select-none items-center justify-center rounded-full border bg-[var(--warna-permukaan-elevated)] shadow-[var(--bayangan-elevated)] transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warna-aksen-emas)] ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        } ${
          isEditMode
            ? 'border-[var(--warna-aksen-emas)] text-[var(--warna-aksen-emas)]'
            : 'border-[var(--warna-border-kuat)] text-[var(--warna-teks-utama)]'
        } ${
          open || isDragging
            ? 'opacity-100'
            : 'opacity-35 hover:opacity-100 focus-visible:opacity-100'
        }`}
      >
        <FabIcon className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
    </>
  );
}

export {
  DokumenPreviewFullView,
  type DokumenPreviewFullViewProps,
} from './dokumen-preview-full-view';
