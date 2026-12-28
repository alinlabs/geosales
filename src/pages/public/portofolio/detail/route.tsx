import { useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { ArrowRight } from 'lucide-react';
import { PublicLayout } from '@/components/layout/public-layout';
import { buttonVariants } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import { splitDualToneTitle } from '@/components/ui/section-heading';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildBreadcrumbSchema } from '@/lib/seo/schema';
import { buildConsultationPath } from '@/lib/validasi/layanan-query';
import { getRepository } from '@/services/repository';

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) {
    return buildPageMeta({
      title: 'Portofolio Tidak Ditemukan — Geo Mitra Sales',
      description: 'Halaman portofolio yang diminta tidak tersedia.',
      noindex: true,
    });
  }

  const ogImage = loaderData.portofolio.gambarUtamaUrl;
  const fullOgImage =
    ogImage && ogImage.startsWith('/') ? `${loaderData.siteUrl}${ogImage}` : ogImage;

  return buildPageMeta({
    title: loaderData.portofolio.seoTitle,
    description: loaderData.portofolio.seoDescription,
    canonicalUrl: `${loaderData.siteUrl}/portofolio/${loaderData.portofolio.slug}`,
    siteUrl: loaderData.siteUrl,
    ogImageUrl: fullOgImage ?? undefined,
    ogImageAlt: loaderData.portofolio.gambarAlt ?? undefined,
    jsonLd: loaderData.breadcrumbSchema,
  });
}

export async function loader({ params, request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const slug = params.slug ?? '';

  const [situs, portofolio] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.getPortofolioBySlug(slug),
  ]);

  if (!portofolio) {
    throw new Response('Portofolio tidak ditemukan.', { status: 404 });
  }

  const layananTerkait = await repo.getLayananBySlug(portofolio.layananSlug);

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Portofolio', url: `${siteUrl}/layanan#portofolio` },
    {
      name: portofolio.judul,
      url: `${siteUrl}/portofolio/${portofolio.slug}`,
    },
  ]);

  return {
    siteUrl,
    situs,
    portofolio,
    layananTerkait,
    breadcrumbSchema,
  };
}

export default function PortofolioDetailRoute() {
  const { situs, portofolio, layananTerkait } = useLoaderData<typeof loader>();
  const [activeTab, setActiveTab] = useState<'kebutuhan' | 'lingkup' | 'hasil'>(
    'kebutuhan',
  );

  return (
    <PublicLayout
      situs={situs}
      backHref="/layanan#portofolio"
      backLabel="Kembali ke Portofolio"
      mobileTitle={portofolio.judul}
    >
      <section className="bg-[var(--warna-latar)] py-14 sm:py-18">
        <Container narrow>
          {(() => {
            const [titleLine1, titleLine2] = splitDualToneTitle(portofolio.judul);
            return (
              <>
                <p className="text-xs font-semibold tracking-wider text-[var(--warna-teks-utama)]">
                  {portofolio.kategoriIndustri}
                  {portofolio.periode ? ` · ${portofolio.periode}` : ''}
                </p>
                <h1 className="mt-2 text-[clamp(1.8rem,3.6vw,2.65rem)] font-bold leading-[1.14] tracking-[-0.02em]">
                  <span className="block text-[var(--warna-aksen-emas)]">
                    {titleLine1}
                  </span>
                  {titleLine2 && (
                    <span className="block text-[var(--warna-teks-utama)]">
                      {titleLine2}
                    </span>
                  )}
                </h1>
              </>
            );
          })()}
          {portofolio.namaKlien && (
            <p className="mt-2 text-sm text-[var(--warna-teks-muted)]">
              Mitra / Klien: {portofolio.namaKlien}
            </p>
          )}

          {portofolio.gambarUtamaUrl && (
            <div className="mt-6 overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)]">
              <img
                src={portofolio.gambarUtamaUrl}
                alt={portofolio.gambarAlt || portofolio.judul}
                className="h-auto w-full object-cover"
              />
            </div>
          )}

          <SegmentedTabs
            className="mt-8"
            ariaLabel={`Rincian portofolio ${portofolio.judul}`}
            activeId={activeTab}
            onChange={(id) =>
              setActiveTab(id as 'kebutuhan' | 'lingkup' | 'hasil')
            }
            tabs={[
              { id: 'kebutuhan', label: 'Ringkasan Kebutuhan', prefix: '01' },
              { id: 'lingkup', label: 'Ruang Lingkup GMG', prefix: '02' },
              { id: 'hasil', label: 'Hasil Terverifikasi', prefix: '03' },
            ]}
          >
            <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6 sm:p-7">
              {activeTab === 'kebutuhan' && (
                <div>
                  <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                    Ringkasan Kebutuhan
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                    {portofolio.ringkasanKebutuhan}
                  </p>
                </div>
              )}

              {activeTab === 'lingkup' && (
                <div>
                  <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                    Ruang Lingkup Pekerjaan GMG
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                    {portofolio.lingkupPekerjaan}
                  </p>
                </div>
              )}

              {activeTab === 'hasil' && (
                <div>
                  <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                    Hasil Terverifikasi
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                    {portofolio.hasilTerverifikasi}
                  </p>
                </div>
              )}
            </div>
          </SegmentedTabs>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to={buildConsultationPath(portofolio.layananSlug)}
              className={buttonVariants({
                variant: 'primary',
                size: 'md',
                className: 'group',
              })}
            >
              Konsultasikan Kebutuhan Serupa
              <ArrowRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
            {layananTerkait && (
              <Link
                to={`/layanan/${layananTerkait.slug}`}
                className={buttonVariants({ variant: 'outline', size: 'md' })}
              >
                Lihat Layanan {layananTerkait.nama}
              </Link>
            )}
          </div>
        </Container>
      </section>
    </PublicLayout>
  );
}
