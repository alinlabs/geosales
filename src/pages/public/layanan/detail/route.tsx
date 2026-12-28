import { useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { ArrowRight } from 'lucide-react';
import { PublicLayout } from '@/components/layout/public-layout';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Container } from '@/components/ui/container';
import { ExpandableText } from '@/components/ui/disclosure';
import { SectionHeading, splitDualToneTitle } from '@/components/ui/section-heading';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildBreadcrumbSchema, buildServiceSchema } from '@/lib/seo/schema';
import { buildConsultationPath } from '@/lib/validasi/layanan-query';
import { getRepository } from '@/services/repository';
import { SectionPortofolioLayanan } from '../components/section-portofolio-layanan';

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) {
    return buildPageMeta({
      title: 'Layanan Tidak Ditemukan — Geo Mitra Sales',
      description: 'Halaman layanan yang diminta tidak tersedia.',
      noindex: true,
    });
  }

  return buildPageMeta({
    title: loaderData.layanan.seoTitle,
    description: loaderData.layanan.seoDescription,
    canonicalUrl: `${loaderData.siteUrl}/layanan/${loaderData.layanan.slug}`,
    siteUrl: loaderData.siteUrl,
    jsonLd: [loaderData.breadcrumbSchema, loaderData.serviceSchema],
  });
}

export async function loader({ params, request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const slug = params.slug ?? '';

  const [situs, layanan, semuaLayanan, portofolioTerkait] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.getLayananBySlug(slug),
    repo.listLayananPublik(),
    repo.listPortofolioPublik(slug),
  ]);

  if (!layanan) {
    throw new Response('Layanan tidak ditemukan.', { status: 404 });
  }

  const layananLainnya = semuaLayanan.filter((item) => item.slug !== slug);

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Layanan Kami', url: `${siteUrl}/layanan` },
    { name: layanan.nama, url: `${siteUrl}/layanan/${layanan.slug}` },
  ]);

  const serviceSchema = buildServiceSchema(layanan, situs, siteUrl);

  return {
    siteUrl,
    situs,
    layanan,
    layananLainnya,
    portofolioTerkait,
    breadcrumbSchema,
    serviceSchema,
  };
}

