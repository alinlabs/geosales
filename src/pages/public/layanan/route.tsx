import { useEffect, useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { PublicLayout } from '@/components/layout/public-layout';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Container } from '@/components/ui/container';
import { SectionHeading } from '@/components/ui/section-heading';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildBreadcrumbSchema } from '@/lib/seo/schema';
import { cn } from '@/lib/utilitas/cn';
import { getRepository } from '@/services/repository';
import { LayananPillarSection } from './components/layanan-pillar-section';
import { SectionPortofolioLayanan } from './components/section-portofolio-layanan';

export function meta({ loaderData }: Route.MetaArgs) {
  const canonicalUrl = loaderData?.siteUrl
    ? `${loaderData.siteUrl}/layanan`
    : undefined;
  return buildPageMeta({
    title: 'Layanan Strategis Bisnis & Teknologi — Geo Mitra Sales',
    description:
      'Tiga pilar utama Geo Mitra Sales & GMG: Sales & Paid Ads, Software & AI Automation, serta fasilitasi OEM, White Label & TKDN untuk mempercepat ekspansi bisnis Anda.',
    canonicalUrl,
    siteUrl: loaderData?.siteUrl,
    jsonLd: loaderData?.breadcrumbSchema,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const [situs, layanan, portofolio] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listLayananPublik(),
    repo.listPortofolioPublik(),
  ]);

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Layanan Kami', url: `${siteUrl}/layanan` },
  ]);

  return { siteUrl, situs, layanan, portofolio, breadcrumbSchema };
}

export default function LayananRoute() {
  const { situs, layanan, portofolio } = useLoaderData<typeof loader>();
  const [selectedSlug, setSelectedSlug] = useState<string>('semua');

  useEffect(() => {
    const syncFromHash = () => {
      const hashSlug = window.location.hash.replace(/^#/, '');
      if (layanan.some((item) => item.slug === hashSlug)) {
        setSelectedSlug(hashSlug);
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
    };
  }, [layanan]);

  const displayedLayanan =
    selectedSlug === 'semua'
      ? layanan
      : layanan.filter((item) => item.slug === selectedSlug);

  return (
    <PublicLayout situs={situs}>
      <section className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-12 sm:py-16">
        <Container>
          <Breadcrumb
            items={[
              { label: 'Beranda', to: '/' },
              { label: 'Layanan Kami' },
            ]}
          />

          <SectionHeading
            as="h1"
            eyebrow="Tiga Pilar Layanan GMG"
            title="Solusi Penjualan & Pemasaran, Teknologi, serta Fasilitasi Produk"
            description="Pilih salah satu pilar untuk fokus eksplorasi atau lihat ringkasan seluruh layanan secara ringkas di bawah."
          />

          <div
            role="tablist"
            aria-label="Filter tampilan pilar layanan"
            className="mt-7 flex flex-wrap items-center gap-2 border-t border-[var(--warna-border)] pt-5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedSlug === 'semua'}
              onClick={() => setSelectedSlug('semua')}
              className={cn(
                'inline-flex min-h-9 items-center rounded-md border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                selectedSlug === 'semua'
                  ? 'border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-[var(--warna-aksen-emas-teks-atas)]'
                  : 'border-[var(--warna-border-kuat)] bg-transparent text-[var(--warna-teks-sekunder)]',
              )}
            >
              Semua Pilar ({layanan.length})
            </button>
            {layanan.map((item) => {
              const active = selectedSlug === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedSlug(item.slug)}
                  className={cn(
                    'inline-flex min-h-9 items-center rounded-md border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    active
                      ? 'border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-[var(--warna-aksen-emas-teks-atas)]'
                      : 'border-[var(--warna-border-kuat)] bg-transparent text-[var(--warna-teks-sekunder)]',
                  )}
                >
                  {String(item.urutan).padStart(2, '0')} · {item.nama}
                </button>
              );
            })}
            <a
              href="#portofolio"
              className="inline-flex min-h-9 items-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] px-3.5 py-1.5 text-xs font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-teks-utama)] whitespace-nowrap shrink-0"
            >
              Portofolio Terverifikasi
            </a>
          </div>

          <div key={selectedSlug} className="gmg-panel-reveal mt-7 space-y-6">
            {displayedLayanan.map((item) => (
              <LayananPillarSection
                key={item.id}
                item={item}
                defaultDetailsOpen={selectedSlug !== 'semua'}
              />
            ))}
          </div>

          <div className="mt-8 flex flex-col justify-between gap-4 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                Ekspansi 2 Divisi &amp; Skema Akuisisi (Blueprint GMG)
              </p>
              <p className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                Lihat Detail Infrastruktur IT (GMG Technology) &amp; Interior/Signage (RuangKarya by GMG)
              </p>
              <p className="text-xs text-[var(--warna-teks-sekunder)]">
                Mencakup DMS, SMS Hybrid (tim offline &amp; sistem online), HRIS khusus SDM, IT Produk (PC All In One &amp; IFP TKDN/OEM), Cetakan custom, serta Printing &amp; Toner.
              </p>
            </div>
            <Link
              to="/katalog-solusi"
              className="inline-flex min-h-10 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] px-4 text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] transition-colors hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] whitespace-nowrap shrink-0"
            >
              Buka Katalog 2 Divisi
            </Link>
          </div>
        </Container>
      </section>

      <section
        id="portofolio"
        aria-labelledby="portofolio-layanan-judul"
        className="scroll-mt-24 bg-[var(--warna-permukaan)] py-14 sm:py-18"
      >
        <Container>
          <SectionHeading
            id="portofolio-layanan-judul"
            as="h2"
            eyebrow="Rekam Pekerjaan"
            title="Portofolio Terverifikasi"
            description="Studi kasus yang dipublikasikan hanya berasal dari kerja sama yang telah memperoleh izin resmi."
          />
          <div className="mt-8">
            <SectionPortofolioLayanan items={portofolio} />
          </div>
        </Container>
      </section>
    </PublicLayout>
  );
}
