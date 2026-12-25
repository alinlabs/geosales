import { useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { ArrowRight, ChevronDown, ExternalLink, FileDown } from 'lucide-react';
import { EmptyState } from '@/components/feedback/empty-state';
import { PublicLayout } from '@/components/layout/public-layout';
import { Breadcrumb } from '@/components/ui/breadcrumb';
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
import {
  BLUEPRINT_CATATAN_RISIKO_TENDER,
  BLUEPRINT_COMPANY_PROFILE,
  BLUEPRINT_DIVISIONS,
  BLUEPRINT_KBLI_LIST,
} from '@/data/blueprint-catalog';
import { DisclosurePanel, ExpandableText } from '@/components/ui/disclosure';
import { SectionHeading } from '@/components/ui/section-heading';
import { getPublicSiteUrl } from '@/config/env.server';
import { buildPageMeta } from '@/lib/seo/metadata';
import {
  buildBreadcrumbSchema,
  buildOrganizationSchema,
} from '@/lib/seo/schema';
import { cn } from '@/lib/utilitas/cn';
import { extractConcisePreview } from '@/lib/utilitas/ringkasan';
import { sanitizeDocumentUrl } from '@/lib/validasi/safe-url';
import { getRepository } from '@/services/repository';

const KEMITRAAN_SEGMEN = [
  {
    id: 'manufaktur',
    judul: 'Manufaktur & Produsen',
    ringkas: 'Koordinasi OEM/White Label & persiapan dokumen TKDN.',
    deskripsi:
      'Koordinasi penyediaan produk OEM dan White Label serta penyiapan kelengkapan administrasi proses TKDN antara pabrik dan pemilik merek.',
  },
  {
    id: 'distributor',
    judul: 'Distributor & Perdagangan',
    ringkas: 'Penempatan tenaga penjualan & kampanye iklan terukur.',
    deskripsi:
      'Penempatan tenaga penjualan berkompetensi dan pengelolaan kampanye pemasaran digital untuk memperluas cakupan pasar.',
  },
  {
    id: 'umkm-startup',
    judul: 'UMKM & Startup',
    ringkas: 'Website korporasi, aplikasi kustom & kanal iklan digital.',
    deskripsi:
      'Dukungan transformasi digital bertahap melalui pembuatan website, aplikasi web kustom, dan kanal iklan terarah.',
  },
  {
    id: 'korporasi-pemerintah',
    judul: 'Korporasi & Sektor Pemerintahan',
    ringkas: 'Pengadaan sumber daya, teknologi & perangkat kerja sama.',
    deskripsi:
      'Penyediaan solusi pengadaan sumber daya, teknologi, serta pendampingan koordinasi produk perangkat keras sesuai prosedur organisasi.',
  },
];

export function meta({ loaderData }: Route.MetaArgs) {
  const canonicalUrl = loaderData?.siteUrl
    ? `${loaderData.siteUrl}/tentang`
    : undefined;
  return buildPageMeta({
    title: 'Tentang Geo Mitra Sales — PT Galaksi Mitra Gemilang (GMG)',
    description:
      'Kenali Geo Mitra Sales, brand ekosistem sales & manajemen terpadu oleh PT Galaksi Mitra Gemilang sejak 2021 di Jakarta: 2 divisi terpadu, legalitas KBLI resmi, serta layanan PKP terpercaya.',
    canonicalUrl,
    siteUrl: loaderData?.siteUrl,
    jsonLd: [loaderData?.breadcrumbSchema, loaderData?.organizationSchema],
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const [situs, layanan, dokumenLegal] = await Promise.all([
    repo.getPengaturanSitus(),
    repo.listLayananPublik(),
    repo.listDokumenLegalPublik(),
  ]);

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Tentang', url: `${siteUrl}/tentang` },
  ]);

  const organizationSchema = buildOrganizationSchema(situs, siteUrl);

  return {
    siteUrl,
    situs,
    layanan,
    dokumenLegal,
    breadcrumbSchema,
    organizationSchema,
  };
}

export default function TentangRoute() {
  const { situs, layanan, dokumenLegal } = useLoaderData<typeof loader>();

  const [openPillarId, setOpenPillarId] = useState<string | null>(
    layanan[0]?.id ?? null,
  );
  const [expandedSegmenId, setExpandedSegmenId] = useState<string | null>(null);

  return (
    <PublicLayout situs={situs}>
      <section className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-12 sm:py-16">
        <Container>
          <Breadcrumb
            items={[
              { label: 'Beranda', to: '/' },
              { label: 'Tentang' },
            ]}
          />

          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="tabular-nums text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                Berdiri Sejak {situs.tahunBerdiri} · Target Re-Launching{' '}
                {BLUEPRINT_COMPANY_PROFILE.targetReLaunching}
              </p>
              <h1 className="mt-2 text-[clamp(1.875rem,3.6vw,2.75rem)] font-semibold leading-[1.16] text-[var(--warna-teks-utama)]">
                {situs.namaResmi}
              </h1>
              <p className="mt-1 text-sm font-medium text-[var(--warna-teks-muted)]">
                Dikelola oleh {situs.namaPerusahaan ?? 'PT Galaksi Mitra Gemilang'} (GMG)
              </p>

              <ExpandableText
                className="mt-4 max-w-[62ch]"
                textClassName="text-base leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-lg"
                summary={BLUEPRINT_COMPANY_PROFILE.posisiUvpTemplate}
                text={`${BLUEPRINT_COMPANY_PROFILE.posisiUvpTemplate} Dipimpin oleh ${BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama}, GMG menjalankan strategi ${BLUEPRINT_COMPANY_PROFILE.modelOrganisasi}: GMG Technology (DMS, SMS hybrid, HRIS khusus SDM, IT Produk PC All In One & IFP TKDN/OEM, serta Printing & Toner baru/bekas) dan RuangKarya by GMG (sipil, interior, huruf timbul 3D, booth, dan layanan Cetakan custom satu pintu).`}
                expandLabel="Lihat selengkapnya"
                collapseLabel="Ringkas tampilan"
              />

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  to="/katalog-solusi"
                  className={buttonVariants({
                    variant: 'primary',
                    size: 'md',
                    className: 'group',
                  })}
                >
                  Jelajahi 2 Divisi Bisnis
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/hubungi-kami"
                  className={buttonVariants({ variant: 'outline', size: 'md' })}
                >
                  Konsultasikan Kebutuhan
                </Link>
              </div>
            </div>

            <aside
              aria-label="Ringkasan identitas perusahaan"
              className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-6 shadow-[var(--bayangan-halus)] lg:col-span-5"
            >
              <p className="text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                Identitas &amp; Tata Kelola Re-Launching
              </p>
              <dl className="mt-4 divide-y divide-[var(--warna-border)] text-sm">
                <div className="py-3 first:pt-0">
                  <dt className="text-xs text-[var(--warna-teks-muted)]">
                    Nama Entitas &amp; Tahun Pendirian
                  </dt>
                  <dd className="tabular-nums mt-1 font-semibold text-[var(--warna-teks-utama)]">
                    {situs.namaResmi} ({situs.namaSingkat}) · {situs.tahunBerdiri}
                  </dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-[var(--warna-teks-muted)]">
                    Penanggung Jawab Utama
                  </dt>
                  <dd className="mt-1 font-semibold text-[var(--warna-teks-utama)]">
                    {BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama}
                  </dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-[var(--warna-teks-muted)]">
                    Target Tanggal Re-Launching
                  </dt>
                  <dd className="mt-1 font-semibold text-[var(--warna-aksen-emas)]">
                    {BLUEPRINT_COMPANY_PROFILE.targetReLaunching}
                  </dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs text-[var(--warna-teks-muted)]">
                    Arsitektur Unit (House of Brands)
                  </dt>
                  <dd className="mt-1 break-words text-xs font-medium text-[var(--warna-teks-sekunder)]">
                    {BLUEPRINT_DIVISIONS.map((d) => d.namaBrand).join(' · ')}
                  </dd>
                </div>
                <div className="pt-3">
                  <dt className="text-xs text-[var(--warna-teks-muted)]">
                    Rencana Kanal Email &amp; Lokasi Operasional
                  </dt>
                  <dd className="mt-1 break-words text-xs text-[var(--warna-teks-sekunder)]">
                    {BLUEPRINT_COMPANY_PROFILE.rencanaKanalEmail.join(' · ')} —{' '}
                    {BLUEPRINT_COMPANY_PROFILE.catatanAlamatOperasional}
                  </dd>
                </div>
              </dl>
            </aside>
          </div>

          <DisclosurePanel
            className="mt-8 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-5"
            expandLabel="Kepatuhan KBLI OSS RBA & Tender PKP"
            collapseLabel="Tutup Rincian Kepatuhan"
            hint="4 KBLI IT & 3 KBLI Interior/Signage"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                  Pemetaan KBLI OSS RBA dalam 1 PT
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-[var(--warna-teks-sekunder)]">
                  {BLUEPRINT_KBLI_LIST.map((item) => (
                    <li key={item.kode}>
                      <span className="tabular-nums font-semibold text-[var(--warna-teks-utama)]">
                        {item.kode}
                      </span>{' '}
                      — {item.nama}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-3 text-xs text-[var(--warna-teks-sekunder)]">
                <div>
                  <p className="font-semibold text-[var(--warna-teks-utama)]">
                    Keunggulan Vendor PKP untuk Swasta / B2B
                  </p>
                  <p className="mt-1 leading-relaxed">
                    {BLUEPRINT_CATATAN_RISIKO_TENDER.swastaB2B}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[var(--warna-teks-utama)]">
                    Catatan Tender Pemerintah / BUMN
                  </p>
                  <p className="mt-1 leading-relaxed">
                    {BLUEPRINT_CATATAN_RISIKO_TENDER.pemerintahBumn}
                  </p>
                </div>
              </div>
            </div>
          </DisclosurePanel>
        </Container>
      </section>

      <section
        aria-labelledby="sejarah-arah-judul"
        className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] py-14 sm:py-18"
      >
        <Container>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SectionHeading
                id="sejarah-arah-judul"
                as="h2"
                eyebrow="Perjalanan & Arah Bisnis"
                title="Tiga Fokus Layanan Saling Melengkapi"
                description="Klik tiap pilar di samping untuk melihat fokus solusi dan tautan rinciannya."
              />
            </div>

            <div className="space-y-3 lg:col-span-7">
              {layanan.map((item) => {
                const isOpen = openPillarId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 sm:p-5 transition-colors hover:border-[var(--warna-border-kuat)]"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setOpenPillarId((prev) =>
                          prev === item.id ? null : item.id,
                        )
                      }
                      className="flex w-full items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <span className="text-base font-semibold text-[var(--warna-teks-utama)]">
                        <span className="tabular-nums mr-2 text-xs font-semibold text-[var(--warna-aksen-emas)]">
                          {String(item.urutan).padStart(2, '0')}
                        </span>
                        {item.nama}
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)] transition-transform duration-150',
                          isOpen && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </button>

                    {!isOpen && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--warna-teks-muted)]">
                        {extractConcisePreview(item.ringkasan, 95).preview}
                      </p>
                    )}

                    {isOpen && (
                      <div className="gmg-panel-reveal mt-3 border-t border-[var(--warna-border)] pt-3 space-y-2.5">
                        <p className="text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                          {item.ringkasan}
                        </p>
                        <Link
                          to={`/layanan/${item.slug}`}
                          className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
                        >
                          Lihat rincian {item.nama}
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Container>
      </section>

      <section
        aria-labelledby="kemitraan-judul"
        className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-14 sm:py-18"
      >
        <Container>
          <SectionHeading
            id="kemitraan-judul"
            as="h2"
            eyebrow="Kemitraan Lintas Industri"
            title="Cakupan Segmen Kerja Sama"
            description="Kolaborasi lintas industri dari manufaktur hingga pemasaran. Nama atau logo mitra hanya dipublikasikan apabila terdapat persetujuan resmi."
          />

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {KEMITRAAN_SEGMEN.map((segmen) => {
              const isOpen = expandedSegmenId === segmen.id;
              return (
                <div
                  key={segmen.id}
                  className="flex flex-col justify-between rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-5 transition-colors hover:border-[var(--warna-border-kuat)]"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                      {segmen.judul}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {segmen.ringkas}
                    </p>
                    {isOpen && (
                      <p className="gmg-panel-reveal mt-2.5 border-t border-[var(--warna-border)] pt-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                        {segmen.deskripsi}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedSegmenId((prev) =>
                        prev === segmen.id ? null : segmen.id,
                      )
                    }
                    className="mt-3 inline-flex min-h-8 items-center gap-1 self-start text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
                  >
                    <span>
                      {isOpen ? 'Tutup rincian' : 'Lihat selengkapnya'}
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 transition-transform duration-150',
                        isOpen && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      <section
        id="legalitas"
        aria-labelledby="legalitas-judul"
        className="scroll-mt-24 bg-[var(--warna-permukaan)] py-14 sm:py-18"
      >
        <Container>
          <SectionHeading
            id="legalitas-judul"
            as="h2"
            eyebrow="Tata Kelola & Keterbukaan"
            title="Dokumen & Legalitas Publik"
            description="Hanya dokumen dan nomor referensi yang telah mendapat persetujuan manajemen untuk dipublikasikan yang ditampilkan pada bagian ini."
          />

          <div className="mt-8">
            {dokumenLegal.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {dokumenLegal.map((doc) => {
                  const previewUrl = sanitizeDocumentUrl(doc.urlPreview);
                  const unduhUrl = sanitizeDocumentUrl(doc.urlUnduh);
                  return (
                    <Card key={doc.id}>
                      <CardHeader>
                        <p className="text-xs font-medium text-[var(--warna-aksen-emas)]">
                          {doc.jenisDokumen}
                          {doc.tanggalTerbit ? ` · ${doc.tanggalTerbit}` : ''}
                        </p>
                        <CardTitle>{doc.judul}</CardTitle>
                        <CardDescription>{doc.ringkasan}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-1 text-xs text-[var(--warna-teks-sekunder)]">
                        {doc.nomorReferensiPublik && (
                          <p className="tabular-nums">
                            Nomor Referensi: {doc.nomorReferensiPublik}
                          </p>
                        )}
                        {doc.penerbit && <p>Penerbit: {doc.penerbit}</p>}
                      </CardContent>
                      {(previewUrl || unduhUrl) && (
                        <CardFooter className="flex flex-wrap gap-3 border-t border-[var(--warna-border)] pt-4">
                          {previewUrl && (
                            <a
                              href={previewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={buttonVariants({
                                variant: 'outline',
                                size: 'sm',
                              })}
                            >
                              Pratinjau Dokumen
                              <ExternalLink
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </a>
                          )}
                          {unduhUrl && (
                            <a
                              href={unduhUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              className={buttonVariants({
                                variant: 'ghost',
                                size: 'sm',
                              })}
                            >
                              Unduh File
                              <FileDown
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </a>
                          )}
                        </CardFooter>
                      )}
                    </Card>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="Daftar dokumen legalitas publik belum ditayangkan"
                description="Untuk melindungi keamanan data perusahaan, dokumen internal sensitif tidak ditampilkan secara otomatis. Dokumen resmi yang disetujui untuk akses publik akan dicantumkan di sini setelah verifikasi manajemen."
                action={
                  <div className="flex flex-wrap justify-center gap-3">
                    <Link
                      to="/kebijakan-privasi"
                      className={buttonVariants({
                        variant: 'outline',
                        size: 'sm',
                      })}
                    >
                      Kebijakan Privasi
                    </Link>
                    <Link
                      to="/syarat-ketentuan"
                      className={buttonVariants({
                        variant: 'ghost',
                        size: 'sm',
                      })}
                    >
                      Syarat &amp; Ketentuan
                    </Link>
                  </div>
                }
              />
            )}
          </div>
        </Container>
      </section>
    </PublicLayout>
  );
}
