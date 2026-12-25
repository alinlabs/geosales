import { redirect, useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { PublicLayout } from '@/components/layout/public-layout';
import { getPublicSiteUrl } from '@/config/env.server';
import { getDevSeedBerita } from '@/data/berita.seed.dev';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildArticleSchema, buildBreadcrumbSchema } from '@/lib/seo/schema';
import { BeritaDetailView } from '@/pages/public/berita/components/berita-detail-view';
import {
  filterBeritaPublik,
  getRepository,
  resolveBeritaBySlug,
} from '@/services/repository';

export function headers() {
  return {
    'X-Robots-Tag': 'noindex, nofollow',
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) {
    return buildPageMeta({
      title: 'Pratinjau Seed Tidak Ditemukan (Dev) — GMG',
      description: 'Artikel seed pratinjau tidak ditemukan.',
      noindex: true,
    });
  }

  return buildPageMeta({
    title: `${loaderData.artikel.seoTitle} (Pratinjau Dev)`,
    description: loaderData.artikel.seoDescription,
    ogType: 'article',
    noindex: true,
    jsonLd: [loaderData.breadcrumbSchema, loaderData.articleSchema],
  });
}

export async function loader({ params, request }: Route.LoaderArgs) {
  if (
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV === 'production'
  ) {
    throw new Response('Not Found', { status: 404 });
  }

  const slug = params.slug ?? '';
  const resolusi = resolveBeritaBySlug(getDevSeedBerita(), slug);
  if (resolusi.status === 'redirect') {
    throw redirect(`/_dev/berita-preview/${resolusi.targetSlug}`, 301);
  }
  if (resolusi.status === 'not_found') {
    throw new Response('Artikel pratinjau tidak ditemukan.', { status: 404 });
  }

  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const [situs, taksonomi, layananList] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listTaksonomiBerita(),
    repo.listLayananPublik(),
  ]);

  const artikel = resolusi.artikel;
  const kategoriDef = taksonomi.kategori.find(
    (item) => item.slug === artikel.kategoriSlug,
  );
  const layananTerkait = kategoriDef?.layananSlugTerkait
    ? layananList.find((item) => item.slug === kategoriDef.layananSlugTerkait) ??
      null
    : null;

  const relatedArtikel = filterBeritaPublik(getDevSeedBerita())
    .filter((item) => item.id !== artikel.id)
    .slice(0, 3);

  const previewPath = `/_dev/berita-preview/${artikel.slug}`;
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Pratinjau Seed Berita', url: `${siteUrl}/_dev/berita-preview` },
    { name: artikel.judul, url: `${siteUrl}${previewPath}` },
  ]);
  const articleSchema = buildArticleSchema(artikel, situs, siteUrl, previewPath);

  return {
    situs,
    taksonomi,
    artikel,
    relatedArtikel,
    layananTerkait,
    breadcrumbSchema,
    articleSchema,
  };
}

export default function DevBeritaPreviewDetailRoute() {
  const { situs, taksonomi, artikel, relatedArtikel, layananTerkait } =
    useLoaderData<typeof loader>();

  return (
    <PublicLayout
      situs={situs}
      backHref="/_dev/berita-preview"
      backLabel="Kembali ke Pratinjau Berita"
      mobileTitle={artikel.judul}
    >
      <BeritaDetailView
        basePath="/_dev/berita-preview"
        artikel={artikel}
        relatedArtikel={relatedArtikel}
        layananTerkait={layananTerkait}
        taksonomi={taksonomi}
        isDevPreview
      />
    </PublicLayout>
  );
}
