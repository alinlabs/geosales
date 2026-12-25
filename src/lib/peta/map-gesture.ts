import { MAP_ZOOM_SNAP } from './map-bounds';

export interface PinchZoomAccumulatorResult {
  nextZoom: number;
  remainderZoom: number;
  changed: boolean;
}

/**
 * Bernilai true hanya untuk event wheel hasil cubitan (pinch) touchpad/trackpad
 * atau Ctrl+scroll kursor — scroll halaman biasa (ctrlKey === false) diabaikan
 * sehingga peta tidak pernah membajak scroll normal halaman.
 */
export function isPinchWheelEvent(event: { ctrlKey: boolean }): boolean {
  return Boolean(event.ctrlKey);
}

/**
 * Mengakumulasi delta cubitan touchpad yang kecil-kecil hingga melewati satu
 * langkah zoomSnap peta (default 0.25) agar pinch terasa responsif dan tidak
 * tertahan pembulatan snap.
 */
export function accumulatePinchZoom(input: {
  currentZoom: number;
  remainderZoom: number;
  deltaY: number;
  deltaMode?: number;
  minZoom: number;
  maxZoom: number;
  snap?: number;
  sensitivity?: number;
}): PinchZoomAccumulatorResult {
  const {
    currentZoom,
    remainderZoom,
    deltaY,
    deltaMode = 0,
    minZoom,
    maxZoom,
    snap = MAP_ZOOM_SNAP,
    sensitivity = 0.01,
  } = input;

  if (!Number.isFinite(deltaY) || deltaY === 0) {
    return {
      nextZoom: currentZoom,
      remainderZoom,
      changed: false,
    };
  }

  const pixelDeltaY =
    deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 120 : deltaY;

  const zoomDelta = -pixelDeltaY * sensitivity;
  const pending = remainderZoom + zoomDelta;

  const stepCount =
    pending >= 0 ? Math.floor(pending / snap) : Math.ceil(pending / snap);

  if (stepCount === 0) {
    return {
      nextZoom: currentZoom,
      remainderZoom: pending,
      changed: false,
    };
  }

  const rawTarget = currentZoom + stepCount * snap;
  const clamped = Math.max(minZoom, Math.min(maxZoom, rawTarget));
  const snapped = Math.round(clamped / snap) * snap;
  const nextZoom = Math.max(
    minZoom,
    Math.min(maxZoom, Number(snapped.toFixed(4))),
  );

  if (Math.abs(nextZoom - currentZoom) < 1e-6) {
    return {
      nextZoom: currentZoom,
      remainderZoom: 0,
      changed: false,
    };
  }

  return {
    nextZoom,
    remainderZoom: pending - stepCount * snap,
    changed: true,
  };
}

/**
 * Menghitung level zoom untuk Safari GestureEvent (gesturechange scale).
 */
export function computeGestureScaleZoom(input: {
  baseZoom: number;
  scale: number;
  minZoom: number;
  maxZoom: number;
  snap?: number;
}): number {
  const { baseZoom, scale, minZoom, maxZoom, snap = MAP_ZOOM_SNAP } = input;
  if (!Number.isFinite(scale) || scale <= 0) return baseZoom;
  const raw = baseZoom + Math.log2(scale);
  const snapped = Math.round(raw / snap) * snap;
  return Math.max(minZoom, Math.min(maxZoom, Number(snapped.toFixed(4))));
}

/**
 * Mengonversi posisi kursor dari tengah viewport layar ke koordinat titik
 * kanvas peta Leaflet yang sedang diputar sebesar bearingDeg.
 */
