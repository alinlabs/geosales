import { haversineDistanceKm } from '@/services/sales-logic';

export interface DirectionArrowPoint {
  latitude: number;
  longitude: number;
  bearingDeg: number;
}

/**
 * Mengambil beberapa titik panah arah perjalanan yang merata di sepanjang polyline rute
 * sehingga arah gerak sales (Mulai -> Akhir) terbaca jelas pada peta.
 */
export function sampleDirectionArrows(
  coords: ReadonlyArray<[number, number]>,
  maxArrows = 6,
): DirectionArrowPoint[] {
  if (coords.length < 3 || maxArrows <= 0) return [];
  const cumulative: number[] = [0];
  let totalKm = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    totalKm += haversineDistanceKm(prev[0], prev[1], curr[0], curr[1]);
    cumulative.push(totalKm);
  }
  if (totalKm < 0.25) return [];

  const desiredCount = Math.min(maxArrows, Math.max(1, Math.floor(totalKm / 0.8)));
  const results: DirectionArrowPoint[] = [];

  for (let k = 1; k <= desiredCount; k += 1) {
    const targetDist = (totalKm * k) / (desiredCount + 1);
    let segIdx = 1;
    while (segIdx < cumulative.length - 1 && cumulative[segIdx]! < targetDist) {
      segIdx += 1;
    }
    const p1 = coords[Math.max(0, segIdx - 1)]!;
    const p2 = coords[segIdx]!;
    const dPrev = cumulative[Math.max(0, segIdx - 1)]!;
    const dCurr = cumulative[segIdx]!;
    const t = dCurr > dPrev ? (targetDist - dPrev) / (dCurr - dPrev) : 0.5;
    const lat = p1[0] + (p2[0] - p1[0]) * t;
    const lng = p1[1] + (p2[1] - p1[1]) * t;

    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const toDeg = (rad: number) => (rad * 180) / Math.PI;
    const dLng = toRad(p2[1] - p1[1]);
    const y = Math.sin(dLng) * Math.cos(toRad(p2[0]));
    const x =
      Math.cos(toRad(p1[0])) * Math.sin(toRad(p2[0])) -
      Math.sin(toRad(p1[0])) * Math.cos(toRad(p2[0])) * Math.cos(dLng);
    const bearingDeg = (toDeg(Math.atan2(y, x)) + 360) % 360;

    results.push({ latitude: lat, longitude: lng, bearingDeg });
  }
  return results;
}

export interface SliceRouteSegmentOptions {
  /** Jarak maksimum snap dari titik GPS ke polyline rute agar dianggap cocok (default: 0.5 km). */
  maxSnapDistanceKm?: number;
  /** Perkiraan posisi relatif titik awal (0..1) sepanjang rute untuk disambiguasi jalan pulang-pergi. */
  startProgressHint?: number;
  /** Perkiraan posisi relatif titik akhir (0..1) sepanjang rute. */
  endProgressHint?: number;
  /** Koordinat cadangan bila polyline rute belum tersedia atau terlalu jauh. */
  fallbackCoords?: ReadonlyArray<[number, number]>;
}

interface PolylineProjection {
  segIndex: number;
  t: number;
  progressKm: number;
  point: [number, number];
  distKm: number;
}

