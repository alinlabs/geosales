import { redirect, useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { PublicLayout } from '@/components/layout/public-layout';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildArticleSchema, buildBreadcrumbSchema } from '@/lib/seo/schema';
import { BeritaDetailView } from '../components/berita-detail-view';
import { getRepository } from '@/services/repository';

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) {
    return buildPageMeta({
      title: 'Artikel Tidak Ditemukan — Geo Mitra Sales',
      description: 'Artikel berita yang diminta tidak tersedia atau belum dipublikasikan.',
      noindex: true,
    });
  }

  const { artikel, siteUrl } = loaderData;
  const canonicalUrl =
    artikel.canonicalUrl ?? `${siteUrl}/berita/${artikel.slug}`;
  const ogImage = artikel.ogImageUrl ?? artikel.gambarUtamaUrl ?? null;
  const fullOgImage =
    ogImage && ogImage.startsWith('/') ? `${siteUrl}${ogImage}` : ogImage;

  return buildPageMeta({
    title: artikel.seoTitle,
    description: artikel.seoDescription,
    canonicalUrl,
    siteUrl,
    ogType: 'article',
    ogImageUrl: fullOgImage ?? undefined,
    ogImageAlt: artikel.gambarAlt ?? undefined,
    jsonLd: [loaderData.breadcrumbSchema, loaderData.articleSchema],
  });
}

export async function loader({ params, request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const slug = params.slug ?? '';

  const resolusi = await repo.resolveBeritaPublikBySlug(slug);
  if (resolusi.status === 'redirect') {
    throw redirect(`/berita/${resolusi.targetSlug}`, 301);
  }
  if (resolusi.status === 'not_found') {
    throw new Response('Artikel berita tidak ditemukan.', { status: 404 });
  }

  const artikel = resolusi.artikel;
  const [situs, taksonomi, semuaBerita, layananList] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listTaksonomiBerita(),
    repo.listBeritaPublik(),
    repo.listLayananPublik(),
  ]);

  const kategoriDef = taksonomi.kategori.find(
    (item) => item.slug === artikel.kategoriSlug,
  );
  const layananTerkait = kategoriDef?.layananSlugTerkait
    ? layananList.find((item) => item.slug === kategoriDef.layananSlugTerkait) ??
      null
    : null;

  const relatedArtikel = semuaBerita
    .filter((item) => item.id !== artikel.id)
    .slice(0, 3);

  const articleUrl =
    artikel.canonicalUrl ?? `${siteUrl}/berita/${artikel.slug}`;

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Berita & Wawasan', url: `${siteUrl}/berita` },
    { name: artikel.judul, url: articleUrl },
  ]);
  const articleSchema = buildArticleSchema(artikel, situs, siteUrl);

  return {
    siteUrl,
    situs,
    taksonomi,
    artikel,
    relatedArtikel,
    layananTerkait,
    breadcrumbSchema,
    articleSchema,
  };
}

export default function BeritaDetailRoute() {
  const { situs, taksonomi, artikel, relatedArtikel, layananTerkait } =
    useLoaderData<typeof loader>();

  return (
    <PublicLayout
      situs={situs}
      backHref="/berita"
      backLabel="Kembali ke Berita"
      mobileTitle={artikel.judul}
    >
      <BeritaDetailView
        basePath="/berita"
        artikel={artikel}
        relatedArtikel={relatedArtikel}
        layananTerkait={layananTerkait}
        taksonomi={taksonomi}
      />
    </PublicLayout>
  );
}
