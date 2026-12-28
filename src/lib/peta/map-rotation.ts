export interface Point2D {
  x: number;
  y: number;
}

/**
 * Normalisasi sudut rotasi peta ke rentang (-180, 180] derajat.
 */
export function normalizeBearingDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let value = deg % 360;
  if (value > 180) value -= 360;
  if (value <= -180) value += 360;
  if (Math.abs(value) < 0.01 || Math.abs(value - 180) < 0.01) {
    return Math.abs(value) < 0.01 ? 0 : 180;
  }
  return value;
}

/**
 * Menghitung ukuran sisi kanvas persegi minimum agar tidak muncul celah sudut
 * saat peta diputar ke sudut mana pun (termasuk 45°).
 */
export function computeRotatedCanvasSize(
  viewportWidthPx: number,
  viewportHeightPx: number,
  bleedPx = 24,
): number {
  const safeW = Math.max(120, Number.isFinite(viewportWidthPx) ? viewportWidthPx : 720);
  const safeH = Math.max(120, Number.isFinite(viewportHeightPx) ? viewportHeightPx : 400);
  const safeBleed = Math.max(0, Number.isFinite(bleedPx) ? bleedPx : 0);
  return Math.ceil(Math.hypot(safeW, safeH)) + safeBleed;
}

/**
 * Mengonversi delta drag pointer pada layar (screen space) ke delta panBy Leaflet
 * pada sumbu lokal peta yang diputar searah jarum jam sebesar `bearingDeg`.
 */
export function screenDeltaToMapPanDelta(
  screenDx: number,
  screenDy: number,
  bearingDeg: number,
): Point2D {
  const rad = (bearingDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localDx = screenDx * cos + screenDy * sin;
  const localDy = -screenDx * sin + screenDy * cos;
  return {
    x: -localDx,
    y: -localDy,
  };
}

/**
 * Menghitung sudut (derajat) dari titik pusat ke titik pointer, atau antar dua titik sentuh.
 */
export function computeAngleDeg(from: Point2D, to: Point2D): number {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

/**
 * Menghitung selisih sudut terpendek dalam rentang (-180, 180] derajat.
 */
export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  return normalizeBearingDeg(toDeg - fromDeg);
}
