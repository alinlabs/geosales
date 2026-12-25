import { Link, useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { PublicLayout } from '@/components/layout/public-layout';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { buttonVariants } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import { SectionHeading } from '@/components/ui/section-heading';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildBreadcrumbSchema } from '@/lib/seo/schema';
import { getRepository } from '@/services/repository';

export function meta({ loaderData }: Route.MetaArgs) {
  return buildPageMeta({
    title: 'Syarat & Ketentuan Layanan — Geo Mitra Sales',
    description:
      'Ketentuan penggunaan situs web Geo Mitra Sales, batasan ruang lingkup layanan, serta hak kekayaan intelektual PT Galaksi Mitra Gemilang.',
    ogUrl: loaderData?.siteUrl
      ? `${loaderData.siteUrl}/syarat-ketentuan`
      : undefined,
    siteUrl: loaderData?.siteUrl,
    noindex: true,
    jsonLd: loaderData?.breadcrumbSchema,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const situs = await repo.getPengaturanSitus();
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Syarat & Ketentuan' },
  ]);
  return { siteUrl, situs, breadcrumbSchema };
}

export default function SyaratKetentuanRoute() {
  const { situs } = useLoaderData<typeof loader>();
  const hasVerifiedContact =
    situs.kontakPublikTersedia &&
    Boolean(
      situs.emailResmi || situs.teleponResmi || situs.alamatKantorResmi,
    );

  return (
    <PublicLayout situs={situs}>
      <section className="bg-[var(--warna-latar)] py-14 sm:py-18">
        <Container narrow>
          <Breadcrumb
            items={[
              { label: 'Beranda', to: '/' },
              { label: 'Syarat & Ketentuan' },
            ]}
          />

          <SectionHeading
            as="h1"
            eyebrow="Informasi Kebijakan Situs"
            title="Syarat & Ketentuan"
            description={`Ketentuan awal penggunaan layanan informasi pada situs ${situs.domainUtama} milik ${situs.namaResmi} (${situs.namaSingkat}). Naskah ini disediakan untuk peninjauan internal sebelum pengesahan final.`}
          />

          <article className="mt-8 space-y-6 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6 text-sm leading-relaxed text-[var(--warna-teks-sekunder)] sm:p-8">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                1. Fungsi Situs Web
              </h2>
              <p>
                Situs resmi {situs.domainUtama} berfungsi sebagai media profil
                perusahaan, informasi tiga pilar layanan, publikasi berita dan
                portofolio yang telah memperoleh persetujuan, serta saluran awal
                konsultasi kebutuhan bisnis. Situs ini tidak melayani transaksi
                pembayaran maupun perjanjian kontrak otomatis secara daring.
              </p>
            </section>

            <section className="space-y-2 border-t border-[var(--warna-border)] pt-5">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                2. Ruang Lingkup Informasi Layanan &amp; TKDN
              </h2>
              <p>
                Penjelasan layanan <em>Sales &amp; Marketing</em>,{' '}
                <em>Software &amp; AI Automation</em>, maupun{' '}
                <em>OEM, White Label &amp; TKDN</em> bersifat informasional.
                Seluruh syarat kerja sama, target komersial, alokasi anggaran,
                dan jadwal implementasi tunduk pada kesepakatan tertulis yang
                ditandatangani masing-masing pihak.
              </p>
              <p>
                Khusus pada layanan OEM, White Label &amp; TKDN, GMG berperan
                sebagai penghubung koordinasi serta pendamping persiapan
                administrasi proses, bukan sebagai lembaga sertifikasi ataupun
                penilai resmi TKDN.
              </p>
            </section>

            <section className="space-y-2 border-t border-[var(--warna-border)] pt-5">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                3. Penggunaan Wajar &amp; Kekayaan Intelektual
              </h2>
              <p>
                Seluruh materi teks, identitas merek, dan aset resmi pada situs
                ini dilindungi ketentuan hak kekayaan intelektual. Pengunjung
                dilarang menyalin secara massal, mengubah konteks informasi,
                atau melakukan tindakan yang mengganggu keamanan maupun
                ketersediaan sistem situs.
              </p>
            </section>

            <section className="space-y-2 border-t border-[var(--warna-border)] pt-5">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                4. Pembaruan &amp; Pertanyaan
              </h2>
              <p>
                Ketentuan ini dapat diperbarui sewaktu-waktu menyesuaikan
                kebutuhan operasional perusahaan serta peraturan yang berlaku.
              </p>
              {hasVerifiedContact && (
                <p className="text-xs text-[var(--warna-teks-utama)]">
                  Korespondensi resmi: {situs.emailResmi || situs.teleponResmi}
                </p>
              )}
            </section>
          </article>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/kebijakan-privasi"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Lihat Kebijakan Privasi
            </Link>
            <Link
              to="/tentang"
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              Tentang GMG
            </Link>
          </div>
        </Container>
      </section>
    </PublicLayout>
  );
}
