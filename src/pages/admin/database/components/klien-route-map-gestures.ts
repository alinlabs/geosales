import {
  type Dispatch,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import type LType from 'leaflet';
import {
  computeAngleDeg,
  normalizeBearingDeg,
  screenDeltaToMapPanDelta,
  shortestAngleDeltaDeg,
} from '@/lib/peta/map-rotation';

export interface RouteMapDragInteraction {
  mode: 'pan' | 'rotate';
  pointerId: number;
  lastX: number;
  lastY: number;
  lastAngleDeg: number;
}

export function createKlienRouteMapGestureHandlers(params: {
  mapRef: MutableRefObject<LType.Map | null>;
  viewportRef: MutableRefObject<HTMLDivElement | null>;
  bearingRef: MutableRefObject<number>;
  dragInteractionRef: MutableRefObject<RouteMapDragInteraction | null>;
  touchRotateRef: MutableRefObject<{ lastAngleDeg: number } | null>;
  setBearingDeg: Dispatch<SetStateAction<number>>;
}) {
  const { mapRef, viewportRef, bearingRef, dragInteractionRef, touchRotateRef, setBearingDeg } = params;

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-map-control="true"]')) return;
    const vp = viewportRef.current;
    if (!vp) return;

    if (event.shiftKey && event.button === 0) {
      event.preventDefault();
      event.stopPropagation();
      const rect = vp.getBoundingClientRect();
      const center = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      dragInteractionRef.current = {
        mode: 'rotate',
        pointerId: event.pointerId,
        lastX: event.clientX,
        lastY: event.clientY,
        lastAngleDeg: computeAngleDeg(center, {
          x: event.clientX,
          y: event.clientY,
        }),
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }

    if (
      event.pointerType === 'mouse' &&
      event.button === 0 &&
      Math.abs(bearingRef.current) > 0.01
    ) {
      if (target?.closest('.leaflet-popup')) return;
      event.preventDefault();
      dragInteractionRef.current = {
        mode: 'pan',
        pointerId: event.pointerId,
        lastX: event.clientX,
        lastY: event.clientY,
        lastAngleDeg: 0,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }

  function handleViewportPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragInteractionRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (drag.mode === 'rotate') {
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const center = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      const nextAngle = computeAngleDeg(center, {
        x: event.clientX,
        y: event.clientY,
      });
      const delta = shortestAngleDeltaDeg(drag.lastAngleDeg, nextAngle);
      drag.lastAngleDeg = nextAngle;
      setBearingDeg((prev) => normalizeBearingDeg(prev + delta));
      return;
    }

    const map = mapRef.current;
    if (!map) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    const pan = screenDeltaToMapPanDelta(dx, dy, bearingRef.current);
    map.panBy([pan.x, pan.y], { animate: false });
  }

  function handleViewportPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragInteractionRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragInteractionRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleViewportTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    if (event.touches.length === 2) {
      const t0 = event.touches[0];
      const t1 = event.touches[1];
      if (!t0 || !t1) return;
      touchRotateRef.current = {
        lastAngleDeg: computeAngleDeg(
          { x: t0.clientX, y: t0.clientY },
          { x: t1.clientX, y: t1.clientY },
        ),
      };
    }
  }

  function handleViewportTouchMove(event: ReactTouchEvent<HTMLDivElement>) {
    if (event.touches.length === 2 && touchRotateRef.current) {
      const t0 = event.touches[0];
      const t1 = event.touches[1];
      if (!t0 || !t1) return;
      const nextAngle = computeAngleDeg(
        { x: t0.clientX, y: t0.clientY },
        { x: t1.clientX, y: t1.clientY },
      );
      const delta = shortestAngleDeltaDeg(
        touchRotateRef.current.lastAngleDeg,
        nextAngle,
      );
      touchRotateRef.current.lastAngleDeg = nextAngle;
      setBearingDeg((prev) => normalizeBearingDeg(prev + delta));
    }
  }

  function handleViewportTouchEnd(event: ReactTouchEvent<HTMLDivElement>) {
    if (event.touches.length < 2) {
      touchRotateRef.current = null;
    }
  }

  return {
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerEnd,
    handleViewportTouchStart,
    handleViewportTouchMove,
    handleViewportTouchEnd,
  };
}