export function screenOffsetToRotatedContainerPoint(input: {
  offsetFromCenterX: number;
  offsetFromCenterY: number;
  bearingDeg: number;
  canvasWidthPx: number;
  canvasHeightPx: number;
}): { x: number; y: number } {
  const {
    offsetFromCenterX,
    offsetFromCenterY,
    bearingDeg,
    canvasWidthPx,
    canvasHeightPx,
  } = input;
  const rad = (-bearingDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localX = offsetFromCenterX * cos - offsetFromCenterY * sin;
  const localY = offsetFromCenterX * sin + offsetFromCenterY * cos;
  return {
    x: canvasWidthPx / 2 + localX,
    y: canvasHeightPx / 2 + localY,
  };
}

interface SafariGestureEvent extends UIEvent {
  scale: number;
  clientX?: number;
  clientY?: number;
}

export interface PinchZoomAttachOptions {
  element: HTMLElement;
  getZoom: () => number;
  getMinZoom: () => number;
  getMaxZoom: () => number;
  getBearingDeg?: () => number;
  getCanvasSize?: () => { width: number; height: number };
  onZoomAroundClientPoint: (
    containerPoint: { x: number; y: number },
    nextZoom: number,
  ) => void;
}

/**
 * Mengaktifkan zoom cubit (pinch-to-zoom) dari touchpad/trackpad maupun
 * Ctrl+scroll kursor tanpa mengganggu scroll halaman biasa.
 */
export function attachPinchZoomListeners(
  options: PinchZoomAttachOptions,
): () => void {
  const {
    element,
    getZoom,
    getMinZoom,
    getMaxZoom,
    getBearingDeg,
    getCanvasSize,
    onZoomAroundClientPoint,
  } = options;

  let remainderZoom = 0;
  let lastWheelTime = 0;
  let gestureBaseZoom: number | null = null;

  function toContainerPoint(clientX: number, clientY: number) {
    const rect = element.getBoundingClientRect();
    const bearing = getBearingDeg ? getBearingDeg() : 0;
    const size = getCanvasSize
      ? getCanvasSize()
      : { width: rect.width, height: rect.height };
    const offsetX = clientX - (rect.left + rect.width / 2);
    const offsetY = clientY - (rect.top + rect.height / 2);
    return screenOffsetToRotatedContainerPoint({
      offsetFromCenterX: offsetX,
      offsetFromCenterY: offsetY,
      bearingDeg: bearing,
      canvasWidthPx: size.width,
      canvasHeightPx: size.height,
    });
  }

  function handleWheel(event: WheelEvent) {
    if (!isPinchWheelEvent(event)) return;

    event.preventDefault();
    event.stopPropagation();

    const now = Date.now();
    if (now - lastWheelTime > 250) {
      remainderZoom = 0;
    }
    lastWheelTime = now;

    const currentZoom = getZoom();
    const minZoom = getMinZoom();
    const maxZoom = getMaxZoom();

    const res = accumulatePinchZoom({
      currentZoom,
      remainderZoom,
      deltaY: event.deltaY,
      deltaMode: event.deltaMode,
      minZoom,
      maxZoom,
    });
    remainderZoom = res.remainderZoom;

    if (res.changed) {
      onZoomAroundClientPoint(
        toContainerPoint(event.clientX, event.clientY),
        res.nextZoom,
      );
    }
  }

  function handleGestureStart(event: Event) {
    const gEvent = event as SafariGestureEvent;
    gEvent.preventDefault();
    gestureBaseZoom = getZoom();
  }

  function handleGestureChange(event: Event) {
    const gEvent = event as SafariGestureEvent;
    if (gestureBaseZoom === null) return;
    gEvent.preventDefault();
    const nextZoom = computeGestureScaleZoom({
      baseZoom: gestureBaseZoom,
      scale: gEvent.scale,
      minZoom: getMinZoom(),
      maxZoom: getMaxZoom(),
    });
    if (Math.abs(nextZoom - getZoom()) >= 1e-4) {
      const rect = element.getBoundingClientRect();
      const clientX =
        typeof gEvent.clientX === 'number'
          ? gEvent.clientX
          : rect.left + rect.width / 2;
      const clientY =
        typeof gEvent.clientY === 'number'
          ? gEvent.clientY
          : rect.top + rect.height / 2;
      onZoomAroundClientPoint(toContainerPoint(clientX, clientY), nextZoom);
    }
  }

  function handleGestureEnd() {
    gestureBaseZoom = null;
  }

  element.addEventListener('wheel', handleWheel, {
    passive: false,
    capture: true,
  });
  element.addEventListener('gesturestart', handleGestureStart, {
    passive: false,
  });
  element.addEventListener('gesturechange', handleGestureChange, {
    passive: false,
  });
  element.addEventListener('gestureend', handleGestureEnd);

  return () => {
    element.removeEventListener('wheel', handleWheel, { capture: true });
    element.removeEventListener('gesturestart', handleGestureStart);
    element.removeEventListener('gesturechange', handleGestureChange);
    element.removeEventListener('gestureend', handleGestureEnd);
  };
}