export default function LayananDetailRoute() {
  const { situs, layanan, layananLainnya, portofolioTerkait } =
    useLoaderData<typeof loader>();

  const [activeOperationalTab, setActiveOperationalTab] = useState<
    'alur' | 'keluaran' | 'prasyarat'
  >('alur');

  return (
    <PublicLayout
      situs={situs}
      backHref="/layanan"
      backLabel="Kembali ke Layanan"
      mobileTitle={layanan.nama}
    >
      <section className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-12 sm:py-16">
        <Container>
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              {(() => {
                const [titleLine1, titleLine2] = splitDualToneTitle(layanan.nama);
                return (
                  <>
                    <p className="tabular-nums text-xs font-semibold tracking-wider text-[var(--warna-teks-utama)]">
                      Pilar {String(layanan.urutan).padStart(2, '0')} · Layanan GMG
                    </p>
                    <h1 className="mt-2 text-[clamp(1.9rem,3.8vw,2.9rem)] font-bold leading-[1.12] tracking-[-0.02em]">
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
              <p className="mt-3.5 max-w-[62ch] text-base leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-lg">
                {layanan.ringkasan}
              </p>

              <ExpandableText
                className="mt-4 max-w-[64ch] rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4"
                textClassName="text-sm leading-relaxed text-[var(--warna-teks-sekunder)]"
                text={layanan.konteksKebutuhan}
                maxChars={105}
                expandLabel="Lihat konteks kebutuhan"
                collapseLabel="Ringkas konteks"
              />

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to={buildConsultationPath(layanan.slug)}
                  className={buttonVariants({
                    variant: 'primary',
                    size: 'md',
                    className: 'group',
                  })}
                >
                  Konsultasikan Layanan Ini
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/layanan"
                  className={buttonVariants({ variant: 'outline', size: 'md' })}
                >
                  Semua Pilar Layanan
                </Link>
              </div>
            </div>

            <aside
              aria-label="Organisasi sasaran dan ruang lingkup"
              className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6 shadow-[var(--bayangan-halus)] lg:col-span-5"
            >
              <p className="text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                Kesesuaian Kebutuhan Organisasi
              </p>
              <ul className="mt-3.5 space-y-2.5 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                {layanan.sasaranOrganisasi.map((sasaran) => (
                  <li key={sasaran} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <span>{sasaran}</span>
                  </li>
                ))}
              </ul>

              {layanan.catatanLingkup && (
                <div
                  role="note"
                  className="mt-5 rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-sekunder)] p-4 text-xs leading-relaxed text-[var(--warna-teks-utama)]"
                >
                  <p className="font-semibold">Penegasan Ruang Lingkup Resmi</p>
                  <p className="mt-1 text-[var(--warna-teks-sekunder)]">
                    {layanan.catatanLingkup}
                  </p>
                </div>
              )}
            </aside>
          </div>
        </Container>
      </section>

      {layanan.fiturSpesifik && layanan.fiturSpesifik.length > 0 && (
        <section
          aria-labelledby="fitur-spesifik-judul"
          className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] py-14 sm:py-18"
        >
          <Container>
            <SectionHeading
              id="fitur-spesifik-judul"
              as="h2"
              eyebrow="Kapabilitas Terstruktur"
              title={`Fitur & Ruang Lingkup ${layanan.nama}`}
              description="Pilih sub-layanan yang sesuai atau klik Lihat selengkapnya untuk rincian eksekusi tiap fitur."
            />

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {layanan.fiturSpesifik.map((fitur) => (
                <Card key={fitur.judul} className="flex flex-col justify-between">
                  <div>
                    <CardHeader>
                      {fitur.saluran && fitur.saluran.length > 0 && (
                        <p className="text-[11px] font-semibold tracking-wide text-[var(--warna-aksen-emas)]">
                          {fitur.saluran.join(' · ')}
                        </p>
                      )}
                      <CardTitle className="mt-1">{fitur.judul}</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-2">
                      <ExpandableText
                        text={fitur.deskripsi}
                        maxChars={92}
                        textClassName="text-sm leading-relaxed text-[var(--warna-teks-sekunder)]"
                      />
                    </CardContent>
                  </div>
                  <CardFooter className="border-t border-[var(--warna-border)] pt-4">
                    <Link
                      to={buildConsultationPath(layanan.slug, fitur.judul)}
                      className="group inline-flex items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] hover:underline"
                    >
                      Pilih untuk Konsultasi
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </Container>
        </section>
      )}

      <section
        aria-labelledby="proses-dan-keluaran-judul"
        className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-14 sm:py-18"
      >
        <Container>
          <SectionHeading
            id="proses-dan-keluaran-judul"
            as="h2"
            eyebrow="Mekanisme & Tata Kelola"
            title="Tahapan, Keluaran, dan Batasan Layanan"
            description="Beralih antar tab di bawah untuk meninjau alur kerja, manfaat realistis, dan prasyarat layanan secara ringkas."
          />

          <SegmentedTabs
            className="mt-7"
            ariaLabel={`Rincian pelaksanaan ${layanan.nama}`}
            activeId={activeOperationalTab}
            onChange={(id) =>
              setActiveOperationalTab(id as 'alur' | 'keluaran' | 'prasyarat')
            }
            tabs={[
              { id: 'alur', label: 'Alur Pelaksanaan', prefix: '01' },
              { id: 'keluaran', label: 'Manfaat & Keluaran', prefix: '02' },
              { id: 'prasyarat', label: 'Prasyarat & Batas Lingkup', prefix: '03' },
            ]}
          >
            {activeOperationalTab === 'alur' && (
              <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {layanan.alurKerja.map((step) => (
                  <li
                    key={step.langkah}
                    className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-5"
                  >
                    <p className="tabular-nums text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                      Tahap {step.langkah}
                    </p>
                    <h3 className="mt-1.5 text-base font-semibold text-[var(--warna-teks-utama)]">
                      {step.judul}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {step.deskripsi}
                    </p>
                  </li>
                ))}
              </ol>
            )}

            {activeOperationalTab === 'keluaran' && (
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6">
                <h3 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                  Manfaat &amp; Keluaran Realistis
                </h3>
                <ul className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {layanan.keluaranRealistis.map((hasil, idx) => (
                    <li
                      key={hasil}
                      className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]"
                    >
                      <p className="tabular-nums mb-1.5 text-xs font-semibold text-[var(--warna-aksen-emas)]">
                        {String(idx + 1).padStart(2, '0')}
                      </p>
                      <p>{hasil}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {activeOperationalTab === 'prasyarat' && (
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6">
                <h3 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                  Prasyarat &amp; Batas Lingkup Kerja
                </h3>
                <ul className="mt-3.5 space-y-2.5 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                  {layanan.prasyaratAtauBatasan.map((batas) => (
                    <li key={batas} className="flex items-start gap-2.5">
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                        aria-hidden="true"
                      />
                      <span>{batas}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </SegmentedTabs>
        </Container>
      </section>

      <section
        aria-labelledby="portofolio-terkait-judul"
        className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] py-14 sm:py-18"
      >
        <Container>
          <SectionHeading
            id="portofolio-terkait-judul"
            as="h2"
            eyebrow="Bukti Pekerjaan"
            title={`Portofolio Terkait ${layanan.nama}`}
            description="Hanya proyek yang telah diverifikasi dan memperoleh izin publikasi resmi yang ditampilkan."
          />
          <div className="mt-8">
            <SectionPortofolioLayanan
              items={portofolioTerkait}
              layananSlug={layanan.slug}
              emptyTitle={`Belum ada portofolio publik pada ${layanan.nama}`}
              emptyDescription="Dokumentasi studi kasus untuk pilar ini akan dipublikasikan setelah verifikasi akhir dan izin resmi dari mitra terkait."
            />
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="layanan-lainnya-judul"
        className="bg-[var(--warna-latar)] py-14 sm:py-18"
      >
        <Container>
          <SectionHeading
            id="layanan-lainnya-judul"
            as="h2"
            eyebrow="Eksplorasi Layanan Lain"
            title="Pilar Solusi GMG Lainnya"
          />

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {layananLainnya.map((other) => (
              <Card key={other.id} className="flex flex-col justify-between">
                <CardHeader>
                  <p className="tabular-nums text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                    Pilar {String(other.urutan).padStart(2, '0')}
                  </p>
                  <CardTitle className="mt-1">{other.nama}</CardTitle>
                  <CardDescription>{other.ringkasan}</CardDescription>
                </CardHeader>
                <CardFooter className="border-t border-[var(--warna-border)] pt-4">
                  <Link
                    to={`/layanan/${other.slug}`}
                    className="group inline-flex items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] hover:underline"
                  >
                    Pelajari {other.nama}
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </CardFooter>
              </Card>
            ))}
          </div>
        </Container>
      </section>
    </PublicLayout>
  );
}
