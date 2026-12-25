import { useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import type { Route } from './+types/route';
import { ArrowRight } from 'lucide-react';
import { PublicLayout } from '@/components/layout/public-layout';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Container } from '@/components/ui/container';
import { DisclosurePanel, ExpandableText } from '@/components/ui/disclosure';
import { SectionHeading } from '@/components/ui/section-heading';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { getPublicSiteUrl } from '@/config/env.server';
import {
  BLUEPRINT_CATATAN_RISIKO_TENDER,
  BLUEPRINT_COMPANY_PROFILE,
  BLUEPRINT_DIVISIONS,
  BLUEPRINT_KBLI_LIST,
  BLUEPRINT_SINERGI_CROSS_SELLING,
  BLUEPRINT_SKEMA_KOMERSIAL,
} from '@/data/blueprint-catalog';
import { buildPageMeta } from '@/lib/seo/metadata';
import { buildBreadcrumbSchema } from '@/lib/seo/schema';
import { buildConsultationPath } from '@/lib/validasi/layanan-query';
import { getRepository } from '@/services/repository';

type SolusiViewId =
  | 'gmg_technology'
  | 'ruangkarya'
  | 'skema_sinergi'
  | 'legal_kbli';

export function meta({ loaderData }: Route.MetaArgs) {
  const canonicalUrl = loaderData?.siteUrl
    ? `${loaderData.siteUrl}/katalog-solusi`
    : undefined;
  return buildPageMeta({
    title: 'Katalog Solusi 2 Divisi — Geo Mitra Sales | GMG',
    description:
      'Eksplorasi katalog solusi Geo Mitra Sales & GMG: DMS, SMS Hybrid, HRIS, IT Produk (PC All In One & IFP TKDN/OEM), Printing & Toner (baru/bekas), serta Cetakan custom satu pintu.',
    canonicalUrl,
    siteUrl: loaderData?.siteUrl,
    jsonLd: loaderData?.breadcrumbSchema,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const repo = getRepository();
  const siteUrl = getPublicSiteUrl(request.url);
  const situs = await repo.getPengaturanSitus();
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Beranda', url: `${siteUrl}/` },
    { name: 'Solusi & Divisi', url: `${siteUrl}/katalog-solusi` },
  ]);

  return { siteUrl, situs, breadcrumbSchema };
}

