import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  Activity,
  ExternalLink,
  Gauge,
  MapPin,
  MessageSquareText,
  Route as RouteIcon,
  Settings,
  User,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@/components';
import { RouteCorridorPanel } from '@/components/shared/route-corridor-panel';
import type { AdminUserPublic } from '@/lib/keamanan/admin-permissions';
import {
  formatDurationId,
  ROAD_CLASS_LABELS,
  ROUTE_SOURCE_LABELS,
  type ResolvedSalesRoute,
  type RouteLineMode,
} from '@/lib/peta/road-routing';
import {
  DEFAULT_GPS_ROUTE_PREFS,
  readGpsRoutePrefs,
  subscribeGpsRoutePrefs,
  type GpsRoutePreferences,
} from '@/lib/utilitas/portal-preferences';
import {
  formatTanggalSingkatWib,
  formatTanggalWaktuWib,
} from '@/lib/utilitas/tanggal';
import { ManagementRouteMap } from '@/pages/admin/presensi/components/management-route-map';
import { saveSalesDelayExplanation } from '@/services/portal-extensions-db';
import {
  analyzeGpsRoute,
  buildGoogleMapsPointUrl,
  computeRouteTimeComparison,
  computeTrailDistanceKm,
  DELAY_REASON_LABELS,
  formatDistanceId,
  formatDurasiKerja,
  getTodayWibDateIso,
  PRESENSI_TIPE_LABELS,
  ROUTE_STOP_STATUS_LABELS,
  isValidLatitudeLongitude,
} from '@/services/sales-logic';
import type {
  GeoMarketingPin,
  SalesDelayExplanationRecord,
  SalesDelayReasonCategory,
  SalesGpsPointRecord,
  SalesPresensiRecord,
  SalesVisitRecord,
} from '@/types/blueprint';

export interface SalesRouteMonitorSnapshot {
  filteredGpsPoints: SalesGpsPointRecord[];
  plannedVisits: SalesVisitRecord[];
  detectedStopsCount: number;
  resolvedRoute: ResolvedSalesRoute | null;
}

export interface SalesRouteMonitorViewProps {
  user: AdminUserPublic;
  presensi: readonly SalesPresensiRecord[];
  visits: readonly SalesVisitRecord[];
  gpsPoints: readonly SalesGpsPointRecord[];
  delayExplanations: readonly SalesDelayExplanationRecord[];
  onDelayExplanationsChanged: (next: SalesDelayExplanationRecord[]) => void;
  pins: readonly GeoMarketingPin[];
  filterTanggal: string;
  onChangeTanggal?: (nextTanggal: string) => void;
  /** Jika diisi, rute dikunci hanya untuk 1 akun sales (mode Detail Sales). */
  lockedSalesId?: string;
  lockedSalesNama?: string;
  /** Mode semua sales (halaman Rute Sales): opsional selector sales. */
  selectedSalesId?: string;
  onChangeSalesId?: (nextId: string) => void;
  salesOptions?: readonly { id: string; nama: string }[];
  searchQuery?: string;
  onSnapshotChange?: (snap: SalesRouteMonitorSnapshot) => void;
}

