import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  PREVIEW_ZOOM_MAX,
  PREVIEW_ZOOM_MIN,
  clampPreviewPan,
  clampPreviewZoom,
  computePinchZoomScale,
  computeWheelZoomScale,
  stepPreviewZoom,
  type PreviewPanOffset,
} from '@/lib/utilitas/dokumen-view';

export function useDocumentPreviewZoom(resetKey: string) {
  const [zoom, setZoomState] = useState(1);
  const [pan, setPan] = useState<PreviewPanOffset>({ x: 0, y: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setZoomState(1);
    setPan({ x: 0, y: 0 });
  }, [resetKey]);

  const setZoom = useCallback((next: number) => {
    const clamped = clampPreviewZoom(next);
    setZoomState(clamped);
    if (clamped <= 1) {
      setPan({ x: 0, y: 0 });
    } else {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (rect) {
        setPan((prev) => clampPreviewPan(prev, clamped, rect.width, rect.height));
      }
    }
  }, []);

  const zoomIn = useCallback(() => {
    setZoomState((prev) => {
      const next = stepPreviewZoom(prev, 'in');
      if (next <= 1) {
        setPan({ x: 0, y: 0 });
      }
      return next;
    });
  }, []);

  const zoomOut = useCallback(() => {
    setZoomState((prev) => {
      const next = stepPreviewZoom(prev, 'out');
      if (next <= 1) {
        setPan({ x: 0, y: 0 });
      } else {
        const rect = viewportRef.current?.getBoundingClientRect();
        if (rect) {
          setPan((curr) => clampPreviewPan(curr, next, rect.width, rect.height));
        }
      }
      return next;
    });
  }, []);

  const resetZoom = useCallback(() => {
    setZoomState(1);
    setPan({ x: 0, y: 0 });
  }, []);

  return {
    zoom,
    pan,
    setZoom,
    setPan,
    zoomIn,
    zoomOut,
    resetZoom,
    viewportRef,
  };
}

/**
 * Menutup ikon "Buka di Tab Baru" bawaan pojok kanan atas iframe Google Drive /preview
 * agar tombol buka tab baru hanya muncul di dalam menu floating FAB.
 */
export function GoogleDrivePopoutShield() {
  return (
    <div
      aria-hidden="true"
      data-testid="gdrive-preview-popout-shield"
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      className="pointer-events-auto absolute top-0 right-[8px] z-20 h-[58px] w-[52px] bg-[#1d1e1f]"
    />
  );
}

export interface DokumenPreviewZoomStageProps {
  zoom: number;
  pan: PreviewPanOffset;
  onZoomChange: (next: number) => void;
  onPanChange: (next: PreviewPanOffset) => void;
  onZoomReset?: () => void;
  viewportRef?: React.RefObject<HTMLDivElement | null>;
  isInteractivePan?: boolean;
  children: ReactNode;
}

