/**
 * Utilitas murni untuk posisi pin & tautan detail popup peta GeoMarketing.
 */

export interface MapPinHrefInput {
  id: string;
  kategori: string;
  principalId?: string | null;
}

/**
 * Menghitung offset vertikal (px) agar titik yang diklik berada tepat di tengah
 * secara horizontal dan sedikit ke bawah sehingga popup floating di atasnya
 * memiliki ruang yang lega tanpa terpotong.
 */
export function computePinCenterOffsetPx(containerHeightPx: number): number {
  const safeHeight =
    Number.isFinite(containerHeightPx) && containerHeightPx > 0
      ? containerHeightPx
      : 320;
  return Math.min(96, Math.max(28, Math.round(safeHeight * 0.16)));
}

/**
 * Menghasilkan URL halaman detail untuk pin Klien maupun Mitra (Principal atau
 * GeoMarketing non-principal).
 */
export function resolveMapPinDetailHref(pin: MapPinHrefInput): string {
  if (pin.kategori === 'mitra_strategis') {
    const rawId =
      typeof pin.principalId === 'string' && pin.principalId.trim()
        ? pin.principalId.trim()
        : pin.id.trim();
    return `/admin/database/mitra/${encodeURIComponent(rawId)}`;
  }
  return `/admin/database/klien/${encodeURIComponent(pin.id.trim())}`;
}
