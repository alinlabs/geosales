import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import { ExpandableText } from '@/components/ui/disclosure';
import { cn } from '@/lib/utilitas/cn';
import { extractConcisePreview } from '@/lib/utilitas/ringkasan';
import { buildConsultationPath } from '@/lib/validasi/layanan-query';
import type { Layanan, PengaturanSitus } from '@/types/domain';

export interface SectionHeroProps {
  situs: PengaturanSitus;
  layanan: Layanan[];
}

export function SectionHero({ situs, layanan }: SectionHeroProps) {
  const [activeSlug, setActiveSlug] = useState<string>(
    layanan[0]?.slug ?? 'sales-marketing',
  );

  const activeLayanan =
    layanan.find((item) => item.slug === activeSlug) ?? layanan[0];

  return (
    <section
      aria-labelledby="hero-judul"
      className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-6 sm:py-16 lg:py-20"
    >
      <Container>
        <div className="grid grid-cols-1 items-start gap-5 sm:gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <p className="tabular-nums text-[11px] font-semibold tracking-wide text-[var(--warna-teks-utama)] sm:text-xs">
              {situs.namaResmi} · oleh {situs.namaPerusahaan ?? 'PT Galaksi Mitra Gemilang'} · Sejak {situs.tahunBerdiri}
            </p>
            <h1
              id="hero-judul"
              className="mt-2 max-w-[26ch] text-[clamp(1.55rem,4.6vw,3.125rem)] font-bold leading-[1.15] tracking-[-0.02em] sm:mt-3.5 sm:text-[clamp(2.1rem,3.9vw,3.125rem)] sm:leading-[1.12]"
            >
              <span className="block text-[var(--warna-aksen-emas)]">
                Ekosistem Sales Lapangan,
              </span>
              <span className="block text-[var(--warna-teks-utama)]">
                Manajemen &amp; Solusi Bisnis Terpadu
              </span>
            </h1>

            <ExpandableText
              className="mt-2.5 max-w-[60ch] sm:mt-4"
              textClassName="text-xs leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-lg"
              summary="Geo Mitra Sales oleh PT Galaksi Mitra Gemilang (GMG) menghadirkan sistem sales lapangan & manajemen terpadu bersama DMS, SMS Hybrid, HRIS, IT Produk (PC AIO & IFP TKDN/OEM), Cetakan custom, serta Printing & Toner."
              text="Geo Mitra Sales adalah brand platform dari PT Galaksi Mitra Gemilang (GMG) yang mengintegrasikan tim sales lapangan, kontrol manajemen, dan seluruh lini solusi GMG: sistem internal web custom (DMS), penjualan direct sales & marketing hybrid (SMS), HRIS khusus SDM, pengadaan PC All In One & Interactive Flat Panel (TKDN/OEM), layanan percetakan custom satu pintu, hingga mesin printing baru maupun bekas beserta toner."
              expandLabel="Lihat selengkapnya"
              collapseLabel="Ringkas tampilan"
            />

            <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-7 sm:gap-3.5">
              <Link
                to="/hubungi-kami"
                className={buttonVariants({
                  variant: 'primary',
                  size: 'sm',
                  className: 'group sm:min-h-11 sm:px-5 sm:py-2.5 sm:text-sm',
                })}
              >
                Konsultasikan Kebutuhan
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 sm:h-4 sm:w-4"
                  aria-hidden="true"
                />
              </Link>
              <Link
                to="/katalog-solusi"
                className={buttonVariants({
                  variant: 'outline',
                  size: 'sm',
                  className: 'sm:min-h-11 sm:px-5 sm:py-2.5 sm:text-sm',
                })}
              >
                Katalog 2 Divisi
              </Link>
            </div>
          </div>

          <aside
            aria-label="Eksplorasi cepat pilar layanan GMG"
            className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-3.5 shadow-[var(--bayangan-halus)] sm:p-6 lg:col-span-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--warna-border)] pb-2.5 sm:gap-2 sm:pb-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-[var(--warna-aksen-emas)] sm:text-xs">
                Eksplorasi Fokus Solusi
              </p>
              <p className="tabular-nums text-[10px] font-medium text-[var(--warna-teks-muted)] sm:text-[11px]">
                Sejak {situs.tahunBerdiri} · Nasional &amp; Internasional
              </p>
            </div>

            {layanan.length > 0 && activeLayanan && (
              <>
                <div
                  role="tablist"
                  aria-label="Pilih pilar solusi GMG"
                  className="mt-3 grid grid-cols-3 gap-1 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] p-1 sm:mt-4 sm:gap-1.5"
                >
                  {layanan.map((item) => {
                    const selected = item.slug === activeLayanan.slug;
                    const shortTitle =
                      item.slug === 'sales-marketing'
                        ? 'Sales & Mkt'
                        : item.slug === 'software-ai-automation'
                          ? 'Software & AI'
                          : 'OEM & TKDN';
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-controls={`hero-panel-${item.slug}`}
                        onClick={() => setActiveSlug(item.slug)}
                        className={cn(
                          'flex min-h-9 min-w-0 flex-col items-start justify-center rounded px-2 py-1.5 text-left transition-[background-color,color,box-shadow] duration-150 sm:px-2.5 cursor-pointer',
                          selected
                            ? 'bg-[var(--warna-permukaan)] text-[var(--warna-teks-utama)] shadow-[var(--bayangan-halus)]'
                            : 'text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                        )}
                      >
                        <span
                          className={cn(
                            'tabular-nums text-[10px] font-semibold',
                            selected
                              ? 'text-[var(--warna-aksen-emas)]'
                              : 'text-[var(--warna-teks-muted)]',
                          )}
                        >
                          {String(item.urutan).padStart(2, '0')}
                        </span>
                        <span className="truncate max-w-full text-[11px] font-semibold leading-tight sm:text-xs">
                          {shortTitle}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div
                  key={activeLayanan.slug}
                  id={`hero-panel-${activeLayanan.slug}`}
                  role="tabpanel"
                  className="gmg-panel-reveal mt-3 space-y-3 sm:mt-4 sm:space-y-4"
                >
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--warna-teks-utama)] sm:text-base">
                      {activeLayanan.nama}
                    </h2>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-xs">
                      {extractConcisePreview(activeLayanan.ringkasan, 125).preview}
                    </p>
                  </div>

                  {activeLayanan.fiturSpesifik &&
                    activeLayanan.fiturSpesifik.length > 0 && (
                      <ul className="space-y-1.5 border-t border-[var(--warna-border)] pt-2.5 sm:space-y-2.5 sm:pt-3">
                        {activeLayanan.fiturSpesifik.map((fitur) => (
                          <li
                            key={fitur.judul}
                            className="flex flex-col gap-0.5 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-3"
                          >
                            <span className="flex items-start gap-2 font-medium text-[var(--warna-teks-utama)]">
                              <span
                                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                                aria-hidden="true"
                              />
                              <span>{fitur.judul}</span>
                            </span>
                            {fitur.saluran && fitur.saluran.length > 0 && (
                              <span className="pl-3.5 text-[11px] text-[var(--warna-teks-muted)] sm:pl-0 sm:text-right">
                                {fitur.saluran.slice(0, 2).join(' · ')}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                  {activeLayanan.catatanLingkup && (
                    <p className="rounded border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] px-3 py-2 text-[11px] leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {activeLayanan.catatanLingkup}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--warna-border)] pt-3.5">
                    <Link
                      to={`/layanan/${activeLayanan.slug}`}
                      className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
                    >
                      Detail {activeLayanan.nama}
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                    <Link
                      to={buildConsultationPath(activeLayanan.slug)}
                      className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                    >
                      Konsultasikan
                    </Link>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      </Container>
    </section>
  );
}
