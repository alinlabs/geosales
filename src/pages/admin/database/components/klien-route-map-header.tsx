import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components';
import { formatDistanceLabel, formatDurationLabel, type RouteSummary, type UserCoords } from './klien-route-map-helpers';

export interface KlienRouteMapHeaderProps {
  destinationName: string;
  locating: boolean;
  routeLoading: boolean;
  routeSummary: RouteSummary | null;
  userCoords: UserCoords | null;
  locationError: string | null;
  googleMapsUrl: string;
  onRefresh: () => void;
}

export function KlienRouteMapHeader({
  destinationName,
  locating,
  routeLoading,
  routeSummary,
  userCoords,
  locationError,
  googleMapsUrl,
  onRefresh,
}: KlienRouteMapHeaderProps) {
  return (
      <div className="flex flex-col gap-3 border-b border-[var(--warna-border)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
            Rute Menuju {destinationName}
          </h3>

          {(locating || routeLoading || (routeSummary && userCoords) || locationError) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--warna-teks-sekunder)]">
              {locating || routeLoading ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>
                    {locating
                      ? 'Mendeteksi lokasi Anda saat ini...'
                      : 'Menghitung rute perjalanan...'}
                  </span>
                </span>
              ) : routeSummary && userCoords ? (
                <>
                  <span className="tabular-nums font-semibold text-[var(--warna-teks-utama)]">
                    Jarak: {formatDistanceLabel(routeSummary.distanceKm)}
                  </span>
                  {routeSummary.durationMinutes !== null ? (
                    <span className="tabular-nums">
                      Est. {formatDurationLabel(routeSummary.durationMinutes)}
                    </span>
                  ) : (
                    <span>Garis lurus (rute jalan tidak tersedia)</span>
                  )}
                </>
              ) : locationError ? (
                <span>{locationError}</span>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            isLoading={locating}
            data-testid="btn-refresh-route"
          >
            {!locating && (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {userCoords ? 'Muat Ulang Rute' : 'Gunakan Lokasi Saya'}
            </span>
          </Button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="link-google-maps-route"
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-md border border-[var(--warna-border-kuat)] bg-transparent px-3 py-1.5 text-xs font-semibold text-[var(--warna-teks-utama)] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buka Navigasi</span>
          </a>
        </div>
      </div>
  );
}
