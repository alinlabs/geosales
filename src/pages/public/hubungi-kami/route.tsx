import { useLoaderData, useSearchParams } from 'react-router';
import type { Route } from './+types/route';
import { PublicLayout } from '@/components/layout/public-layout';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Container } from '@/components/ui/container';
import { SectionHeading } from '@/components/ui/section-heading';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildBreadcrumbSchema } from '@/lib/seo/schema';
import { validateConsultationQuery } from '@/lib/validasi/layanan-query';
import { getRepository } from '@/services/repository';
import { FormKonsultasi } from './components/form-konsultasi';

export function meta({ loaderData }: Route.MetaArgs) {
  const canonicalUrl = loaderData?.siteUrl
    ? `${loaderData.siteUrl}/hubungi-kami`
    : undefined;
  return buildPageMeta({
    title: 'Hubungi Tim Konsultasi — Geo Mitra Sales',
    description:
      'Konsultasikan kebutuhan ekosistem sales, IT System Integrator, aplikasi bisnis, otomasi AI, pengadaan OEM/TKDN, atau interior RuangKarya bersama Geo Mitra Sales (PT Galaksi Mitra Gemilang).',
    canonicalUrl,
    siteUrl: loaderData?.siteUrl,
    jsonLd: loaderData?.breadcrumbSchema,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const [situs, layanan] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listLayananPublik(),
  ]);
  const url = new URL(request.url);
  const initialSelection = validateConsultationQuery(url.searchParams, layanan);
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Hubungi Kami', url: `${siteUrl}/hubungi-kami` },
  ]);

  return { siteUrl, situs, layanan, initialSelection, breadcrumbSchema };
}

export default function HubungiKamiRoute() {
  const { situs, layanan, initialSelection } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();

  const liveSelection = validateConsultationQuery(searchParams, layanan);
  const selectedSlug =
    liveSelection.layananSlug ?? initialSelection.layananSlug ?? '';
  const selectedFitur =
    liveSelection.fiturNama ??
    (!liveSelection.layananSlug ? initialSelection.fiturNama : null);

  const hasVerifiedContact =
    situs.kontakPublikTersedia &&
    Boolean(
      situs.emailResmi || situs.teleponResmi || situs.alamatKantorResmi,
    );

  function handleServiceChange(nextSlug: string) {
    const next = new URLSearchParams(searchParams);
    if (nextSlug) {
      next.set('layanan', nextSlug);
    } else {
      next.delete('layanan');
    }
    next.delete('fitur');
    setSearchParams(next, { replace: true });
  }

  function handleFiturChange(nextFitur: string) {
    const next = new URLSearchParams(searchParams);
    if (selectedSlug) {
      next.set('layanan', selectedSlug);
    }
    if (nextFitur) {
      next.set('fitur', nextFitur);
    } else {
      next.delete('fitur');
    }
    setSearchParams(next, { replace: true });
  }

  return (
    <PublicLayout situs={situs}>
      <section className="bg-[var(--warna-latar)] py-8 sm:py-14 lg:py-18">
        <Container>
          <Breadcrumb
            items={[
              { label: 'Beranda', to: '/' },
              { label: 'Hubungi Kami' },
            ]}
          />

          <SectionHeading
            as="h1"
            eyebrow="Konsultasi Bisnis · PT Galaksi Mitra Gemilang"
            title="Hubungi Geo Mitra Sales"
            description="Sampaikan kebutuhan ekosistem sales & marketing, pengembangan perangkat lunak & otomasi AI, maupun koordinasi produk OEM, White Label & pendampingan TKDN."
          />

          <div className="mt-7 grid grid-cols-1 items-start gap-6 sm:mt-10 sm:gap-8 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <FormKonsultasi
                layanan={layanan}
                selectedSlug={selectedSlug}
                selectedFitur={selectedFitur}
                onSelectLayanan={handleServiceChange}
                onSelectFitur={handleFiturChange}
              />
            </div>

            <aside className="space-y-6 lg:col-span-4">
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 sm:p-6">
                <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                  Kanal Kontak Resmi
                </h2>

                {hasVerifiedContact ? (
                  <dl className="mt-4 space-y-3 text-sm text-[var(--warna-teks-sekunder)]">
                    {situs.emailResmi && (
                      <div>
                        <dt className="text-xs text-[var(--warna-teks-muted)]">
                          Email Resmi
                        </dt>
                        <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                          {situs.emailResmi}
                        </dd>
                      </div>
                    )}
                    {situs.teleponResmi && (
                      <div>
                        <dt className="text-xs text-[var(--warna-teks-muted)]">
                          Telepon
                        </dt>
                        <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                          {situs.teleponResmi}
                        </dd>
                      </div>
                    )}
                    {situs.alamatKantorResmi && (
                      <div>
                        <dt className="text-xs text-[var(--warna-teks-muted)]">
                          Alamat Kantor
                        </dt>
                        <dd className="mt-0.5 font-medium text-[var(--warna-teks-utama)]">
                          {situs.alamatKantorResmi}
                        </dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="mt-2 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                    Rincian email langsung, telepon kantor, dan alamat surat
                    menyurat resmi akan dipublikasikan setelah verifikasi akhir
                    manajemen. Silakan gunakan formulir di samping untuk
                    menyampaikan pertanyaan Anda.
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6">
                <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                  Cakupan Divisi &amp; Skema Kerja Sama
                </h2>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                  <li>
                    <strong className="text-[var(--warna-teks-utama)]">GMG Technology:</strong>{' '}
                    DMS (Digital Management System), SMS Hybrid (tim sales offline &amp; sistem online), HRIS khusus SDM, IT Produk (PC All In One &amp; IFP opsi TKDN/OEM), serta Printing &amp; Toner (baru &amp; bekas).
                  </li>
                  <li>
                    <strong className="text-[var(--warna-teks-utama)]">RuangKarya by GMG:</strong>{' '}
                    Sipil, Interior Fit-Out, Huruf Timbul 3D, Booth Exhibition &amp; Layanan Cetakan Custom satu pintu.
                  </li>
                  <li>
                    <strong className="text-[var(--warna-teks-utama)]">Skema:</strong>{' '}
                    Pengadaan Jual Putus (PKP), Implementasi &amp; Kustomisasi Sistem, Pendampingan TKDN/OEM, &amp; Main Contractor.
                  </li>
                </ul>
              </div>

              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] p-6">
                <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                  Komitmen Privasi Data
                </h2>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                  <li>
                    • Data yang dikirim tidak pernah ditampilkan secara publik.
                  </li>
                  <li>
                    • Kami tidak menggunakan cookie iklan maupun pelacakan pihak
                    ketiga pada formulir ini.
                  </li>
                  <li>
                    • Permintaan Anda diproses secara terbatas untuk persiapan
                    konsultasi dan penawaran terkait.
                  </li>
                </ul>
              </div>
            </aside>
          </div>
        </Container>
      </section>
    </PublicLayout>
  );
}
