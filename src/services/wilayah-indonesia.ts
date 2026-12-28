import { fetchWithTimeout } from '@/lib/utilitas/fetch-timeout';

export interface WilayahItem {
  id: string;
  name: string;
}

const EMSIFA_BASE_URL = 'https://www.emsifa.com/api-wilayah-indonesia/api';

const cache = new Map<string, WilayahItem[]>();
const pending = new Map<string, Promise<WilayahItem[]>>();

const UPPERCASE_ABBREVIATIONS = new Set(['DKI', 'DI', 'DIY', 'NAD', 'NTB', 'NTT', 'RI']);

export function formatWilayahName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  const formatted = cleaned
    .split(' ')
    .map((word) => {
      const upper = word.toUpperCase();
      if (UPPERCASE_ABBREVIATIONS.has(upper)) {
        return upper;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');

  return formatted.replace(/\bKabupaten\s+/gi, 'Kab. ');
}

async function fetchWilayahList(path: string): Promise<WilayahItem[]> {
  const cached = cache.get(path);
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.reject(
      new Error('Perangkat sedang offline. Data wilayah tidak tersedia.'),
    );
  }

  const existingPromise = pending.get(path);
  if (existingPromise) return existingPromise;

  const req = fetchWithTimeout(
    `${EMSIFA_BASE_URL}${path}`,
    {
      headers: { Accept: 'application/json' },
    },
    10_000,
  )
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Gagal memuat data wilayah (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as unknown;
      if (!Array.isArray(data)) {
        throw new Error('Format data wilayah tidak valid.');
      }
      const items: WilayahItem[] = data
        .filter(
          (item): item is { id: string | number; name: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            'id' in item &&
            'name' in item,
        )
        .map((item) => ({
          id: String(item.id),
          name: formatWilayahName(String(item.name)),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));

      cache.set(path, items);
      return items;
    })
    .finally(() => {
      pending.delete(path);
    });

  pending.set(path, req);
  return req;
}

export function fetchProvinces(): Promise<WilayahItem[]> {
  return fetchWilayahList('/provinces.json');
}

export function fetchRegencies(provinceId: string): Promise<WilayahItem[]> {
  const cleanId = encodeURIComponent(provinceId.trim());
  if (!cleanId) return Promise.resolve([]);
  return fetchWilayahList(`/regencies/${cleanId}.json`);
}

export function fetchDistricts(regencyId: string): Promise<WilayahItem[]> {
  const cleanId = encodeURIComponent(regencyId.trim());
  if (!cleanId) return Promise.resolve([]);
  return fetchWilayahList(`/districts/${cleanId}.json`);
}

export function fetchVillages(districtId: string): Promise<WilayahItem[]> {
  const cleanId = encodeURIComponent(districtId.trim());
  if (!cleanId) return Promise.resolve([]);
  return fetchWilayahList(`/villages/${cleanId}.json`);
}

function normalizeCompareName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\bkab\.\s*/g, 'kabupaten ');
}

export function findWilayahByIdOrName(
  list: readonly WilayahItem[],
  id?: string,
  name?: string,
): WilayahItem | null {
  if (id) {
    const byId = list.find((item) => item.id === id);
    if (byId) return byId;
  }
  const cleanName = normalizeCompareName(name ?? '');
  if (!cleanName) return null;
  return (
    list.find((item) => normalizeCompareName(item.name) === cleanName) ??
    list.find((item) => normalizeCompareName(item.name).includes(cleanName)) ??
    null
  );
}
