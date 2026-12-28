import { Loader2, Navigation, Route as RouteIcon } from 'lucide-react';
import { Badge, Card } from '@/components';
import {
  formatDurationId,
  ROAD_CLASS_LABELS,
  ROUTE_SOURCE_LABELS,
  type ResolvedSalesRoute,
  type RoadClass,
} from '@/lib/peta/road-routing';
import { formatDistanceId } from '@/services/sales-logic';

export interface RouteCorridorPanelProps {
  route: ResolvedSalesRoute | null;
  loading: boolean;
  title?: string;
  emptyText?: string;
  selectedLegIndex?: number | null;
  onSelectLeg?: (index: number | null) => void;
  compact?: boolean;
}

function roadClassBadgeVariant(roadClass: RoadClass): 'accent' | 'warning' | 'default' {
  if (roadClass === 'tol') return 'warning';
  if (roadClass === 'arteri') return 'accent';
  return 'default';
}

export function RouteCorridorPanel({
  route,
  loading,
  title = 'Rute & Koridor Jalan Terdeteksi',
  emptyText = 'Tambahkan minimal 2 titik koordinat untuk mendeteksi rute jalan yang dilalui.',
  selectedLegIndex = null,
  onSelectLeg,
  compact = false,
}: RouteCorridorPanelProps) {
  return (
    <Card className="overflow-hidden" data-testid="route-corridor-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--warna-border)] px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <RouteIcon className="h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
            <h2 className="truncate text-sm font-semibold text-[var(--warna-teks-utama)]">
              {title}
            </h2>
          </div>
          {route && route.primaryRouteLabel && (
            <p className="mt-0.5 truncate text-[11px] text-[var(--warna-teks-muted)]">
              Koridor utama: <span className="font-medium text-[var(--warna-teks-sekunder)]">{route.primaryRouteLabel}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--warna-teks-muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              Memetakan rute jalan...
            </span>
          )}
          {!loading && route && route.coordinates.length >= 2 && (() => {
            const isFallbackStraight =
              route.source === 'straight' &&
              route.primaryRouteLabel.toLowerCase().includes('tidak tersedia');
            const badgeVariant =
              route.source === 'osrm_match'
                ? 'success'
                : route.source === 'osrm_route'
                  ? 'accent'
                  : isFallbackStraight
                    ? 'warning'
                    : 'default';
            const badgeLabel =
              route.source === 'straight' && !isFallbackStraight
                ? 'Garis Lurus'
                : ROUTE_SOURCE_LABELS[route.source];
            return <Badge variant={badgeVariant}>{badgeLabel}</Badge>;
          })()}
        </div>
      </div>

      {!loading && (!route || route.coordinates.length < 2) ? (
        <p className="px-4 py-5 text-center text-xs text-[var(--warna-teks-muted)]">
          {emptyText}
        </p>
      ) : (
        <div className="space-y-4 p-4">
          {route && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 tabular-nums">
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 px-3 py-2">
                <p className="text-[11px] text-[var(--warna-teks-muted)]">
                  {route.source === 'straight' ? 'Estimasi Jarak Lurus' : 'Jarak Rute Jalan'}
                </p>
                <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                  {formatDistanceId(route.distanceKm)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 px-3 py-2">
                <p className="text-[11px] text-[var(--warna-teks-muted)]">Estimasi Tempuh</p>
                <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                  {formatDurationId(route.durationMinutes)}
                </p>
              </div>
              <div className="col-span-2 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 px-3 py-2 sm:col-span-1">
                <p className="text-[11px] text-[var(--warna-teks-muted)]">Koridor Terdeteksi</p>
                <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                  {route.roads.length > 0 ? `${route.roads.length} ruas jalan` : 'Belum tersedia'}
                </p>
              </div>
            </div>
          )}

          {route && route.roads.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wide text-[var(--warna-teks-muted)] uppercase">
                Ruas Jalan yang Dilalui
              </p>
              <div className={compact ? 'grid grid-cols-1 gap-1.5 sm:grid-cols-2' : 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'}>
                {route.roads.slice(0, compact ? 6 : 9).map((road, idx) => (
                  <div
                    key={`${road.name}-${road.ref ?? ''}-${idx}`}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--warna-teks-utama)]" title={road.name}>
                        {road.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant={roadClassBadgeVariant(road.roadClass)}>
                          {ROAD_CLASS_LABELS[road.roadClass]}
                        </Badge>
                        {road.ref && !road.name.toLowerCase().includes(road.ref.toLowerCase()) && (
                          <span className="text-[10px] font-medium text-[var(--warna-teks-muted)]">
                            {road.ref}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                        {formatDistanceId(road.distanceKm)}
                      </p>
                      <p className="text-[10px] text-[var(--warna-teks-muted)]">
                        ~{formatDurationId(road.durationMinutes)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {route && route.legs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wide text-[var(--warna-teks-muted)] uppercase">
                  Rincian Segmen Perjalanan ({route.legs.length})
                </p>
                {onSelectLeg && selectedLegIndex !== null && (
                  <button
                    type="button"
                    onClick={() => onSelectLeg(null)}
                    className="cursor-pointer text-[11px] font-medium text-[var(--warna-aksen-emas)] hover:underline"
                  >
                    Tampilkan semua
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {route.legs.slice(0, compact ? 8 : 16).map((leg) => {
                  const active = selectedLegIndex === leg.index;
                  const interactive = Boolean(onSelectLeg);
                  const content = (
                    <>
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                            active
                              ? 'bg-[var(--warna-aksen-emas)] text-slate-950'
                              : 'bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-utama)] border border-[var(--warna-border)]'
                          }`}
                        >
                          {leg.index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[var(--warna-teks-utama)]">
                            {leg.fromLabel} <span className="text-[var(--warna-teks-muted)]">→</span> {leg.toLabel}
                          </p>
                          <p className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-[11px] text-[var(--warna-teks-muted)]">
                            <Navigation className="h-3 w-3 shrink-0 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                            <span className="truncate">
                              {leg.roads.length > 0 ? `via ${leg.primaryRouteLabel}` : leg.primaryRouteLabel}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                          {formatDistanceId(leg.distanceKm)}
                        </p>
                        <p className="text-[10px] text-[var(--warna-teks-muted)]">
                          {leg.durationMinutes !== null ? `~${formatDurationId(leg.durationMinutes)}` : 'Estimasi'}
                        </p>
                      </div>
                    </>
                  );

                  if (interactive) {
                    return (
                      <button
                        key={`leg-${leg.index}`}
                        type="button"
                        onClick={() => onSelectLeg?.(active ? null : leg.index)}
                        aria-pressed={active}
                        className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas)]/10'
                            : 'border-[var(--warna-border)] bg-[var(--warna-permukaan)] hover:border-[var(--warna-aksen-emas)]/60'
                        }`}
                      >
                        {content}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={`leg-${leg.index}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3 py-2"
                    >
                      {content}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {route && route.source === 'straight' && (
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              {route.primaryRouteLabel.toLowerCase().includes('tidak tersedia')
                ? 'Layanan rute jalan sedang tidak dapat dijangkau dari perangkat ini, sehingga sementara ditampilkan sebagai estimasi garis lurus putus-putus.'
                : 'Mode garis lurus aktif: jarak dihitung langsung antar titik pada masing-masing pulau tanpa menyeberangi laut.'}
            </p>
          )}
          {route && (route.crossIslandJumpCount ?? 0) > 0 && (
            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
              Terdeteksi rute lintas pulau / antar sales: garis diputus otomatis dan dimulai ulang di setiap pulau.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
