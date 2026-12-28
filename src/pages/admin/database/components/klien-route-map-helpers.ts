import type LType from 'leaflet';
import type { GeographicBounds } from '@/lib/peta/map-bounds';

export interface UserCoords {
  latitude: number;
  longitude: number;
}

export interface RouteSummary {
  distanceKm: number;
  durationMinutes: number | null;
  source: 'osrm' | 'straight';
  coordinates: Array<[number, number]>;
}

// Tile presets sourced from @/lib/peta/road-routing (MAP_TILE_URLS)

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

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceLabel(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.max(10, Math.round(distanceKm * 1000))} m`;
  }
  return `${distanceKm.toFixed(distanceKm < 10 ? 1 : 0).replace('.', ',')} km`;
}

export function formatDurationLabel(minutes: number): string {
  if (minutes < 60) {
    return `${Math.max(1, Math.round(minutes))} Menit`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem > 0 ? `${hours} Jam ${rem} Menit` : `${hours} Jam`;
}

export function buildDestinationMarkerSvg(): string {
  return `<div class="gmg-rot-counter" style="transform-origin:center bottom;">
    <svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2C7.86 2 4.5 5.36 4.5 9.5c0 5.33 6.32 11.42 7.05 12.1a.66.66 0 0 0 .9 0C13.18 20.92 19.5 14.83 19.5 9.5 19.5 5.36 16.14 2 12 2Z" fill="#D4A843" stroke="#FFFFFF" stroke-width="2" />
      <circle cx="12" cy="9.5" r="3" fill="#0F172A" />
    </svg>
  </div>`;
}

export function buildUserMarkerSvg(): string {
  return `<div class="gmg-rot-counter" style="transform-origin:center center;">
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="11" fill="#38BDF8" fill-opacity="0.22" stroke="#38BDF8" stroke-width="1.5" />
      <circle cx="14" cy="14" r="6" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="2" />
    </svg>
  </div>`;
}

export async function fetchDrivingRoute(
  origin: UserCoords,
  destination: UserCoords,
  signal: AbortSignal,
): Promise<RouteSummary> {
  const straightKm = haversineDistanceKm(
    origin.latitude,
    origin.longitude,
    destination.latitude,
    destination.longitude,
  );
  const fallback: RouteSummary = {
    distanceKm: straightKm,
    durationMinutes: null,
    source: 'straight',
    coordinates: [
      [origin.latitude, origin.longitude],
      [destination.latitude, destination.longitude],
    ],
  };

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=full&geometries=geojson`;
    const response = await fetch(url, { signal });
    if (!response.ok) return fallback;
    const data = (await response.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };
    const firstRoute = data.routes?.[0];
    const coords = firstRoute?.geometry?.coordinates;
    if (!firstRoute || !Array.isArray(coords) || coords.length < 2) {
      return fallback;
    }
    return {
      distanceKm:
        typeof firstRoute.distance === 'number'
          ? firstRoute.distance / 1000
          : straightKm,
      durationMinutes:
        typeof firstRoute.duration === 'number'
          ? firstRoute.duration / 60
          : null,
      source: 'osrm',
      coordinates: coords.map(([lng, lat]) => [lat, lng]),
    };
  } catch {
    return fallback;
  }
}
