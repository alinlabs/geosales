import type LType from 'leaflet';
import type { GeographicBounds } from '@/lib/peta/map-bounds';
import type { CrmKategoriRecord } from '@/types/blueprint';
import { getKlienKategoriMeta } from '@/pages/admin/database/lib/klien-kategori';

export function isDarkThemeActive(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export function toLeafletBounds(
  L: typeof LType,
  bounds: GeographicBounds,
): LType.LatLngBounds {
  return L.latLngBounds(
    [bounds.south, bounds.west],
    [bounds.north, bounds.east],
  );
}

export function getPinPalette(kategori: CrmKategoriRecord): {
  fill: string;
  stroke: string;
  label: string;
} {
  if (kategori === 'mitra_strategis') {
    return {
      fill: '#0EA5E9',
      stroke: '#0369A1',
      label: 'Mitra Strategis',
    };
  }
  const meta = getKlienKategoriMeta(kategori);
  return {
    fill: meta.hex,
    stroke: meta.strokeHex,
    label: meta.label,
  };
}

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildMarkerSvg(
  kategori: CrmKategoriRecord,
  isSelected: boolean,
): string {
  const palette = getPinPalette(kategori);
  const size = isSelected ? 36 : 28;
  const strokeWidth = isSelected ? 2.6 : 1.8;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2C7.86 2 4.5 5.36 4.5 9.5c0 5.33 6.32 11.42 7.05 12.1a.66.66 0 0 0 .9 0C13.18 20.92 19.5 14.83 19.5 9.5 19.5 5.36 16.14 2 12 2Z" fill="${palette.fill}" stroke="${isSelected ? '#FFFFFF' : palette.stroke}" stroke-width="${strokeWidth}" />
    <circle cx="12" cy="9.5" r="3" fill="#0F172A" />
  </svg>`;
}

export function buildDraftMarkerSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="#D4A843" fill-opacity="0.22" stroke="#D4A843" stroke-width="2" stroke-dasharray="3 2" />
    <circle cx="12" cy="12" r="3.2" fill="#D4A843" stroke="#0F172A" stroke-width="1.5" />
  </svg>`;
}
