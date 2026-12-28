export interface VisualViewportMetrics {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/**
 * Menghitung batas area layar yang benar-benar terlihat (termasuk saat
 * keyboard virtual iOS/Android terbuka dan mengubah visualViewport).
 */
export function getVisualViewportMetrics(): VisualViewportMetrics {
  if (typeof window === 'undefined') {
    return { top: 0, left: 0, right: 1280, bottom: 720, width: 1280, height: 720 };
  }

  const vv = window.visualViewport;
  if (!vv) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    return { top: 0, left: 0, right: width, bottom: height, width, height };
  }

  const top = Math.max(0, Math.round(vv.offsetTop));
  const left = Math.max(0, Math.round(vv.offsetLeft));
  const width = Math.max(0, Math.round(vv.width));
  const height = Math.max(0, Math.round(vv.height));

  return {
    top,
    left,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

/**
 * Menghitung posisi & tinggi maksimum panel floating (dropdown/popover/suggestion)
 * agar selalu berada di dalam visualViewport (tidak tertutup keyboard virtual).
 */
export function computePopoverPlacement(input: {
  anchorTop: number;
  anchorBottom: number;
  viewportTop: number;
  viewportBottom: number;
  preferredMaxHeight: number;
  minBelowSpace?: number;
  gap?: number;
  margin?: number;
}): {
  openAbove: boolean;
  top: number;
  maxHeight: number;
} {
  const gap = input.gap ?? 6;
  const margin = input.margin ?? 12;
  const minBelowSpace = input.minBelowSpace ?? 180;

  const availableBelow = Math.max(0, input.viewportBottom - input.anchorBottom - gap - margin);
  const availableAbove = Math.max(0, input.anchorTop - input.viewportTop - gap - margin);
  const openAbove = availableBelow < minBelowSpace && availableAbove > availableBelow;

  if (openAbove) {
    const maxHeight = Math.max(120, Math.min(input.preferredMaxHeight, availableAbove));
    const top = Math.max(input.viewportTop + margin, input.anchorTop - gap - maxHeight);
    return { openAbove: true, top, maxHeight };
  }

  const maxHeight = Math.max(120, Math.min(input.preferredMaxHeight, availableBelow));
  const top = Math.min(input.anchorBottom + gap, Math.max(input.viewportTop + margin, input.viewportBottom - margin - maxHeight));
  return { openAbove: false, top, maxHeight };
}

/**
 * Mendaftarkan listener resize & scroll pada visualViewport bila tersedia.
 */
export function subscribeVisualViewport(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.visualViewport) {
    return () => {};
  }
  const vv = window.visualViewport;
  vv.addEventListener('resize', callback);
  vv.addEventListener('scroll', callback);
  return () => {
    vv.removeEventListener('resize', callback);
    vv.removeEventListener('scroll', callback);
  };
}