export function SalesRouteMonitorView({
  user,
  presensi,
  visits,
  gpsPoints,
  delayExplanations,
  onDelayExplanationsChanged,
  pins,
  filterTanggal,
  onChangeTanggal,
  lockedSalesId,
  lockedSalesNama,
  selectedSalesId = 'semua',
  onChangeSalesId,
  salesOptions = [],
  searchQuery = '',
  onSnapshotChange,
}: SalesRouteMonitorViewProps) {
  const { pushFeedback } = useToast();
  const todayIso = useMemo(() => getTodayWibDateIso(), []);
  const effectiveSalesId = lockedSalesId || selectedSalesId || 'semua';

  const [gpsPrefs, setGpsPrefs] = useState<GpsRoutePreferences>(DEFAULT_GPS_ROUTE_PREFS);
  const [radiusMeters, setRadiusMeters] = useState<number>(
    DEFAULT_GPS_ROUTE_PREFS.mangkirRadiusMeters,
  );
  const [focusedLocation, setFocusedLocation] = useState<{
    lat: number;
    lon: number;
    label?: string;
    token: number;
  } | null>(null);
  const [delayModal, setDelayModal] = useState<{
    legKey: string;
    legLabel: string;
    estimatedMinutes: number;
    actualMinutes: number;
    diffMinutes: number;
    reasonCategory: SalesDelayReasonCategory;
    note: string;
  } | null>(null);
  const [resolvedRoute, setResolvedRoute] = useState<ResolvedSalesRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [selectedLegIndex, setSelectedLegIndex] = useState<number | null>(null);
  const [routeLineMode, setRouteLineMode] = useState<RouteLineMode>('road');

  useEffect(() => {
    const initialPrefs = readGpsRoutePrefs();
    setGpsPrefs(initialPrefs);
    setRadiusMeters(initialPrefs.mangkirRadiusMeters);
    return subscribeGpsRoutePrefs((next) => {
      setGpsPrefs(next);
      setRadiusMeters(next.mangkirRadiusMeters);
    });
  }, []);

  useEffect(() => {
    setSelectedLegIndex(null);
  }, [filterTanggal, effectiveSalesId]);

  const filteredGpsPoints = useMemo(() => {
    return gpsPoints.filter((g) => {
      if (filterTanggal && g.tanggal !== filterTanggal) return false;
      if (effectiveSalesId !== 'semua' && g.userId !== effectiveSalesId) return false;
      return true;
    });
  }, [gpsPoints, filterTanggal, effectiveSalesId]);

  const plannedVisitsForRoute = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visits.filter((v) => {
      if (filterTanggal && v.jadwalTanggal !== filterTanggal) return false;
      if (effectiveSalesId !== 'semua' && v.userId !== effectiveSalesId) return false;
      if (!q) return true;
      return (
        v.userNama.toLowerCase().includes(q) ||
        v.klienNama.toLowerCase().includes(q) ||
        v.alamat.toLowerCase().includes(q)
      );
    });
  }, [visits, filterTanggal, effectiveSalesId, searchQuery]);

  const updateLocationsForRoute = useMemo(() => {
    return presensi
      .filter((p) => {
        if (filterTanggal && p.tanggal !== filterTanggal) return false;
        if (effectiveSalesId !== 'semua' && p.userId !== effectiveSalesId) return false;
        return isValidLatitudeLongitude(p.latitude, p.longitude);
      })
      .map((p) => ({
        id: p.id,
        label: `Lokasi ${PRESENSI_TIPE_LABELS[p.tipe]}`,
        latitude: p.latitude,
        longitude: p.longitude,
      }));
  }, [presensi, filterTanggal, effectiveSalesId]);

  const routeAnalysis = useMemo(
    () =>
      analyzeGpsRoute(
        filteredGpsPoints,
        plannedVisitsForRoute,
        pins,
        updateLocationsForRoute,
        {
          mangkirRadiusMeters: radiusMeters,
          mangkirMinutes: gpsPrefs.mangkirMinutes,
          existingClientRadiusMeters: gpsPrefs.existingClientRadiusMeters,
          newCustomerRadiusMeters: gpsPrefs.newCustomerRadiusMeters,
          minDwellMinutes: gpsPrefs.minDwellMinutes,
          trafficMaxSpeedKmh: gpsPrefs.trafficMaxSpeedKmh,
        },
      ),
    [
      filteredGpsPoints,
      plannedVisitsForRoute,
      pins,
      updateLocationsForRoute,
      radiusMeters,
      gpsPrefs.mangkirMinutes,
      gpsPrefs.existingClientRadiusMeters,
      gpsPrefs.newCustomerRadiusMeters,
      gpsPrefs.minDwellMinutes,
      gpsPrefs.trafficMaxSpeedKmh,
    ],
  );
  const detectedStops = routeAnalysis.stops;

  useEffect(() => {
    onSnapshotChange?.({
      filteredGpsPoints,
      plannedVisits: plannedVisitsForRoute,
      detectedStopsCount: detectedStops.length,
      resolvedRoute,
    });
  }, [
    filteredGpsPoints,
    plannedVisitsForRoute,
    detectedStops.length,
    resolvedRoute,
    onSnapshotChange,
  ]);

  const totalTrailKm = useMemo(
    () =>
      resolvedRoute && resolvedRoute.coordinates.length >= 2
        ? resolvedRoute.distanceKm
        : computeTrailDistanceKm(filteredGpsPoints),
    [resolvedRoute, filteredGpsPoints],
  );

  const timeComparison = useMemo(
    () =>
      computeRouteTimeComparison({
        orderedVisits: plannedVisitsForRoute,
        gpsPoints: filteredGpsPoints,
        trafficSegments: routeAnalysis.trafficSegments,
        stops: detectedStops,
        resolvedLegs: resolvedRoute?.legs,
        resolvedTotalDurationMinutes: resolvedRoute?.durationMinutes ?? null,
        totalDistanceKm: totalTrailKm,
        normalAvgSpeedKmh: gpsPrefs.normalAvgSpeedKmh,
        delayToleranceMinutes: gpsPrefs.delayToleranceMinutes,
      }),
    [
      plannedVisitsForRoute,
      filteredGpsPoints,
      routeAnalysis.trafficSegments,
      detectedStops,
      resolvedRoute,
      totalTrailKm,
      gpsPrefs.normalAvgSpeedKmh,
      gpsPrefs.delayToleranceMinutes,
    ],
  );

  const activeExplanationByKey = useMemo(() => {
    const map = new Map<string, SalesDelayExplanationRecord>();
    for (const ex of delayExplanations) {
      if (filterTanggal && ex.tanggal !== filterTanggal) continue;
      if (effectiveSalesId !== 'semua' && ex.userId !== effectiveSalesId) continue;
      if (!map.has(ex.legKey)) map.set(ex.legKey, ex);
    }
    return map;
  }, [delayExplanations, filterTanggal, effectiveSalesId]);

  const isRoadDistance = Boolean(resolvedRoute && resolvedRoute.source !== 'straight');
  const totalDwellMinutes = useMemo(
    () => detectedStops.reduce((sum, s) => sum + s.durasiMenit, 0),
    [detectedStops],
  );
  const matchedStopsCount = useMemo(
    () =>
      detectedStops.filter(
        (s) => s.matchStatus === 'sesuai_rencana' || s.matchStatus === 'customer_baru',
      ).length,
    [detectedStops],
  );
  const mangkirStopsCount = routeAnalysis.mangkirCount;
  const unscheduledStopsCount = useMemo(
    () =>
      detectedStops.filter(
        (s) => s.matchStatus === 'tidak_terjadwal' || s.matchStatus === 'mangkir',
      ).length,
    [detectedStops],
  );

  function handleSaveAdminDelayNote() {
    if (!delayModal) return;
    const targetSalesId =
      effectiveSalesId !== 'semua'
        ? effectiveSalesId
        : plannedVisitsForRoute[0]?.userId ?? filteredGpsPoints[0]?.userId ?? user.id;
    const targetSalesNama =
      lockedSalesNama ||
      salesOptions.find((s) => s.id === targetSalesId)?.nama ||
      user.nama;
    const record: SalesDelayExplanationRecord = {
      id: `${targetSalesId}::${filterTanggal || todayIso}::${delayModal.legKey}`,
      userId: targetSalesId,
      userNama: targetSalesNama,
      tanggal: filterTanggal || todayIso,
      legKey: delayModal.legKey,
      legLabel: delayModal.legLabel,
      estimatedMinutes: delayModal.estimatedMinutes,
      actualMinutes: delayModal.actualMinutes,
      diffMinutes: delayModal.diffMinutes,
      reasonCategory: delayModal.reasonCategory,
      note: delayModal.note.trim(),
      submittedByRole: 'admin',
      updatedAtIso: new Date().toISOString(),
    };
    const next = saveSalesDelayExplanation(record);
    onDelayExplanationsChanged(next);
    setDelayModal(null);
    pushFeedback({
      ok: true,
      message: 'Catatan alasan keterlambatan rute berhasil disimpan.',
    });
  }

  return (
    <div className="space-y-4">
      {/* Kontrol Filter Rute */}
      <div className="flex flex-wrap items-end gap-3">
        {onChangeTanggal && (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="route-filter-tanggal"
              className="text-xs font-medium text-[var(--warna-teks-sekunder)]"
            >
              Tanggal
            </label>
            <input
              id="route-filter-tanggal"
              type="date"
              aria-label="Filter tanggal rute"
              value={filterTanggal}
              onChange={(e) => onChangeTanggal(e.target.value)}
              className="h-10 rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs text-[var(--warna-teks-utama)]"
            />
          </div>
        )}

        {!lockedSalesId && onChangeSalesId && (
          <div className="min-w-[200px] flex-1 sm:flex-none sm:w-64">
            <Select
              label="Pilih Sales"
              value={selectedSalesId}
              onChange={(e) => onChangeSalesId(e.target.value)}
              options={[
                { value: 'semua', label: 'Semua Sales' },
                ...salesOptions.map((s) => ({ value: s.id, label: s.nama })),
              ]}
            />
          </div>
        )}

        <div className="min-w-[180px] flex-1 sm:flex-none sm:w-52">
          <Select
            label="Radius Titik Diam"
            value={String(radiusMeters)}
            onChange={(e) => setRadiusMeters(Number(e.target.value) || 50)}
            options={[
              { value: '35', label: 'Sangat Ketat (35 m)' },
              { value: '50', label: 'Standar (50 meter)' },
              { value: '100', label: 'Ketat (100 meter)' },
              { value: '150', label: 'Sedang (150 meter)' },
              { value: '250', label: 'Luas (250 meter)' },
            ]}
          />
        </div>

        {!lockedSalesId && selectedSalesId !== 'semua' && (
          <Link
            to={`/admin/sales/${encodeURIComponent(selectedSalesId)}?tab=rute`}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-3 text-xs font-medium text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] whitespace-nowrap"
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buka Profil Sales</span>
          </Link>
        )}
      </div>

      {/* Ringkasan KPI Rute */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Jarak Tempuh</p>
            <RouteIcon className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-teks-utama)]">
            {formatDistanceId(totalTrailKm)}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            {routeLineMode === 'straight'
              ? `Garis lurus${(resolvedRoute?.crossIslandJumpCount ?? 0) > 0 ? ' · lintas pulau terpisah' : ''}`
              : isRoadDistance
                ? `Rute jalan${resolvedRoute?.durationMinutes !== null && resolvedRoute?.durationMinutes !== undefined ? ` · ~${formatDurationId(resolvedRoute.durationMinutes)}` : ''}`
                : `Dari ${filteredGpsPoints.length} titik GPS`}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Estimasi vs Real</p>
            <Gauge className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-teks-utama)]">
            {formatDurasiKerja(timeComparison.totalActualMinutes)}
          </p>
          <p
            className={`text-[11px] font-medium ${
              timeComparison.isTotalLate
                ? 'text-[var(--warna-error)]'
                : 'text-[var(--warna-sukses)]'
            }`}
          >
            Est. {formatDurasiKerja(timeComparison.totalEstimatedMinutes)}
            {timeComparison.totalActualMinutes > 0
              ? timeComparison.totalDiffMinutes > 0
                ? ` (+${timeComparison.totalDiffMinutes} mnt)`
                : ` (${timeComparison.totalDiffMinutes} mnt)`
              : ''}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Terdeteksi Macet</p>
            <Activity className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-amber-600">
            {formatDurasiKerja(routeAnalysis.totalTrafficMinutes)}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            {routeAnalysis.trafficSegments.length} segmen · {matchedStopsCount} checkpoint
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-[var(--warna-teks-muted)]">Mangkir / Tak Terjadwal</p>
            <MapPin className="h-4 w-4 text-[var(--warna-error)]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-lg font-semibold text-[var(--warna-error)]">
            {mangkirStopsCount} / {unscheduledStopsCount}
          </p>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            ≥ {gpsPrefs.mangkirMinutes} mnt · {radiusMeters} m (singgah {formatDurasiKerja(totalDwellMinutes)})
          </p>
        </Card>
      </div>

      {(routeAnalysis.offlinePointCount > 0 || routeAnalysis.maxGapMinutes >= 30) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 px-3.5 py-2 text-[11px] text-[var(--warna-teks-sekunder)]">
          <div className="flex flex-wrap items-center gap-3">
            {routeAnalysis.offlinePointCount > 0 && (
              <span>
                <strong className="text-amber-600">{routeAnalysis.offlinePointCount} titik</strong> direkam saat offline dan disinkronkan sesuai jam rekam asli.
              </span>
            )}
            {routeAnalysis.maxGapMinutes >= 30 && (
              <span>
                Jeda sinyal terbesar: <strong>{formatDurasiKerja(routeAnalysis.maxGapMinutes)}</strong> (cek bila HP sempat mati/aplikasi tertutup).
              </span>
            )}
          </div>
          <Link
            to="/admin/pengaturan?tab=gps"
            className="inline-flex items-center gap-1 font-medium text-[var(--warna-aksen-emas)] hover:underline"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Atur GPS ({gpsPrefs.intervalMinutes} mnt)</span>
          </Link>
        </div>
      )}

      {/* Peta Rute & Legenda */}
      <div className="space-y-2">
        <ManagementRouteMap
          trailPoints={filteredGpsPoints}
          stops={detectedStops}
          plannedVisits={plannedVisitsForRoute}
          trafficSegments={routeAnalysis.trafficSegments}
          radiusMeters={radiusMeters}
          highlightedLegIndex={selectedLegIndex}
          focusedLocation={focusedLocation}
          routeLineMode={routeLineMode}
          onChangeRouteLineMode={setRouteLineMode}
          onRouteResolved={(route, loading) => {
            setResolvedRoute(route);
            setRouteLoading(loading);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-[11px] text-[var(--warna-teks-muted)]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              Klien Lama ({gpsPrefs.existingClientRadiusMeters} m)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
              Customer Baru ({gpsPrefs.newCustomerRadiusMeters} m)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
              Klien Di Luar Rute
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-600" />
              Diam Singkat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-800" />
              Mangkir (≥{gpsPrefs.mangkirMinutes} mnt / {radiusMeters} m)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1 w-4 rounded bg-red-600" />
              Macet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
              Rute ({formatTanggalSingkatWib(filterTanggal || todayIso)})
            </span>
          </div>
          <Link
            to="/admin/pengaturan?tab=gps"
            className="inline-flex items-center gap-1 font-medium text-[var(--warna-aksen-emas)] hover:underline"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pengaturan Interval ({gpsPrefs.intervalMinutes} mnt)</span>
          </Link>
        </div>
      </div>

      <RouteCorridorPanel
        route={resolvedRoute}
        loading={routeLoading}
        selectedLegIndex={selectedLegIndex}
        onSelectLeg={setSelectedLegIndex}
        emptyText="Belum cukup titik GPS pada tanggal/sales yang dipilih untuk mendeteksi ruas jalan yang dilalui (minimal 2 titik koordinat)."
      />

      {/* Tabel Titik Singgah */}
      <Card className="overflow-hidden">
        <div className="border-b border-[var(--warna-border)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
            Verifikasi Titik Singgah & Durasi ({detectedStops.length})
          </h2>
          <p className="text-[11px] text-[var(--warna-teks-muted)]">
            Data diperoleh dari sesi lokasi aktif perangkat sales pada periode terpilih.
          </p>
        </div>
        {detectedStops.length === 0 ? (
          <p className="p-8 text-center text-xs text-[var(--warna-teks-muted)]">
            Belum ada rekam jejak GPS untuk tanggal/sales yang dipilih. Jejak lokasi tercatat otomatis saat sales mengaktifkan layanan lokasi dan melakukan presensi atau kunjungan.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                  <th className="px-4 py-2.5 font-semibold">Lokasi / Titik</th>
                  <th className="px-4 py-2.5 font-semibold">Status Verifikasi</th>
                  <th className="px-4 py-2.5 font-semibold">Rentang Waktu (WIB)</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Durasi</th>
                  <th className="px-4 py-2.5 font-semibold">Koordinat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {detectedStops.map((stop) => (
                  <tr
                    key={stop.id}
                    className="hover:bg-[var(--warna-permukaan-sekunder)]/40"
                  >
                    <td className="px-4 py-2.5 font-semibold">{stop.urutan}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-[var(--warna-teks-utama)]">
                        {stop.matchedLabel}
                      </p>
                      <p className="text-[11px] text-[var(--warna-teks-muted)]">
                        {stop.pointCount} titik GPS · sebaran {stop.maxRadiusMeters} m
                        {stop.jarakDariTargetMeter !== null
                          ? ` · jarak ${stop.jarakDariTargetMeter} m dari titik klien`
                          : ''}
                        {stop.hasOfflinePoints ? ' · termasuk riwayat offline' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          stop.matchStatus === 'sesuai_rencana'
                            ? 'success'
                            : stop.matchStatus === 'customer_baru'
                              ? 'accent'
                              : stop.matchStatus === 'klien_terdaftar' ||
                                  stop.matchStatus === 'tidak_terjadwal'
                                ? 'warning'
                                : 'danger'
                        }
                      >
                        {ROUTE_STOP_STATUS_LABELS[stop.matchStatus]}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                      <div>{formatTanggalWaktuWib(stop.startIso)}</div>
                      <div className="text-[11px] text-[var(--warna-teks-muted)]">
                        s/d {formatTanggalWaktuWib(stop.endIso)}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-[var(--warna-teks-utama)]">
                      {formatDurasiKerja(stop.durasiMenit)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setFocusedLocation({
                              lat: stop.latitude,
                              lon: stop.longitude,
                              label: stop.matchedLabel,
                              token: Date.now(),
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--warna-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
                        >
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>Cek di Peta</span>
                        </button>
                        <a
                          href={buildGoogleMapsPointUrl(stop.latitude, stop.longitude)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--warna-aksen-emas)] hover:underline"
                        >
                          <span>
                            {stop.latitude.toFixed(5)}, {stop.longitude.toFixed(5)}
                          </span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {routeAnalysis.trafficSegments.length > 0 && (
        <Card className="overflow-hidden">
          <div className="border-b border-[var(--warna-border)] px-4 py-3">
            <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Riwayat Segmen Macet / Bergerak Lambat ({routeAnalysis.trafficSegments.length})
            </h2>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Teridentifikasi bergerak lambat (≤ {gpsPrefs.trafficMaxSpeedKmh} km/jam) dan tidak diklasifikasikan sebagai titik diam mangkir.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                  <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                  <th className="px-4 py-2.5 font-semibold">Rentang Waktu (WIB)</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Durasi</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Jarak</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Kec. Rata-rata</th>
                  <th className="px-4 py-2.5 font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--warna-border)]">
                {routeAnalysis.trafficSegments.map((seg, idx) => (
                  <tr key={seg.id} className="hover:bg-[var(--warna-permukaan-sekunder)]/40">
                    <td className="px-4 py-2.5 font-semibold">{idx + 1}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[var(--warna-teks-sekunder)]">
                      {formatTanggalWaktuWib(seg.startIso)} – {formatTanggalWaktuWib(seg.endIso)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-red-600">
                      {formatDurasiKerja(seg.durasiMenit)}
                    </td>
                    <td className="px-4 py-2.5 text-right">{seg.jarakMeter} m</td>
                    <td className="px-4 py-2.5 text-right">
                      {seg.avgSpeedKmh.toFixed(1).replace('.', ',')} km/jam
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setFocusedLocation({
                            lat: (seg.startLat + seg.endLat) / 2,
                            lon: (seg.startLon + seg.endLon) / 2,
                            label: 'Segmen Macet',
                            token: Date.now(),
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--warna-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--warna-teks-utama)] hover:border-red-600 hover:text-red-600"
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        <span>Lihat di Peta</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Perbandingan Estimasi vs Real */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--warna-border)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
              Perbandingan Waktu Tempuh & Alasan Keterlambatan
            </h2>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Acuan kecepatan normal {gpsPrefs.normalAvgSpeedKmh} km/jam · toleransi terlambat +{gpsPrefs.delayToleranceMinutes} menit.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const existing = activeExplanationByKey.get('total');
              setDelayModal({
                legKey: 'total',
                legLabel: `Total Rute (${filterTanggal || todayIso})`,
                estimatedMinutes: timeComparison.totalEstimatedMinutes,
                actualMinutes: timeComparison.totalActualMinutes,
                diffMinutes: timeComparison.totalDiffMinutes,
                reasonCategory:
                  existing?.reasonCategory ??
                  (timeComparison.totalAutoIndicator === 'macet' ? 'macet' : 'lainnya'),
                note: existing?.note ?? '',
              });
            }}
          >
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Catat Alasan Rute</span>
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)]">
                <th className="px-4 py-2.5 font-semibold">Segmen / Rute</th>
                <th className="px-4 py-2.5 text-right font-semibold">Estimasi</th>
                <th className="px-4 py-2.5 text-right font-semibold">Real</th>
                <th className="px-4 py-2.5 text-right font-semibold">Selisih</th>
                <th className="px-4 py-2.5 font-semibold">Indikasi Sistem</th>
                <th className="px-4 py-2.5 font-semibold">Alasan Sales / Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--warna-border)]">
              {[
                {
                  legKey: 'total',
                  legLabel: 'Total Perjalanan Harian',
                  estimatedMinutes: timeComparison.totalEstimatedMinutes,
                  actualMinutes: timeComparison.totalActualMinutes,
                  diffMinutes: timeComparison.totalDiffMinutes,
                  isLate: timeComparison.isTotalLate,
                  autoIndicator: timeComparison.totalAutoIndicator,
                },
                ...timeComparison.legs,
              ].map((row) => {
                const explanation = activeExplanationByKey.get(row.legKey);
                return (
                  <tr key={row.legKey} className="hover:bg-[var(--warna-permukaan-sekunder)]/40">
                    <td className="px-4 py-2.5 font-medium text-[var(--warna-teks-utama)]">
                      {row.legLabel}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {formatDurasiKerja(row.estimatedMinutes)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {row.actualMinutes > 0 ? formatDurasiKerja(row.actualMinutes) : '-'}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold ${
                        row.isLate ? 'text-[var(--warna-error)]' : 'text-[var(--warna-sukses)]'
                      }`}
                    >
                      {row.actualMinutes > 0
                        ? `${row.diffMinutes > 0 ? '+' : ''}${row.diffMinutes} mnt`
                        : '-'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          row.autoIndicator === 'mangkir'
                            ? 'danger'
                            : row.autoIndicator === 'macet' ||
                                row.autoIndicator === 'perlu_penjelasan'
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {row.autoIndicator === 'mangkir'
                          ? 'Mangkir / Diam'
                          : row.autoIndicator === 'macet'
                            ? 'Terindikasi Macet'
                            : row.autoIndicator === 'perlu_penjelasan'
                              ? 'Perlu Alasan'
                              : 'Tepat Waktu'}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 text-[11px] text-[var(--warna-teks-sekunder)]">
                          {explanation ? (
                            <>
                              <span className="font-semibold text-[var(--warna-teks-utama)]">
                                {DELAY_REASON_LABELS[explanation.reasonCategory]}
                              </span>
                              {explanation.note ? ` — ${explanation.note}` : ''}
                              <span className="ml-1 text-[var(--warna-teks-muted)]">
                                ({explanation.submittedByRole === 'sales' ? 'Sales' : 'Admin'})
                              </span>
                            </>
                          ) : (
                            <span className="text-[var(--warna-teks-muted)]">
                              Belum ada penjelasan
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDelayModal({
                              legKey: row.legKey,
                              legLabel: row.legLabel,
                              estimatedMinutes: row.estimatedMinutes,
                              actualMinutes: row.actualMinutes,
                              diffMinutes: row.diffMinutes,
                              reasonCategory:
                                explanation?.reasonCategory ??
                                (row.autoIndicator === 'macet' ? 'macet' : 'lainnya'),
                              note: explanation?.note ?? '',
                            })
                          }
                          className="cursor-pointer rounded border border-[var(--warna-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]"
                        >
                          {explanation ? 'Ubah' : 'Catat'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(delayModal)}
        onClose={() => setDelayModal(null)}
        title="Alasan Keterlambatan Rute"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setDelayModal(null)}>
              Batal
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSaveAdminDelayNote}>
              Simpan Catatan
            </Button>
          </div>
        }
      >
        {delayModal && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 p-3 text-xs">
              <p className="font-semibold text-[var(--warna-teks-utama)]">{delayModal.legLabel}</p>
              <p className="mt-0.5 text-[var(--warna-teks-muted)] tabular-nums">
                Estimasi {formatDurasiKerja(delayModal.estimatedMinutes)} · Real{' '}
                {delayModal.actualMinutes > 0 ? formatDurasiKerja(delayModal.actualMinutes) : '-'}
              </p>
            </div>
            <Select
              label="Kategori Alasan"
              value={delayModal.reasonCategory}
              onChange={(e) =>
                setDelayModal((prev) =>
                  prev
                    ? {
                        ...prev,
                        reasonCategory: e.target.value as SalesDelayReasonCategory,
                      }
                    : null,
                )
              }
              options={[
                { value: 'macet', label: DELAY_REASON_LABELS.macet },
                { value: 'cuaca', label: DELAY_REASON_LABELS.cuaca },
                { value: 'menunggu_klien', label: DELAY_REASON_LABELS.menunggu_klien },
                { value: 'kendala_kendaraan', label: DELAY_REASON_LABELS.kendala_kendaraan },
                { value: 'lainnya', label: DELAY_REASON_LABELS.lainnya },
              ]}
            />
            <Textarea
              label="Penjelasan Tambahan"
              rows={3}
              placeholder="Contoh: Macet parah di Tol Cikampek KM 18 akibat kecelakaan truk..."
              value={delayModal.note}
              onChange={(e) =>
                setDelayModal((prev) => (prev ? { ...prev, note: e.target.value } : null))
              }
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

export { ROAD_CLASS_LABELS, ROUTE_SOURCE_LABELS };
