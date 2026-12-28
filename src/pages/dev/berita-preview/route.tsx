import { useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { PublicLayout } from '@/components/layout/public-layout';
import { getDevSeedBerita } from '@/data/berita.seed.dev';
import { buildPageMeta } from '@/lib/seo/metadata';
import { BeritaListView } from '@/pages/public/berita/components/berita-list-view';
import {
  filterBeritaPublik,
  getRepository,
  paginateBerita,
} from '@/services/repository';

const DEV_PREVIEW_PAGE_SIZE = 2;

export function headers() {
  return {
    'X-Robots-Tag': 'noindex, nofollow',
  };
}

export function meta() {
  return buildPageMeta({
    title: 'Pratinjau Seed Berita (Internal Dev) — GMG',
    description:
      'Halaman pratinjau pengembangan internal untuk menguji daftar, filter, dan pagination berita seed.',
    noindex: true,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  if (
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV === 'production'
  ) {
    throw new Response('Not Found', { status: 404 });
  }

  const repo = getRepository();
  const url = new URL(request.url);
  const activeKategori = url.searchParams.get('kategori')?.trim() || undefined;
  const activeTag = url.searchParams.get('tag')?.trim() || undefined;
  const requestedPage = Number(url.searchParams.get('page') ?? '1');

  const [situs, taksonomi] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listTaksonomiBerita(),
  ]);

  const seedFiltered = filterBeritaPublik(getDevSeedBerita(), {
    kategoriSlug: activeKategori,
    tag: activeTag,
  });
  const pagination = paginateBerita(
    seedFiltered,
    requestedPage,
    DEV_PREVIEW_PAGE_SIZE,
  );

  return {
    situs,
    taksonomi,
    pagination,
    activeKategori,
    activeTag,
  };
}

export default function DevBeritaPreviewRoute() {
  const { situs, taksonomi, pagination, activeKategori, activeTag } =
    useLoaderData<typeof loader>();

  return (
    <PublicLayout situs={situs}>
      <BeritaListView
        basePath="/_dev/berita-preview"
        taksonomi={taksonomi}
        pagination={pagination}
        activeKategori={activeKategori}
        activeTag={activeTag}
        isDevPreview
      />
    </PublicLayout>
  );
}
