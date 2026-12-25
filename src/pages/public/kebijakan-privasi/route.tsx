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
    title: 'Kebijakan Privasi Data — Geo Mitra Sales',
    description:
      'Pedoman resmi Geo Mitra Sales (PT Galaksi Mitra Gemilang) mengenai perlindungan, pengelolaan, kerahasiaan, dan hak privasi informasi pengunjung serta klien bisnis.',
    ogUrl: loaderData?.siteUrl
      ? `${loaderData.siteUrl}/kebijakan-privasi`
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
    { name: 'Kebijakan Privasi' },
  ]);
  return { siteUrl, situs, breadcrumbSchema };
}

export default function KebijakanPrivasiRoute() {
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
              { label: 'Kebijakan Privasi' },
            ]}
          />

          <SectionHeading
            as="h1"
            eyebrow="Informasi Kebijakan Situs"
            title="Kebijakan Privasi"
            description={`Kerangka dasar pengelolaan informasi pada situs resmi ${situs.namaResmi} (${situs.namaSingkat}). Dokumen ini disiapkan sebagai naskah awal yang masih memerlukan peninjauan perusahaan sebelum diberlakukan secara final.`}
          />

          <article className="mt-8 space-y-6 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6 text-sm leading-relaxed text-[var(--warna-teks-sekunder)] sm:p-8">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                1. Pengelola Informasi
              </h2>
              <p>
                Situs web pada domain {situs.domainUtama} dikelola oleh{' '}
                {situs.namaResmi} ({situs.namaSingkat}), yang berdiri sejak{' '}
                {situs.tahunBerdiri} di {situs.kotaBerdiri}.
              </p>
            </section>

            <section className="space-y-2 border-t border-[var(--warna-border)] pt-5">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                2. Data yang Dapat Dikumpulkan Melalui Kanal Konsultasi
              </h2>
              <p>
                Saat kanal formulir Hubungi Kami digunakan secara penuh, informasi
                yang diminta dibatasi pada kebutuhan komunikasi bisnis awal,
                yaitu:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>Nama lengkap narahubung;</li>
                <li>Nama perusahaan atau organisasi (opsional);</li>
                <li>
                  Alamat email dan/atau nomor telepon/WhatsApp yang dapat
                  dihubungi;
                </li>
                <li>Pilihan layanan yang diminati beserta ringkasan kebutuhan.</li>
              </ul>
              <p>
                GMG tidak meminta nomor identitas kependudukan (NIK), data
                keuangan pribadi, atau dokumen sensitif melalui formulir
                konsultasi publik.
              </p>
            </section>

            <section className="space-y-2 border-t border-[var(--warna-border)] pt-5">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                3. Tujuan Pemrosesan &amp; Persetujuan
              </h2>
              <p>
                Informasi yang disampaikan oleh pengunjung digunakan hanya untuk
                meninjau kebutuhan kerja sama, menanggapi pertanyaan terkait
                layanan GMG, serta keperluan koordinasi tindak lanjut atas dasar
                persetujuan pengirim pada saat menyampaikan permintaan.
              </p>
            </section>

            <section className="space-y-2 border-t border-[var(--warna-border)] pt-5">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                4. Pihak Pemroses, Penyimpanan, &amp; Keamanan
              </h2>
              <p>
                Data prospek tidak dipublikasikan ke halaman umum dan tidak
                diperjualbelikan. Penyimpanan dan pengiriman notifikasi hanya
                memanfaatkan infrastruktur server, basis data, dan penyedia
                layanan surat elektronik yang ditetapkan secara internal dengan
                pembatasan akses sesuai peran.
              </p>
              <p>
                Data disimpan selama relevan untuk menindaklanjuti permintaan
                atau kewajiban administrasi yang wajar sebelum dihapus sesuai
                kebijakan retensi perusahaan.
              </p>
            </section>

            <section className="space-y-2 border-t border-[var(--warna-border)] pt-5">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                5. Penyimpanan Lokal &amp; Cookie Fungsional
              </h2>
              <p>
                Halaman publik {situs.domainUtama} saat ini tidak menjalankan
                cookie pelacakan periklanan maupun analitik perilaku pihak
                ketiga. Penyimpanan lokal browser (<code>gmg-theme</code>)
                digunakan semata-mata untuk mengingat pilihan tema tampilan
                terang atau gelap di perangkat pengunjung.
              </p>
            </section>

            <section className="space-y-2 border-t border-[var(--warna-border)] pt-5">
              <h2 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                6. Hak Subjek Data &amp; Kontak Privasi
              </h2>
              <p>
                Pengunjung berhak mengajukan permintaan akses, koreksi, atau
                penghapusan informasi pribadi yang pernah dikirimkan melalui
                situs ini.
              </p>
              {hasVerifiedContact ? (
                <div className="mt-2 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 text-xs">
                  <p className="font-semibold text-[var(--warna-teks-utama)]">
                    Kanal Permintaan Data Resmi:
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {situs.emailResmi && <li>Email: {situs.emailResmi}</li>}
                    {situs.teleponResmi && (
                      <li>Telepon: {situs.teleponResmi}</li>
                    )}
                    {situs.alamatKantorResmi && (
                      <li>Alamat: {situs.alamatKantorResmi}</li>
                    )}
                  </ul>
                </div>
              ) : (
                <p className="text-xs text-[var(--warna-teks-muted)]">
                  Kanal kontak langsung khusus permintaan privasi akan
                  dicantumkan pada bagian ini setelah alamat korespondensi resmi
                  perusahaan ditetapkan.
                </p>
              )}
            </section>
          </article>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/syarat-ketentuan"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Lihat Syarat &amp; Ketentuan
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
