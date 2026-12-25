import {
  loadDokumenLegalJson,
  loadLayananJson,
  loadPengaturanSitusJson,
  loadTaksonomiBeritaJson,
} from '@/data/loader';
import {
  readBeritaFromCmsStore,
  readPortofolioFromCmsStore,
} from '@/services/cms-store';
import type {
  Berita,
  DataSourceMode,
  DokumenLegalPublik,
  Layanan,
  PengaturanSitus,
  Portofolio,
  TaksonomiBerita,
} from '@/types/domain';

export interface FilterBeritaQuery {
  kategoriSlug?: string;
  tag?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export type ResolusiBeritaResult =
  | { status: 'found'; artikel: Berita }
  | { status: 'redirect'; targetSlug: string }
  | { status: 'not_found' };

export interface GmgDataRepository {
  getMode(): DataSourceMode;
  getPengaturanSitus(): Promise<PengaturanSitus>;
  listLayananPublik(): Promise<Layanan[]>;
  getLayananBySlug(slug: string): Promise<Layanan | null>;
  listPortofolioPublik(layananSlug?: string): Promise<Portofolio[]>;
  getPortofolioBySlug(slug: string): Promise<Portofolio | null>;
  listDokumenLegalPublik(): Promise<DokumenLegalPublik[]>;
  getDokumenLegalBySlug(slug: string): Promise<DokumenLegalPublik | null>;
  listTaksonomiBerita(): Promise<TaksonomiBerita>;
  listBeritaPublik(filter?: FilterBeritaQuery): Promise<Berita[]>;
  resolveBeritaPublikBySlug(slug: string): Promise<ResolusiBeritaResult>;
}

export function filterPortofolioPublik(
  items: Portofolio[],
  layananSlug?: string,
): Portofolio[] {
  return items.filter((item) => {
    const isAllowed =
      item.status === 'published' && item.izinPublikasi === true;
    if (!isAllowed) return false;
    if (layananSlug && item.layananSlug !== layananSlug) return false;
    return true;
  });
}

export function filterDokumenLegalPublik(
  items: DokumenLegalPublik[],
): DokumenLegalPublik[] {
  return items.filter(
    (item) =>
      item.status === 'published' &&
      item.izinPublikasi === true &&
      item.sensitif === false,
  );
}

export function filterBeritaPublik(
  items: Berita[],
  filter?: FilterBeritaQuery,
): Berita[] {
  const kategoriSlug = filter?.kategoriSlug?.trim() || undefined;
  const tag = filter?.tag?.trim() || undefined;

  return items
    .filter((item) => {
      if (item.status !== 'published') return false;
      if (kategoriSlug && item.kategoriSlug !== kategoriSlug) return false;
      if (tag && !item.tags.includes(tag)) return false;
      return true;
    })
    .sort((a, b) => {
      const dateA = a.tanggalPublikasi ?? '';
      const dateB = b.tanggalPublikasi ?? '';
      return dateB.localeCompare(dateA);
    });
}

export function paginateBerita(
  items: Berita[],
  requestedPage = 1,
  pageSize = 6,
): PaginatedResult<Berita> {
  const safePageSize = Number.isFinite(pageSize) && pageSize > 0 ? Math.floor(pageSize) : 6;
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const parsedPage =
    Number.isFinite(requestedPage) && requestedPage >= 1
      ? Math.floor(requestedPage)
      : 1;
  const page = Math.min(parsedPage, totalPages);
  const start = (page - 1) * safePageSize;

  return {
    items: items.slice(start, start + safePageSize),
    page,
    pageSize: safePageSize,
    totalItems,
    totalPages,
  };
}

export function resolveBeritaBySlug(
  items: Berita[],
  slug: string,
): ResolusiBeritaResult {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return { status: 'not_found' };

  const publishedItems = filterBeritaPublik(items);
  const exact = publishedItems.find((item) => item.slug === cleanSlug);
  if (exact) {
    return { status: 'found', artikel: exact };
  }

  const historicalMatch = publishedItems.find(
    (item) => item.slugLama?.includes(cleanSlug) ?? false,
  );
  if (historicalMatch) {
    return { status: 'redirect', targetSlug: historicalMatch.slug };
  }

  return { status: 'not_found' };
}

class JsonStaticRepository implements GmgDataRepository {
  getMode(): DataSourceMode {
    return 'json';
  }

  async getPengaturanSitus(): Promise<PengaturanSitus> {
    return loadPengaturanSitusJson();
  }

  async listLayananPublik(): Promise<Layanan[]> {
    return loadLayananJson().filter((item) => item.status === 'published');
  }

  async getLayananBySlug(slug: string): Promise<Layanan | null> {
    const items = await this.listLayananPublik();
    return items.find((item) => item.slug === slug) ?? null;
  }

  async listPortofolioPublik(layananSlug?: string): Promise<Portofolio[]> {
    return filterPortofolioPublik(readPortofolioFromCmsStore(), layananSlug);
  }

  async getPortofolioBySlug(slug: string): Promise<Portofolio | null> {
    const items = await this.listPortofolioPublik();
    return items.find((item) => item.slug === slug) ?? null;
  }

  async listDokumenLegalPublik(): Promise<DokumenLegalPublik[]> {
    return filterDokumenLegalPublik(loadDokumenLegalJson());
  }

  async getDokumenLegalBySlug(slug: string): Promise<DokumenLegalPublik | null> {
    const items = await this.listDokumenLegalPublik();
    return items.find((item) => item.slug === slug) ?? null;
  }

  async listTaksonomiBerita(): Promise<TaksonomiBerita> {
    return loadTaksonomiBeritaJson();
  }

  async listBeritaPublik(filter?: FilterBeritaQuery): Promise<Berita[]> {
    return filterBeritaPublik(readBeritaFromCmsStore(), filter);
  }

  async resolveBeritaPublikBySlug(slug: string): Promise<ResolusiBeritaResult> {
    return resolveBeritaBySlug(readBeritaFromCmsStore(), slug);
  }
}

export function getDataSourceMode(): DataSourceMode {
  if (
    typeof process !== 'undefined' &&
    process.env?.DATA_SOURCE_MODE === 'd1'
  ) {
    return 'd1';
  }
  return 'json';
}

const jsonRepository = new JsonStaticRepository();

export function getRepository(): GmgDataRepository {
  return jsonRepository;
}
