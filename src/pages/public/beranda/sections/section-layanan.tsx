import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, ChevronDown } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Container } from '@/components/ui/container';
import { SectionHeading } from '@/components/ui/section-heading';
import { cn } from '@/lib/utilitas/cn';
import { extractConcisePreview } from '@/lib/utilitas/ringkasan';
import type { Layanan } from '@/types/domain';

export interface SectionLayananProps {
  layanan: Layanan[];
}

export function SectionLayanan({ layanan }: SectionLayananProps) {
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);

  return (
    <section
      id="layanan"
      aria-labelledby="layanan-judul"
      className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-8 sm:py-18"
    >
      <Container>
        <div className="flex flex-col justify-between gap-3 sm:gap-6 md:flex-row md:items-end">
          <SectionHeading
            id="layanan-judul"
            as="h2"
            eyebrow="Tiga Pilar Layanan"
            title="Ringkas, Terstruktur, dan Siap Disesuaikan"
            description="Pilih pilar yang relevan atau buka rincian kapabilitas spesifik pada masing-masing kartu."
          />
          <Link
            to="/layanan"
            className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] whitespace-nowrap shrink-0 hover:underline"
          >
            Eksplorasi Semua Layanan
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:mt-9 sm:gap-6 lg:grid-cols-3">
          {layanan.map((item) => {
            const isOpen = expandedSlug === item.slug;
            const ringkasanSingkat = extractConcisePreview(
              item.ringkasan,
              108,
            ).preview;

            return (
              <Card
                key={item.id}
                className="flex flex-col justify-between transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-[var(--warna-border-kuat)]"
              >
                <div>
                  <CardHeader>
                    <p className="tabular-nums text-xs font-semibold tracking-wider text-[var(--warna-aksen-emas)]">
                      Pilar {String(item.urutan).padStart(2, '0')}
                    </p>
                    <CardTitle className="mt-1">{item.nama}</CardTitle>
                    <CardDescription>
                      {isOpen ? item.ringkasan : ringkasanSingkat}
                    </CardDescription>
                  </CardHeader>

                  <CardContent>
                    {item.fiturSpesifik && item.fiturSpesifik.length > 0 ? (
                      <ul className="space-y-2.5 border-t border-[var(--warna-border)] pt-4">
                        {item.fiturSpesifik.map((fitur) => (
                          <li key={fitur.judul} className="space-y-1">
                            <p className="flex items-start gap-2 text-sm font-medium text-[var(--warna-teks-utama)]">
                              <span
                                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                                aria-hidden="true"
                              />
                              <span>{fitur.judul}</span>
                            </p>
                            {!isOpen && fitur.saluran && fitur.saluran.length > 0 && (
                              <p className="pl-3.5 text-[11px] text-[var(--warna-teks-muted)]">
                                {fitur.saluran.join(' · ')}
                              </p>
                            )}
                            {isOpen && (
                              <div className="gmg-panel-reveal pl-3.5 space-y-1">
                                <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                                  {fitur.deskripsi}
                                </p>
                                {fitur.saluran && fitur.saluran.length > 0 && (
                                  <p className="text-[11px] font-medium text-[var(--warna-aksen-emas)]">
                                    {fitur.saluran.join(' · ')}
                                  </p>
                                )}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <ul className="space-y-2 border-t border-[var(--warna-border)] pt-4 text-sm text-[var(--warna-teks-sekunder)]">
                        {item.cakupan.map((poin) => (
                          <li key={poin} className="flex items-start gap-2.5">
                            <span
                              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[var(--warna-aksen-emas)]"
                              aria-hidden="true"
                            />
                            <span>{poin}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {isOpen && item.catatanLingkup && (
                      <p className="gmg-panel-reveal mt-4 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                        {item.catatanLingkup}
                      </p>
                    )}

                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpandedSlug((prev) =>
                          prev === item.slug ? null : item.slug,
                        )
                      }
                      className="mt-4 inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-[var(--warna-teks-utama)] hover:text-[var(--warna-aksen-emas)] cursor-pointer"
                    >
                      <span>
                        {isOpen ? 'Tutup rincian fitur' : 'Lihat selengkapnya'}
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-3.5 w-3.5 text-[var(--warna-aksen-emas)] transition-transform duration-150',
                          isOpen && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  </CardContent>
                </div>

                <CardFooter className="border-t border-[var(--warna-border)] pt-4">
                  <Link
                    to={`/layanan/${item.slug}`}
                    className="group inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] hover:underline"
                  >
                    Pelajari {item.nama}
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