export default function KatalogSolusiRoute() {
  const { situs } = useLoaderData<typeof loader>();
  const [activeTab, setActiveTab] = useState<SolusiViewId>('gmg_technology');
  const [techSubFilter, setTechSubFilter] = useState<'semua' | 'hardware' | 'software'>('semua');

  const gmgTech = BLUEPRINT_DIVISIONS[0]!;
  const ruangKarya = BLUEPRINT_DIVISIONS[1]!;

  const visibleTechGroups =
    techSubFilter === 'semua'
      ? gmgTech.kelompok
      : gmgTech.kelompok.filter((k) => k.kategori === techSubFilter);

  return (
    <PublicLayout situs={situs}>
      <section className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-12 sm:py-16">
        <Container>
          <Breadcrumb
            items={[
              { label: 'Beranda', to: '/' },
              { label: 'Solusi & Divisi' },
            ]}
          />

          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <p className="text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                {BLUEPRINT_COMPANY_PROFILE.modelOrganisasi}
              </p>
              <h1 className="mt-2 text-[clamp(1.85rem,3.4vw,2.75rem)] font-semibold leading-[1.15] text-[var(--warna-teks-utama)]">
                Katalog Solusi Terpadu: IT System Integrator &amp; RuangKarya
              </h1>
              <ExpandableText
                className="mt-4 max-w-[65ch]"
                textClassName="text-base leading-relaxed text-[var(--warna-teks-sekunder)]"
                summary="Satu entitas resmi PT Galaksi Mitra Gemilang dengan dua spesialisasi terarah: GMG Technology (DMS, SMS Hybrid, HRIS, IT Produk & Printing & Toner) serta RuangKarya by GMG (sipil, interior, huruf timbul, booth & cetakan custom)."
                text={`${BLUEPRINT_COMPANY_PROFILE.posisiUvpTemplate} Dengan strategi House of Brands, setiap proyek teknologi maupun pekerjaan interior tetap ditopang oleh satu legalitas PT berstatus PKP, rekening perusahaan, dan Faktur Pajak resmi yang sama.`}
                expandLabel="Lihat selengkapnya"
                collapseLabel="Ringkas"
              />
            </div>

            <aside className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-5 lg:col-span-4">
              <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                Model Pengadaan &amp; Arah Eksekusi
              </p>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div>
                  <dt className="text-[var(--warna-teks-muted)]">Target Re-Launching</dt>
                  <dd className="font-semibold text-[var(--warna-teks-utama)]">
                    {BLUEPRINT_COMPANY_PROFILE.targetReLaunching}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--warna-teks-muted)]">Penanggung Jawab Utama</dt>
                  <dd className="font-semibold text-[var(--warna-teks-utama)]">
                    {BLUEPRINT_COMPANY_PROFILE.penanggungJawabUtama}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--warna-teks-muted)]">Fokus Komersial</dt>
                  <dd className="text-[var(--warna-teks-sekunder)]">
                    Pengadaan Jual Putus (PKP), DMS/SMS Hybrid/HRIS, IT Produk (PC AIO &amp; IFP TKDN/OEM), Printing &amp; Toner (Baru/Bekas) &amp; Cetakan Custom
                  </dd>
                </div>
              </dl>
              <div className="mt-4 pt-3 border-t border-[var(--warna-border)]">
                <Link
                  to="/hubungi-kami"
                  className={buttonVariants({ variant: 'primary', size: 'sm', className: 'w-full' })}
                >
                  Ajukan Konsultasi Pengadaan
                </Link>
              </div>
            </aside>
          </div>
        </Container>
      </section>

      <section className="bg-[var(--warna-permukaan)] py-12 sm:py-16">
        <Container>
          <SegmentedTabs
            ariaLabel="Navigasi kategori katalog solusi GMG"
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as SolusiViewId)}
            tabs={[
              {
                id: 'gmg_technology',
                prefix: 'Divisi 01',
                label: 'GMG Technology (IT & Software)',
              },
              {
                id: 'ruangkarya',
                prefix: 'Divisi 02',
                label: 'RuangKarya by GMG (Interior & Signage)',
              },
              {
                id: 'skema_sinergi',
                prefix: 'Komersial',
                label: 'Skema Akuisisi & Cross-Selling',
              },
              {
                id: 'legal_kbli',
                prefix: 'Kepatuhan',
                label: 'OSS RBA (KBLI) & Tender',
              },
            ]}
          >
            {activeTab === 'gmg_technology' && (
              <div className="space-y-6 pt-2">
                <div className="flex flex-col justify-between gap-4 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-5 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                      {gmgTech.subjudul}
                    </p>
                    <h2 className="text-lg font-semibold text-[var(--warna-teks-utama)]">
                      {gmgTech.namaBrand}
                    </h2>
                    <p className="max-w-2xl text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {gmgTech.positioning}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {(['semua', 'hardware', 'software'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setTechSubFilter(mode)}
                        className={
                          techSubFilter === mode
                            ? 'min-h-9 rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] px-3 text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] transition-colors hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] cursor-pointer'
                            : 'min-h-9 rounded-md border border-[var(--warna-border-kuat)] bg-transparent px-3 text-xs font-medium text-[var(--warna-teks-sekunder)] cursor-pointer'
                        }
                      >
                        {mode === 'semua'
                          ? 'Semua Klaster (8)'
                          : mode === 'hardware'
                            ? 'Hardware (4)'
                            : 'DMS, SMS, HRIS & Software (4)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {visibleTechGroups.map((group) => (
                    <Card key={group.id} className="p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="tabular-nums text-xs font-semibold text-[var(--warna-aksen-emas)]">
                            {group.kode} · {group.kategori === 'hardware' ? 'Perangkat Keras' : 'Perangkat Lunak'}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-semibold text-[var(--warna-teks-utama)]">
                          {group.judul}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                          {group.ringkas}
                        </p>

                        <DisclosurePanel
                          className="mt-4 border-t border-[var(--warna-border)] pt-3"
                          expandLabel={`Lihat ${group.items.length} rincian solusi`}
                          collapseLabel="Tutup rincian"
                          hint="Spesifikasi & produk"
                        >
                          <ul className="space-y-3 text-xs">
                            {group.items.map((sub) => (
                              <li
                                key={sub.nama}
                                className="rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] p-3 space-y-1"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-semibold text-[var(--warna-teks-utama)]">
                                    {sub.nama}
                                  </p>
                                  {sub.unggulanProdukGmg && (
                                    <span className="text-[11px] font-semibold text-[var(--warna-aksen-emas)]">
                                      Produk Internal GMG
                                    </span>
                                  )}
                                </div>
                                <p className="text-[var(--warna-teks-sekunder)] leading-relaxed">
                                  {sub.detail}
                                </p>
                                {sub.contohVendor && sub.contohVendor.length > 0 && (
                                  <p className="text-[11px] text-[var(--warna-teks-muted)]">
                                    Dukungan ekosistem: {sub.contohVendor.join(' · ')}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ul>
                        </DisclosurePanel>
                      </div>

                      <div className="mt-4 border-t border-[var(--warna-border)] pt-3">
                        <Link
                          to={buildConsultationPath(
                            group.kategori === 'hardware'
                              ? 'oem-white-label-tkdn'
                              : 'software-ai-automation',
                          )}
                          className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
                        >
                          Konsultasikan {group.judul}
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'ruangkarya' && (
              <div className="space-y-6 pt-2">
                <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-5 space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                    {ruangKarya.subjudul}
                  </p>
                  <h2 className="text-lg font-semibold text-[var(--warna-teks-utama)]">
                    {ruangKarya.namaBrand}
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                    {ruangKarya.positioning}
                  </p>
                  <p className="text-xs text-[var(--warna-teks-muted)]">
                    {ruangKarya.dokumenResmiCatatan}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {ruangKarya.kelompok.map((group) => (
                    <Card key={group.id} className="p-5 flex flex-col justify-between">
                      <div>
                        <span className="tabular-nums text-xs font-semibold text-[var(--warna-aksen-emas)]">
                          {group.kode}
                        </span>
                        <h3 className="mt-1.5 text-base font-semibold text-[var(--warna-teks-utama)]">
                          {group.judul}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                          {group.ringkas}
                        </p>
                        {group.items[0] && (
                          <DisclosurePanel
                            className="mt-4 border-t border-[var(--warna-border)] pt-3"
                            expandLabel="Rincian eksekusi"
                            collapseLabel="Tutup"
                          >
                            <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                              {group.items[0].detail}
                            </p>
                          </DisclosurePanel>
                        )}
                      </div>
                      <div className="mt-4 border-t border-[var(--warna-border)] pt-3">
                        <Link
                          to={buildConsultationPath('sales-marketing')}
                          className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
                        >
                          Minta Survei &amp; Penawaran
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'skema_sinergi' && (
              <div className="space-y-6 pt-2">
                <SectionHeading
                  as="h2"
                  eyebrow="Model Komersial & Sinergi Lintas Divisi"
                  title="Fleksibel dari Pengadaan Jual Putus, Printing & Toner, hingga DMS, SMS Hybrid & HRIS"
                  description="Setiap kebutuhan bisnis dapat menggunakan skema pembelian langsung, implementasi & kustomisasi sistem, opsi TKDN/OEM, maupun sinergi lintas divisi."
                />

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {BLUEPRINT_SKEMA_KOMERSIAL.map((skema) => (
                    <Card key={skema.id} className="p-5 space-y-2.5">
                      <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                        {skema.badge}
                      </p>
                      <h3 className="text-base font-semibold text-[var(--warna-teks-utama)]">
                        {skema.judul}
                      </h3>
                      <ExpandableText
                        textClassName="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]"
                        summary={skema.ringkas}
                        text={`${skema.ringkas} ${skema.detail}`}
                        expandLabel="Lihat detail skema"
                        collapseLabel="Ringkas"
                      />
                      <p className="pt-2 border-t border-[var(--warna-border)] text-[11px] text-[var(--warna-teks-muted)]">
                        Segmen sasaran: {skema.targetSegmen}
                      </p>
                    </Card>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {BLUEPRINT_SINERGI_CROSS_SELLING.map((sin) => (
                    <Card key={sin.id} className="p-5 space-y-3 bg-[var(--warna-latar)]">
                      <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                        Strategi Sinergi Penjualan
                      </p>
                      <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                        {sin.pintuMasuk}
                      </h3>
                      <p className="text-xs text-[var(--warna-teks-sekunder)] leading-relaxed">
                        {sin.peluangLanjutan}
                      </p>
                      <ul className="space-y-1.5 border-t border-[var(--warna-border)] pt-3 text-xs text-[var(--warna-teks-utama)]">
                        {sin.daftarProdukItTerkait.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                              aria-hidden="true"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-[var(--warna-teks-muted)]">
                        {sin.skemaKemitraan}
                      </p>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'legal_kbli' && (
              <div className="space-y-6 pt-2">
                <SectionHeading
                  as="h2"
                  eyebrow="Kepatuhan OSS RBA & Tata Kelola Tender"
                  title="Cakupan KBLI Dua Divisi dalam Satu Badan Hukum PT"
                  description="Secara hukum di Indonesia, satu PT dapat menjalankan unit IT System Integrator dan Interior/Signage selama kode KBLI tercantum pada Akta dan NIB OSS RBA."
                />

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {BLUEPRINT_KBLI_LIST.map((kbli) => (
                    <Card key={kbli.kode} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular-nums text-xs font-semibold text-[var(--warna-aksen-emas)]">
                          KBLI {kbli.kode}
                        </span>
                        <span className="text-[11px] text-[var(--warna-teks-muted)]">
                          {kbli.divisi === 'gmg_technology'
                            ? 'GMG Technology'
                            : 'RuangKarya by GMG'}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--warna-teks-utama)]">
                        {kbli.nama}
                      </h3>
                      <p className="text-xs text-[var(--warna-teks-sekunder)]">
                        {kbli.catatan}
                      </p>
                    </Card>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Card className="p-5 space-y-2 bg-[var(--warna-latar)]">
                    <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                      Pengadaan Swasta / Korporasi B2B (PKP)
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {BLUEPRINT_CATATAN_RISIKO_TENDER.swastaB2B}
                    </p>
                  </Card>

                  <Card className="p-5 space-y-2 bg-[var(--warna-latar)]">
                    <p className="text-xs font-semibold text-[var(--warna-aksen-emas)]">
                      Catatan Proyek Pemerintah / BUMN
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {BLUEPRINT_CATATAN_RISIKO_TENDER.pemerintahBumn}
                    </p>
                  </Card>
                </div>
              </div>
            )}
          </SegmentedTabs>
        </Container>
      </section>
    </PublicLayout>
  );
}