export function DokumenPreviewZoomStage({
  zoom,
  pan,
  onZoomChange,
  onPanChange,
  onZoomReset,
  viewportRef: externalRef,
  isInteractivePan = false,
  children,
}: DokumenPreviewZoomStageProps) {
  const internalRef = useRef<HTMLDivElement>(null);
  const viewportRef = externalRef ?? internalRef;
  const stageRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  const pinchStateRef = useRef<{ startDistance: number; startZoom: number } | null>(null);
  const dragPanRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);

  zoomRef.current = zoom;
  panRef.current = pan;

  const isIframeZoomedIn = !isInteractivePan && zoom > 1;

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (isIframeZoomedIn) {
      const pct = `${Math.round(zoom * 100)}%`;
      stage.style.width = pct;
      stage.style.height = pct;
      stage.style.minWidth = pct;
      stage.style.minHeight = pct;
      stage.style.transform = '';
      stage.style.flex = '0 0 auto';
      return;
    }
    stage.style.width = '';
    stage.style.height = '';
    stage.style.minWidth = '';
    stage.style.minHeight = '';
    stage.style.flex = '';
    const effectivePan = zoom <= 1 ? { x: 0, y: 0 } : pan;
    stage.style.transform = `translate3d(${effectivePan.x}px, ${effectivePan.y}px, 0) scale(${zoom})`;
  }, [zoom, pan, isIframeZoomedIn]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      const rect = viewport.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!inside) return;

      event.preventDefault();
      onZoomChange(computeWheelZoomScale(zoomRef.current, event.deltaY));
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        const t1 = event.touches[0];
        const t2 = event.touches[1];
        if (!t1 || !t2) return;
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        if (dist > 0) {
          pinchStateRef.current = { startDistance: dist, startZoom: zoomRef.current };
        }
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      const pinch = pinchStateRef.current;
      if (!pinch || event.touches.length !== 2) return;
      const t1 = event.touches[0];
      const t2 = event.touches[1];
      if (!t1 || !t2) return;
      event.preventDefault();
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      onZoomChange(computePinchZoomScale(pinch.startDistance, dist, pinch.startZoom));
    };

    const clearPinch = () => {
      pinchStateRef.current = null;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.key === '=' || event.key === '+') {
        event.preventDefault();
        onZoomChange(stepPreviewZoom(zoomRef.current, 'in'));
      } else if (event.key === '-') {
        event.preventDefault();
        onZoomChange(stepPreviewZoom(zoomRef.current, 'out'));
      } else if (event.key === '0') {
        event.preventDefault();
        if (onZoomReset) {
          onZoomReset();
        } else {
          onZoomChange(1);
          onPanChange({ x: 0, y: 0 });
        }
      }
    };

    window.addEventListener('wheel', handleWheel, { capture: true, passive: false });
    window.addEventListener('keydown', handleKeyDown);
    viewport.addEventListener('touchstart', handleTouchStart, { passive: true });
    viewport.addEventListener('touchmove', handleTouchMove, { passive: false });
    viewport.addEventListener('touchend', clearPinch, { passive: true });
    viewport.addEventListener('touchcancel', clearPinch, { passive: true });

    return () => {
      window.removeEventListener('wheel', handleWheel, true);
      window.removeEventListener('keydown', handleKeyDown);
      viewport.removeEventListener('touchstart', handleTouchStart);
      viewport.removeEventListener('touchmove', handleTouchMove);
      viewport.removeEventListener('touchend', clearPinch);
      viewport.removeEventListener('touchcancel', clearPinch);
    };
  }, [onPanChange, onZoomChange, onZoomReset, viewportRef]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isInteractivePan || zoomRef.current <= 1) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragPanRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: panRef.current.x,
      originY: panRef.current.y,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Abaikan jika capture tidak didukung
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragPanRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    const raw = {
      x: state.originX + (event.clientX - state.startClientX),
      y: state.originY + (event.clientY - state.startClientY),
    };
    if (rect) {
      onPanChange(clampPreviewPan(raw, zoomRef.current, rect.width, rect.height));
    } else {
      onPanChange(raw);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragPanRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragPanRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Abaikan jika capture sudah dilepas
    }
  };

  return (
    <div
      ref={viewportRef}
      data-testid="gdrive-preview-zoom-viewport"
      data-zoom={Math.round(zoom * 100)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={() => {
        if (isInteractivePan && onZoomReset) {
          onZoomReset();
        }
      }}
      className={`relative flex h-full min-h-0 w-full flex-1 p-0 ${
        isIframeZoomedIn
          ? 'gmg-layout-scroll items-start justify-start overflow-auto'
          : 'items-center justify-center overflow-hidden'
      } ${isInteractivePan && zoom > 1 ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
    >
      <div
        ref={stageRef}
        data-testid="gdrive-preview-zoom-stage"
        className={`flex origin-center items-center justify-center will-change-transform ${
          isIframeZoomedIn
            ? ''
            : 'h-full min-h-0 w-full flex-1 transition-transform duration-75 ease-out'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
