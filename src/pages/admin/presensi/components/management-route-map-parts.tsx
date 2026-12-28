import type LType from 'leaflet';
import { Loader2 } from 'lucide-react';
import type { ResolvedSalesRoute, RouteLineMode } from '@/lib/peta/road-routing';
import type { RouteStopRecord } from '@/services/sales-logic';

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatTimeWib(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

export function buildArrowIcon(L: typeof LType, bearingDeg: number, color: string): LType.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<div style="width:18px;height:18px;display:flex;align-items:center;justify-content:center;transform:rotate(${Math.round(bearingDeg)}deg);pointer-events:none;">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 2L13 12L8 9.5L3 12L8 2Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round"/>
      </svg>
    </div>`,
  });
}

export function findNearestStopLabel(
  lat: number,
  lon: number,
  stops: readonly RouteStopRecord[],
): string | null {
  let best: { label: string; distSq: number } | null = null;
  for (const s of stops) {
    const dLat = s.latitude - lat;
    const dLon = s.longitude - lon;
    const distSq = dLat * dLat + dLon * dLon;
    if (distSq <= 0.00001 && (!best || distSq < best.distSq)) {
      best = { label: `#${s.urutan} ${s.matchedLabel}`, distSq };
    }
  }
  return best?.label ?? null;
}

export function ManagementRouteMapModeToggle({
  activeLineMode,
  onSelectLineMode,
}: {
  activeLineMode: RouteLineMode;
  onSelectLineMode: (mode: RouteLineMode) => void;
}) {
  return (
      <div
        data-map-control="true"
        role="group"
        aria-label="Mode garis rute"
        className="absolute top-3 left-3 z-[400] inline-flex items-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)]/95 p-0.5 text-[11px] font-medium shadow-sm backdrop-blur-sm"
      >
        <button
          type="button"
          data-testid="route-mode-road"
          aria-pressed={activeLineMode === 'road'}
          onClick={() => onSelectLineMode('road')}
          className={`cursor-pointer rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
            activeLineMode === 'road'
              ? 'bg-[var(--warna-aksen-emas)] text-slate-950 font-semibold'
              : 'text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]'
          }`}
        >
          Rute Jalan
        </button>
        <button
          type="button"
          data-testid="route-mode-straight"
          aria-pressed={activeLineMode === 'straight'}
          onClick={() => onSelectLineMode('straight')}
          className={`cursor-pointer rounded px-2.5 py-1 transition-colors whitespace-nowrap ${
            activeLineMode === 'straight'
              ? 'bg-[var(--warna-aksen-emas)] text-slate-950 font-semibold'
              : 'text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]'
          }`}
        >
          Garis Lurus
        </button>
      </div>
  );
}

export function ManagementRouteMapStatusBar({
  routeLoading,
  resolvedRoute,
  activeLineMode,
}: {
  routeLoading: boolean;
  resolvedRoute: ResolvedSalesRoute | null;
  activeLineMode: RouteLineMode;
}) {
  if (!routeLoading && !(resolvedRoute && resolvedRoute.coordinates.length >= 2)) {
    return null;
  }
  return (
        <div
          data-map-control="true"
          className="pointer-events-none absolute bottom-3 left-3 z-[400] flex max-w-[85%] items-center gap-1.5 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)]/95 px-2.5 py-1 text-[11px] text-[var(--warna-teks-utama)] shadow-sm"
        >
          {routeLoading ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span>Mendeteksi rute jalan dari jejak GPS...</span>
            </>
          ) : resolvedRoute ? (
            <>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  activeLineMode === 'straight'
                    ? 'bg-slate-600'
                    : resolvedRoute.source === 'osrm_match'
                      ? 'bg-blue-600'
                      : resolvedRoute.source === 'osrm_route'
                        ? 'bg-sky-600'
                        : 'bg-slate-500'
                }`}
              />
              <span className="truncate font-medium">
                {activeLineMode === 'straight'
                  ? `Garis lurus · ${resolvedRoute.distanceKm.toFixed(1).replace('.', ',')} km`
                  : resolvedRoute.source === 'straight'
                    ? 'Garis lurus (rute jalan offline)'
                    : resolvedRoute.primaryRouteLabel}
                {(resolvedRoute.crossIslandJumpCount ?? 0) > 0 ? ' · Lintas pulau terpisah' : ''}
              </span>
            </>
          ) : null}
        </div>
  );
}