function projectPointToPolyline(
  routeCoords: ReadonlyArray<[number, number]>,
  cumulativeKm: readonly number[],
  totalKm: number,
  target: [number, number],
  options: {
    minProgressKm?: number;
    progressHint?: number;
    maxSnapDistanceKm: number;
  },
): PolylineProjection | null {
  const minProgressKm = options.minProgressKm ?? 0;
  const hintKm =
    options.progressHint !== undefined && Number.isFinite(options.progressHint) && totalKm > 0
      ? Math.max(0, Math.min(1, options.progressHint)) * totalKm
      : null;

  let best: PolylineProjection | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < routeCoords.length - 1; i += 1) {
    const a = routeCoords[i]!;
    const b = routeCoords[i + 1]!;
    const segStartKm = cumulativeKm[i]!;
    const segLenKm = cumulativeKm[i + 1]! - segStartKm;
    if (segStartKm + segLenKm < minProgressKm) continue;

    // Proyeksi lokal dengan koreksi cos(latitude) agar akurat pada lintang Indonesia
    const midLatRad = (((a[0] + b[0]) * 0.5) * Math.PI) / 180;
    const cosLat = Math.max(0.2, Math.cos(midLatRad));
    const abX = (b[1] - a[1]) * cosLat;
    const abY = b[0] - a[0];
    const abLenSq = abX * abX + abY * abY;
    let t =
      abLenSq > 0
        ? ((target[1] - a[1]) * cosLat * abX + (target[0] - a[0]) * abY) / abLenSq
        : 0;
    t = Math.max(0, Math.min(1, t));

    // Jika segmen melewati minProgressKm, jepit t agar hasil >= minProgressKm
    if (segLenKm > 0 && segStartKm + t * segLenKm < minProgressKm) {
      t = Math.max(0, Math.min(1, (minProgressKm - segStartKm) / segLenKm));
    }

    const projLat = a[0] + (b[0] - a[0]) * t;
    const projLon = a[1] + (b[1] - a[1]) * t;
    const distKm = haversineDistanceKm(target[0], target[1], projLat, projLon);
    if (distKm > options.maxSnapDistanceKm) continue;

    const progressKm = segStartKm + t * segLenKm;
    const hintPenalty =
      hintKm !== null && totalKm > 0 ? (Math.abs(progressKm - hintKm) / totalKm) * 0.25 : 0;
    const score = distKm + hintPenalty;

    if (score < bestScore) {
      bestScore = score;
      best = {
        segIndex: i,
        t,
        progressKm,
        point: [projLat, projLon],
        distKm,
      };
    }
  }

  return best;
}

/**
 * Memotong bagian polyline rute jalan (hasil OSRM Match / Route) antara titik awal dan akhir
 * segmen bergerak lambat / macet sehingga garis merah mengikuti lekuk jalan sebenarnya,
 * bukan garis lurus antar breadcrumb GPS.
 */
export function sliceRouteSegmentOnPolyline(
  routeCoords: ReadonlyArray<[number, number]>,
  start: [number, number],
  end: [number, number],
  options?: SliceRouteSegmentOptions,
): Array<[number, number]> {
  const fallback: Array<[number, number]> =
    options?.fallbackCoords && options.fallbackCoords.length >= 2
      ? options.fallbackCoords.map((p): [number, number] => [p[0], p[1]])
      : [
          [start[0], start[1]],
          [end[0], end[1]],
        ];

  if (routeCoords.length < 2) return fallback;

  const cumulativeKm: number[] = [0];
  let totalKm = 0;
  for (let i = 1; i < routeCoords.length; i += 1) {
    const prev = routeCoords[i - 1]!;
    const curr = routeCoords[i]!;
    totalKm += haversineDistanceKm(prev[0], prev[1], curr[0], curr[1]);
    cumulativeKm.push(totalKm);
  }
  if (totalKm <= 0) return fallback;

  const maxSnapDistanceKm = Math.max(0.05, options?.maxSnapDistanceKm ?? 0.5);

  const startProj = projectPointToPolyline(routeCoords, cumulativeKm, totalKm, start, {
    progressHint: options?.startProgressHint,
    maxSnapDistanceKm,
  });
  if (!startProj) return fallback;

  const endProj = projectPointToPolyline(routeCoords, cumulativeKm, totalKm, end, {
    minProgressKm: startProj.progressKm,
    progressHint: options?.endProgressHint,
    maxSnapDistanceKm,
  });
  if (!endProj || endProj.progressKm <= startProj.progressKm + 0.001) {
    return fallback;
  }

  const sliced: Array<[number, number]> = [startProj.point];
  for (let i = startProj.segIndex + 1; i <= endProj.segIndex; i += 1) {
    const vertex = routeCoords[i]!;
    const prev = sliced[sliced.length - 1]!;
    if (haversineDistanceKm(prev[0], prev[1], vertex[0], vertex[1]) >= 0.001) {
      sliced.push([vertex[0], vertex[1]]);
    }
  }
  const last = sliced[sliced.length - 1]!;
  if (haversineDistanceKm(last[0], last[1], endProj.point[0], endProj.point[1]) >= 0.001) {
    sliced.push(endProj.point);
  }

  return sliced.length >= 2 ? sliced : fallback;
}
