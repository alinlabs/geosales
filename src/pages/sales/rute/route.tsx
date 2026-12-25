import { useEffect, useMemo, useState } from 'react';
import { useRouteLoaderData } from 'react-router';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  LocateFixed,
  MessageSquareText,
  Navigation,
  Play,
  Plus,
  Route as RouteIcon,
  Trash2,
} from 'lucide-react';
import type { Route } from './+types/route';
import {
  AdminLayout,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@/components';
import {
  resolveSalesPortalPath,
  type HostRole,
} from '@/lib/keamanan/admin-host';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  DEFAULT_GPS_ROUTE_PREFS,
  readGpsRoutePrefs,
  subscribeGpsRoutePrefs,
  type GpsRoutePreferences,
} from '@/lib/utilitas/portal-preferences';
import { formatTanggalWaktuWib } from '@/lib/utilitas/tanggal';
import { loadOrSeedGeoMarketingPins } from '@/services/local-portal-db';
import {
  deleteSalesVisitRecord,
  generatePortalEntityId,
  loadSalesDelayExplanations,
  loadSalesGpsPoints,
  loadSalesVisitRecords,
  recordSalesGpsPoint,
  replaceSalesVisitsForDate,
  saveSalesDelayExplanation,
  saveSalesVisitRecord,
  subscribePortalExtensions,
} from '@/services/portal-extensions-db';
import {
  analyzeGpsRoute,
  buildGoogleMapsDirectionsUrl,
  computeRouteTimeComparison,
  computeRouteTotalDistanceKm,
  DELAY_REASON_LABELS,
  formatDistanceId,
  formatDurasiKerja,
  getTodayWibDateIso,
  haversineDistanceKm,
  isValidLatitudeLongitude,
  orderVisitsNearestNeighbor,
  VISIT_STATUS_LABELS,
} from '@/services/sales-logic';
import type {
  GeoMarketingPin,
  SalesDelayExplanationRecord,
  SalesDelayReasonCategory,
  SalesGpsPointRecord,
  SalesVisitRecord,
} from '@/types/blueprint';
import { RouteCorridorPanel } from '@/components/shared/route-corridor-panel';
import {
  formatDurationId,
  type ResolvedSalesRoute,
  type RouteLineMode,
} from '@/lib/peta/road-routing';
import { SalesRouteMap } from './components/sales-route-map';

export function meta() {
  return adminNoIndexMeta('Rute Kunjungan Sales');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'rute:read');
  return { user: session.user };
}

