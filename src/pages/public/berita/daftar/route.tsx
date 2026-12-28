import { useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { PublicLayout } from '@/components/layout/public-layout';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildBreadcrumbSchema } from '@/lib/seo/schema';
import { BeritaListView } from '../components/berita-list-view';
import { getRepository, paginateBerita } from '@/services/repository';

const PAGE_SIZE = 6;

export function meta({ loaderData }: Route.MetaArgs) {
  const siteUrl = loaderData?.siteUrl;
  const page = loaderData?.pagination?.page ?? 1;
  const hasFilter = Boolean(loaderData?.activeKategori || loaderData?.activeTag);
  const totalItems = loaderData?.pagination?.totalItems ?? 0;

  let canonicalUrl: string | undefined;
  if (siteUrl) {
    canonicalUrl =
      !hasFilter && page > 1 && totalItems > 0
        ? `${siteUrl}/berita?page=${page}`
        : `${siteUrl}/berita`;
  }

  return buildPageMeta({
    title: 'Berita, Wawasan & Studi Kasus — Geo Mitra Sales',
    description:
      'Ikuti pembaruan resmi Geo Mitra Sales (PT Galaksi Mitra Gemilang) seputar ekosistem sales, tren teknologi, AI automation, pengadaan B2B, serta proyek RuangKarya terkini.',
    canonicalUrl,
    siteUrl: loaderData?.siteUrl,
    jsonLd: loaderData?.breadcrumbSchema,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const url = new URL(request.url);
  const activeKategori = url.searchParams.get('kategori')?.trim() || undefined;
  const activeTag = url.searchParams.get('tag')?.trim() || undefined;
  const requestedPage = Number(url.searchParams.get('page') ?? '1');

  const [situs, taksonomi, filteredBerita] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listTaksonomiBerita(),
    repo.listBeritaPublik({
      kategoriSlug: activeKategori,
      tag: activeTag,
    }),
  ]);

  const pagination = paginateBerita(filteredBerita, requestedPage, PAGE_SIZE);
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Berita & Wawasan', url: `${siteUrl}/berita` },
  ]);

  return {
    siteUrl,
    situs,
    taksonomi,
    pagination,
    activeKategori,
    activeTag,
    breadcrumbSchema,
  };
}

export default function BeritaDaftarRoute() {
  const { situs, taksonomi, pagination, activeKategori, activeTag } =
    useLoaderData<typeof loader>();

  return (
    <PublicLayout situs={situs}>
      <BeritaListView
        basePath="/berita"
        taksonomi={taksonomi}
        pagination={pagination}
        activeKategori={activeKategori}
        activeTag={activeTag}
      />
    </PublicLayout>
  );
}
