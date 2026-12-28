import { useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { PublicLayout } from '@/components';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import {
  buildOrganizationSchema,
  buildWebSiteSchema,
} from '@/lib/seo/schema';
import { getRepository } from '@/services/repository';
import { SectionBerita } from './sections/section-berita';
import { SectionCta } from './sections/section-cta';
import { SectionDivisiSinergi } from './sections/section-divisi-sinergi';
import { SectionHero } from './sections/section-hero';
import { SectionKepercayaan } from './sections/section-kepercayaan';
import { SectionLayanan } from './sections/section-layanan';
import { SectionPendekatan } from './sections/section-pendekatan';
import { SectionPortofolio } from './sections/section-portofolio';

export function meta({ loaderData }: Route.MetaArgs) {
  const canonicalUrl = loaderData?.siteUrl
    ? `${loaderData.siteUrl}/`
    : undefined;
  return buildPageMeta({
    title: 'Geo Mitra Sales — Ekosistem Sales & Solusi Bisnis | PT Galaksi Mitra Gemilang',
    description:
      'Geo Mitra Sales oleh PT Galaksi Mitra Gemilang (GMG): ekosistem sales lapangan & manajemen terpadu, DMS, SMS Hybrid, HRIS, IT Produk (PC All In One & IFP TKDN/OEM), Cetakan custom & Printing & Toner.',
    canonicalUrl,
    siteUrl: loaderData?.siteUrl,
    jsonLd: [loaderData?.organizationSchema, loaderData?.webSiteSchema],
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const [situs, layanan, portofolio, berita] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listLayananPublik(),
    repo.listPortofolioPublik(),
    repo.listBeritaPublik(),
  ]);

  return {
    siteUrl,
    situs,
    layanan,
    portofolio,
    berita,
    organizationSchema: buildOrganizationSchema(situs, siteUrl),
    webSiteSchema: buildWebSiteSchema(situs, siteUrl),
  };
}

export default function BerandaRoute() {
  const { situs, layanan, portofolio, berita } = useLoaderData<typeof loader>();

  return (
    <PublicLayout situs={situs}>
      <SectionHero situs={situs} layanan={layanan} />
      <SectionKepercayaan situs={situs} />
      <SectionDivisiSinergi />
      <SectionLayanan layanan={layanan} />
      <SectionPendekatan />
      <SectionPortofolio items={portofolio} />
      <SectionBerita items={berita} />
      <SectionCta />
    </PublicLayout>
  );
}