export default function SalesRutePage({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
  const hostRole = useRouteLoaderData<{ hostRole?: HostRole }>('root')?.hostRole;
  const { pushFeedback } = useToast();

  const [selectedDate, setSelectedDate] = useState(() => getTodayWibDateIso());
  const [visits, setVisits] = useState<SalesVisitRecord[]>([]);
  const [pins, setPins] = useState<GeoMarketingPin[]>([]);
  const [currentLocation, setCurrentLocation] = useState<{
    lat: number;
    lon: number;
  } | null>(null);

  const [gpsPrefs, setGpsPrefs] = useState<GpsRoutePreferences>(DEFAULT_GPS_ROUTE_PREFS);
  const [gpsPoints, setGpsPoints] = useState<SalesGpsPointRecord[]>([]);
  const [delayExplanations, setDelayExplanations] = useState<SalesDelayExplanationRecord[]>([]);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState('');
  const [tipeCheckpoint, setTipeCheckpoint] = useState<'existing_client' | 'new_customer'>('existing_client');
  const [klienNama, setKlienNama] = useState('');
  const [alamat, setAlamat] = useState('');
  const [jamRencana, setJamRencana] = useState('09:00');
  const [latInput, setLatInput] = useState('');
  const [lonInput, setLonInput] = useState('');

  const [finishTarget, setFinishTarget] = useState<SalesVisitRecord | null>(null);
  const [hasilKunjungan, setHasilKunjungan] = useState('');
  const [delayModalOpen, setDelayModalOpen] = useState(false);
  const [delayCategory, setDelayCategory] = useState<SalesDelayReasonCategory>('macet');
  const [delayNote, setDelayNote] = useState('');
  const [resolvedRoute, setResolvedRoute] = useState<ResolvedSalesRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [selectedLegIndex, setSelectedLegIndex] = useState<number | null>(null);
  const [routeLineMode, setRouteLineMode] = useState<RouteLineMode>('road');
  const [photoPreview, setPhotoPreview] = useState<SalesVisitRecord | null>(null);

  useEffect(() => {
    setGpsPrefs(readGpsRoutePrefs());
    const unsubPrefs = subscribeGpsRoutePrefs(setGpsPrefs);
    const sync = () => {
      setVisits(loadSalesVisitRecords());
      setGpsPoints(loadSalesGpsPoints());
      setDelayExplanations(loadSalesDelayExplanations());
    };
    sync();
    void loadOrSeedGeoMarketingPins().then((loaded) => setPins(loaded));
    const unsubData = subscribePortalExtensions(['visits', 'gpsTrail', 'delayExplanations'], sync);
    return () => {
      unsubPrefs();
      unsubData();
    };
  }, []);

  const dayVisits = useMemo(
    () =>
      visits
        .filter((v) => v.userId === user.id && v.jadwalTanggal === selectedDate)
        .sort((a, b) => a.urutan - b.urutan),
    [visits, user.id, selectedDate],
  );

  const totalDistanceKm = useMemo(
    () =>
      resolvedRoute && resolvedRoute.coordinates.length >= 2
        ? resolvedRoute.distanceKm
        : computeRouteTotalDistanceKm(dayVisits),
    [resolvedRoute, dayVisits],
  );
  const myDayGpsPoints = useMemo(
    () => gpsPoints.filter((g) => g.userId === user.id && g.tanggal === selectedDate),
    [gpsPoints, user.id, selectedDate],
  );
  const dayTimeComparison = useMemo(() => {
    const analysis = analyzeGpsRoute(myDayGpsPoints, dayVisits, pins, [], {
      mangkirRadiusMeters: gpsPrefs.mangkirRadiusMeters,
      mangkirMinutes: gpsPrefs.mangkirMinutes,
      existingClientRadiusMeters: gpsPrefs.existingClientRadiusMeters,
      newCustomerRadiusMeters: gpsPrefs.newCustomerRadiusMeters,
      minDwellMinutes: gpsPrefs.minDwellMinutes,
      trafficMaxSpeedKmh: gpsPrefs.trafficMaxSpeedKmh,
    });
    return computeRouteTimeComparison({
      orderedVisits: dayVisits,
      gpsPoints: myDayGpsPoints,
      trafficSegments: analysis.trafficSegments,
      stops: analysis.stops,
      resolvedLegs: resolvedRoute?.legs,
      resolvedTotalDurationMinutes: resolvedRoute?.durationMinutes ?? null,
      totalDistanceKm,
      normalAvgSpeedKmh: gpsPrefs.normalAvgSpeedKmh,
      delayToleranceMinutes: gpsPrefs.delayToleranceMinutes,
    });
  }, [myDayGpsPoints, dayVisits, pins, gpsPrefs, resolvedRoute, totalDistanceKm]);
  const myDelayExplanation = useMemo(
    () =>
      delayExplanations.find(
        (ex) => ex.userId === user.id && ex.tanggal === selectedDate && ex.legKey === 'total',
      ) ?? null,
    [delayExplanations, user.id, selectedDate],
  );
  useEffect(() => {
    setSelectedLegIndex(null);
  }, [selectedDate]);

  const hasCurrentLocationAnchor = Boolean(
    currentLocation && isValidLatitudeLongitude(currentLocation.lat, currentLocation.lon),
  );
  const visitLegMap = useMemo(() => {
    const map = new Map<string, NonNullable<ResolvedSalesRoute['legs']>[number]>();
    if (!resolvedRoute) return map;
    const validOrdered = dayVisits.filter((v) =>
      isValidLatitudeLongitude(v.latitude, v.longitude),
    );
    for (let i = 0; i < validOrdered.length; i += 1) {
      const visit = validOrdered[i]!;
      const legIdx = hasCurrentLocationAnchor ? i : i - 1;
      if (legIdx >= 0 && resolvedRoute.legs[legIdx]) {
        map.set(visit.id, resolvedRoute.legs[legIdx]!);
      }
    }
    return map;
  }, [resolvedRoute, dayVisits, hasCurrentLocationAnchor]);

  function handleSelectPin(pinId: string) {
    setSelectedPinId(pinId);
    if (pinId) {
      setTipeCheckpoint('existing_client');
    } else {
      setTipeCheckpoint('new_customer');
    }
    const pin = pins.find((p) => p.id === pinId);
    if (!pin) return;
    setKlienNama(pin.namaLokasi);
    setAlamat(pin.alamatSingkat || pin.kotaProvinsi);
    if (isValidLatitudeLongitude(pin.latitude, pin.longitude)) {
      setLatInput(pin.latitude.toFixed(6));
      setLonInput(pin.longitude.toFixed(6));
    }
  }

  function handleLocateMe() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      pushFeedback({ ok: false, message: 'Geolocation tidak didukung di browser ini.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCurrentLocation({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
        window.dispatchEvent(new CustomEvent('gmg:gps-tracking-activate'));
        pushFeedback({ ok: true, message: 'Posisi Anda diperbarui pada peta rute.' });
      },
      () => {
        pushFeedback({ ok: false, message: 'Izin lokasi ditolak atau GPS tidak tersedia.' });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function handleOptimizeRoute() {
    if (dayVisits.length < 2) {
      pushFeedback({ ok: false, message: 'Minimal perlu 2 titik kunjungan untuk mengurutkan rute.' });
      return;
    }
    const anchor =
      currentLocation ??
      (() => {
        const first = dayVisits.find((v) =>
          isValidLatitudeLongitude(v.latitude, v.longitude),
        );
        return first ? { lat: first.latitude!, lon: first.longitude! } : null;
      })();

    if (!anchor) {
      pushFeedback({ ok: false, message: 'Belum ada titik kunjungan dengan koordinat GPS.' });
      return;
    }

    const ordered = orderVisitsNearestNeighbor(dayVisits, anchor.lat, anchor.lon);
    const next = replaceSalesVisitsForDate(user.id, selectedDate, ordered);
    setVisits(next);
    pushFeedback({
      ok: true,
      message: `Urutan rute dioptimalkan berdasarkan jarak terdekat (${formatDistanceId(computeRouteTotalDistanceKm(ordered))}).`,
    });
  }

  function handleAddVisit() {
    const nama = klienNama.trim();
    if (!nama) {
      pushFeedback({ ok: false, message: 'Nama klien / lokasi wajib diisi.' });
      return;
    }
    const lat = latInput.trim() === '' ? undefined : Number(latInput);
    const lon = lonInput.trim() === '' ? undefined : Number(lonInput);
    if ((lat !== undefined || lon !== undefined) && !isValidLatitudeLongitude(lat, lon)) {
      pushFeedback({ ok: false, message: 'Koordinat latitude/longitude tidak valid.' });
      return;
    }

    const ts = new Date().toISOString();
    const record: SalesVisitRecord = {
      id: generatePortalEntityId('vst'),
      userId: user.id,
      userNama: user.nama,
      klienId: selectedPinId || undefined,
      klienNama: nama,
      alamat: alamat.trim(),
      latitude: lat,
      longitude: lon,
      urutan: dayVisits.length + 1,
      status: 'direncanakan',
      jadwalTanggal: selectedDate,
      jamRencana: jamRencana || '09:00',
      hasilKunjungan: '',
      tipeCheckpoint,
      createdAtIso: ts,
      updatedAtIso: ts,
    };

    const next = saveSalesVisitRecord(record);
    setVisits(next);
    setAddModalOpen(false);
    setSelectedPinId('');
    setTipeCheckpoint('existing_client');
    setKlienNama('');
    setAlamat('');
    setLatInput('');
    setLonInput('');
    pushFeedback({ ok: true, message: `"${nama}" ditambahkan ke rute kunjungan.` });
  }

  function handleSaveDelayExplanation() {
    const note = delayNote.trim();
    if (!note) {
      pushFeedback({ ok: false, message: 'Mohon isi keterangan alasan keterlambatan.' });
      return;
    }
    const record: SalesDelayExplanationRecord = {
      id: `${user.id}::${selectedDate}::total`,
      userId: user.id,
      userNama: user.nama,
      tanggal: selectedDate,
      legKey: 'total',
      legLabel: `Total Rute (${selectedDate})`,
      estimatedMinutes: dayTimeComparison.totalEstimatedMinutes,
      actualMinutes: dayTimeComparison.totalActualMinutes,
      diffMinutes: dayTimeComparison.totalDiffMinutes,
      reasonCategory: delayCategory,
      note,
      submittedByRole: 'sales',
      updatedAtIso: new Date().toISOString(),
    };
    setDelayExplanations(saveSalesDelayExplanation(record));
    setDelayModalOpen(false);
    pushFeedback({
      ok: true,
      message: 'Alasan keterlambatan terkirim dan tampil di pantauan manajemen.',
    });
  }

  function handleCheckIn(visit: SalesVisitRecord) {
    const ts = new Date().toISOString();
    const updated: SalesVisitRecord = {
      ...visit,
      status: 'check_in',
      checkInAtIso: ts,
      checkInLatitude: currentLocation?.lat,
      checkInLongitude: currentLocation?.lon,
      updatedAtIso: ts,
    };
    const next = saveSalesVisitRecord(updated);
    setVisits(next);
    const pointLat = currentLocation?.lat ?? visit.latitude;
    const pointLon = currentLocation?.lon ?? visit.longitude;
    if (isValidLatitudeLongitude(pointLat, pointLon)) {
      try {
        recordSalesGpsPoint({
          id: generatePortalEntityId('gps'),
          userId: user.id,
          userNama: user.nama,
          tanggal: getTodayWibDateIso(new Date(ts)),
          timestampIso: ts,
          latitude: Number(pointLat!.toFixed(6)),
          longitude: Number(pointLon!.toFixed(6)),
          source: 'kunjungan',
        });
      } catch {
        // Abaikan jika penyimpanan lokal penuh
      }
    }
    pushFeedback({ ok: true, message: `Check-in kunjungan di "${visit.klienNama}" tercatat.` });
  }

  function handleConfirmFinish() {
    if (!finishTarget) return;
    const ts = new Date().toISOString();
    const updated: SalesVisitRecord = {
      ...finishTarget,
      status: 'selesai',
      checkOutAtIso: ts,
      hasilKunjungan: hasilKunjungan.trim(),
      updatedAtIso: ts,
    };
    const next = saveSalesVisitRecord(updated);
    setVisits(next);
    setFinishTarget(null);
    setHasilKunjungan('');
    pushFeedback({ ok: true, message: `Kunjungan "${updated.klienNama}" selesai dicatat.` });
  }

  function handleDeleteVisit(id: string) {
    const next = deleteSalesVisitRecord(id);
    setVisits(next);
    pushFeedback({ ok: true, message: 'Titik kunjungan dihapus dari rute.' });
  }

  return (
    <AdminLayout
      user={user}
      breadcrumbs={[
        { label: 'Portal Sales', href: resolveSalesPortalPath('/sales', hostRole) },
        { label: 'Rute Kunjungan' },
      ]}
      title="Rute Kunjungan"
      subtitle="Jadwal & navigasi"
      actions={
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label="Posisi Saya"
            title="Posisi Saya"
            onClick={handleLocateMe}
            className="h-9 w-9 p-0 sm:w-auto sm:px-3"
          >
            <LocateFixed className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Posisi Saya</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            aria-label="Tambah Titik"
            title="Tambah Titik"
            onClick={() => setAddModalOpen(true)}
            className="h-9 w-9 p-0 sm:w-auto sm:px-3"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Tambah Titik</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-full sm:w-56">
            <Input
              label="Tanggal Rute"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">
              {dayVisits.length} titik ·{' '}
              {routeLineMode === 'straight'
                ? `Garis lurus ${formatDistanceId(totalDistanceKm)}`
                : resolvedRoute && resolvedRoute.source !== 'straight'
                  ? `Rute jalan ${formatDistanceId(totalDistanceKm)}${
                      resolvedRoute.durationMinutes !== null
                        ? ` · ~${formatDurationId(resolvedRoute.durationMinutes)}`
                        : ''
                    }`
                  : `Estimasi ${formatDistanceId(totalDistanceKm)}`}
              {(resolvedRoute?.crossIslandJumpCount ?? 0) > 0 ? ' · Lintas pulau terpisah' : ''}
            </Badge>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleOptimizeRoute}
              disabled={dayVisits.length < 2}
            >
              <RouteIcon className="h-4 w-4" aria-hidden="true" />
              <span>Urutkan Terdekat</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <SalesRouteMap
              visits={dayVisits}
              currentLocation={currentLocation}
              highlightedLegIndex={selectedLegIndex}
              routeLineMode={routeLineMode}
              onChangeRouteLineMode={setRouteLineMode}
              onRouteResolved={(route, loading) => {
                setResolvedRoute(route);
                setRouteLoading(loading);
              }}
            />
            <RouteCorridorPanel
              route={resolvedRoute}
              loading={routeLoading}
              compact
              selectedLegIndex={selectedLegIndex}
              onSelectLeg={setSelectedLegIndex}
              title="Rute Perjalanan & Ruas Jalan"
              emptyText="Tambahkan minimal 2 titik kunjungan (atau aktifkan Posisi Saya dengan 1 tujuan) untuk melihat jalur jalan sebenarnya."
            />
          </div>

          <div className="space-y-3 lg:col-span-5">
            {dayVisits.length === 0 ? (
              <Card className="p-6 text-center text-xs text-[var(--warna-teks-muted)]">
                Belum ada titik kunjungan pada tanggal ini. Klik <strong>Tambah Titik</strong> untuk memilih klien dari Database Admin atau mengisi lokasi baru.
              </Card>
            ) : (
              dayVisits.map((visit) => {
                const distanceFromMe =
                  currentLocation && isValidLatitudeLongitude(visit.latitude, visit.longitude)
                    ? haversineDistanceKm(
                        currentLocation.lat,
                        currentLocation.lon,
                        visit.latitude!,
                        visit.longitude!,
                      )
                    : null;
                const incomingLeg = visitLegMap.get(visit.id);
                return (
                  <Card key={visit.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                          #{visit.urutan} · {visit.klienNama}
                        </p>
                        <p className="text-xs text-[var(--warna-teks-muted)]">
                          {visit.jamRencana} WIB
                          {incomingLeg
                            ? ` · ${formatDistanceId(incomingLeg.distanceKm)}${
                                incomingLeg.durationMinutes !== null
                                  ? ` (~${formatDurationId(incomingLeg.durationMinutes)})`
                                  : ''
                              } via ${incomingLeg.primaryRouteLabel}`
                            : distanceFromMe !== null
                              ? ` · ${formatDistanceId(distanceFromMe)} dari Anda`
                              : ''}
                        </p>
                      </div>
                      <Badge
                        variant={
                          visit.status === 'selesai'
                            ? 'success'
                            : visit.status === 'check_in'
                              ? 'warning'
                              : visit.status === 'batal'
                                ? 'danger'
                                : 'default'
                        }
                      >
                        {VISIT_STATUS_LABELS[visit.status]}
                      </Badge>
                    </div>
                    {visit.alamat && (
                      <p className="text-xs text-[var(--warna-teks-sekunder)]">
                        {visit.alamat}
                      </p>
                    )}
                    {visit.checkInAtIso && (
                      <p className="text-[11px] text-[var(--warna-teks-muted)]">
                        Check-in: {formatTanggalWaktuWib(visit.checkInAtIso)}
                      </p>
                    )}
                    {visit.hasilKunjungan && (
                      <p className="rounded-md bg-[var(--warna-latar)] p-2 text-xs text-[var(--warna-teks-sekunder)]">
                        {visit.hasilKunjungan}
                      </p>
                    )}
                    {visit.fotoUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoPreview(visit)}
                        className="group flex w-full items-center gap-2.5 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/40 p-2 text-left transition hover:border-[var(--warna-aksen-emas)]"
                      >
                        <img
                          src={visit.fotoUrl}
                          alt={`Foto kunjungan ${visit.klienNama}`}
                          className="h-12 w-16 shrink-0 rounded object-cover"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[var(--warna-teks-utama)] group-hover:text-[var(--warna-aksen-emas)]">
                            Dokumentasi Lapangan
                          </p>
                          <p className="text-[11px] text-[var(--warna-teks-muted)]">
                            Klik untuk memperbesar foto kunjungan
                          </p>
                        </div>
                      </button>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {visit.status === 'direncanakan' && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => handleCheckIn(visit)}
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Check-in</span>
                        </Button>
                      )}
                      {visit.status === 'check_in' && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setFinishTarget(visit);
                            setHasilKunjungan(visit.hasilKunjungan);
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Selesaikan</span>
                        </Button>
                      )}
                      {isValidLatitudeLongitude(visit.latitude, visit.longitude) && (
                        <a
                          href={buildGoogleMapsDirectionsUrl(
                            visit.latitude!,
                            visit.longitude!,
                            currentLocation?.lat,
                            currentLocation?.lon,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--warna-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)]"
                        >
                          <Navigation className="h-3.5 w-3.5 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
                          <span>Arah</span>
                          <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </a>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteVisit(visit.id)}
                        aria-label="Hapus titik"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--warna-error)]" aria-hidden="true" />
                      </Button>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </div>

        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--warna-aksen-emas)]" aria-hidden="true" />
              <span className="font-semibold text-[var(--warna-teks-utama)]">
                Perbandingan Waktu Tempuh
              </span>
              <Badge variant={dayTimeComparison.isTotalLate ? 'danger' : 'success'}>
                {dayTimeComparison.totalActualMinutes === 0
                  ? 'Menunggu GPS'
                  : dayTimeComparison.isTotalLate
                    ? `Terlambat +${dayTimeComparison.totalDiffMinutes} mnt`
                    : 'Sesuai Estimasi'}
              </Badge>
            </div>
            <p className="text-[11px] text-[var(--warna-teks-muted)]">
              Estimasi seharusnya: <strong>{formatDurasiKerja(dayTimeComparison.totalEstimatedMinutes)}</strong> · Real GPS: <strong>{dayTimeComparison.totalActualMinutes > 0 ? formatDurasiKerja(dayTimeComparison.totalActualMinutes) : '-'}</strong>
            </p>
            {myDelayExplanation && (
              <p className="text-[11px] text-[var(--warna-teks-sekunder)]">
                Alasan tercatat: <strong>{DELAY_REASON_LABELS[myDelayExplanation.reasonCategory]}</strong> — {myDelayExplanation.note}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant={dayTimeComparison.isTotalLate && !myDelayExplanation ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              setDelayCategory(
                myDelayExplanation?.reasonCategory ??
                  (dayTimeComparison.totalAutoIndicator === 'macet' ? 'macet' : 'lainnya'),
              );
              setDelayNote(myDelayExplanation?.note ?? '');
              setDelayModalOpen(true);
            }}
          >
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{myDelayExplanation ? 'Ubah Alasan' : 'Jelaskan Jika Lambat'}</span>
          </Button>
        </Card>
      </div>

      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Tambah Titik Kunjungan"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setAddModalOpen(false)}>
              Tutup
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleAddVisit}>
              Simpan ke Rute
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Select
            label="Pilih dari Database Klien (Opsional)"
            value={selectedPinId}
            onChange={(e) => handleSelectPin(e.target.value)}
            options={[
              { value: '', label: '— Isi manual atau pilih klien —' },
              ...pins.map((p) => ({
                value: p.id,
                label: `${p.namaLokasi} (${p.kotaProvinsi})`,
              })),
            ]}
          />
          <Select
            label="Jenis Checkpoint"
            value={tipeCheckpoint}
            onChange={(e) =>
              setTipeCheckpoint(
                e.target.value === 'new_customer' ? 'new_customer' : 'existing_client',
              )
            }
            options={[
              {
                value: 'existing_client',
                label: `Customer Sudah Ada (radius ${gpsPrefs.existingClientRadiusMeters} m)`,
              },
              {
                value: 'new_customer',
                label: `Customer Baru / Prospek (radius ${gpsPrefs.newCustomerRadiusMeters} m)`,
              },
            ]}
          />
          <Input
            label="Nama Klien / Lokasi"
            required
            placeholder="Contoh: PT Nusantara Digital"
            value={klienNama}
            onChange={(e) => setKlienNama(e.target.value)}
          />
          <Input
            label="Jam Rencana (WIB)"
            type="time"
            value={jamRencana}
            onChange={(e) => setJamRencana(e.target.value)}
          />
          <Textarea
            label="Alamat Singkat"
            rows={2}
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Latitude"
              placeholder="-6.200000"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
            />
            <Input
              label="Longitude"
              placeholder="106.816666"
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(finishTarget)}
        onClose={() => setFinishTarget(null)}
        title="Selesaikan Kunjungan"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setFinishTarget(null)}>
              Tutup
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleConfirmFinish}>
              Simpan Hasil
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--warna-teks-sekunder)]">
            Catat ringkasan hasil meeting / tindak lanjut untuk{' '}
            <strong>{finishTarget?.klienNama}</strong>.
          </p>
          <Textarea
            label="Hasil Kunjungan"
            rows={4}
            placeholder="Contoh: Bertemu manajer IT, butuh penawaran 15 unit PC AIO minggu depan..."
            value={hasilKunjungan}
            onChange={(e) => setHasilKunjungan(e.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={delayModalOpen}
        onClose={() => setDelayModalOpen(false)}
        title="Jelaskan Alasan Keterlambatan"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setDelayModalOpen(false)}>
              Batal
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSaveDelayExplanation}>
              Kirim Alasan
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/50 p-3 text-xs">
            Estimasi: <strong>{formatDurasiKerja(dayTimeComparison.totalEstimatedMinutes)}</strong> · Real:{' '}
            <strong>
              {dayTimeComparison.totalActualMinutes > 0
                ? formatDurasiKerja(dayTimeComparison.totalActualMinutes)
                : '-'}
            </strong>
          </div>
          <Select
            label="Kategori Kendala"
            value={delayCategory}
            onChange={(e) => setDelayCategory(e.target.value as SalesDelayReasonCategory)}
            options={[
              { value: 'macet', label: DELAY_REASON_LABELS.macet },
              { value: 'cuaca', label: DELAY_REASON_LABELS.cuaca },
              { value: 'menunggu_klien', label: DELAY_REASON_LABELS.menunggu_klien },
              { value: 'kendala_kendaraan', label: DELAY_REASON_LABELS.kendala_kendaraan },
              { value: 'lainnya', label: DELAY_REASON_LABELS.lainnya },
            ]}
          />
          <Textarea
            label="Alasan / Keterangan"
            rows={3}
            placeholder="Contoh: Macet akibat perbaikan jalan di Bekasi Barat selama 25 menit..."
            value={delayNote}
            onChange={(e) => setDelayNote(e.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(photoPreview)}
        onClose={() => setPhotoPreview(null)}
        title={`Foto Kunjungan · ${photoPreview?.klienNama ?? ''}`}
        size="md"
      >
        {photoPreview?.fotoUrl && (
          <div className="space-y-3">
            <img
              src={photoPreview.fotoUrl}
              alt={`Foto kunjungan ${photoPreview.klienNama}`}
              className="max-h-[420px] w-full rounded-lg border border-[var(--warna-border)] object-cover"
            />
            {photoPreview.hasilKunjungan && (
              <p className="text-xs text-[var(--warna-teks-sekunder)]">
                {photoPreview.hasilKunjungan}
              </p>
            )}
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
