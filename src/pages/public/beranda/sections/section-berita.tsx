import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Container } from '@/components/ui/container';
import { ExpandableText } from '@/components/ui/disclosure';
import { SectionHeading } from '@/components/ui/section-heading';
import type { Berita } from '@/types/domain';

export interface SectionBeritaProps {
  items: Berita[];
}

export function SectionBerita({ items }: SectionBeritaProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="berita-judul"
      className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] py-8 sm:py-18"
    >
      <Container>
        <div className="flex flex-col justify-between gap-3 sm:gap-6 md:flex-row md:items-end">
          <SectionHeading
            id="berita-judul"
            as="h2"
            eyebrow="Wawasan & Publikasi"
            title="Berita & Informasi Terbaru"
            description="Catatan seputar pengadaan, pemasaran digital, otomasi teknologi, dan pengembangan produk OEM/TKDN."
          />
          <Link
            to="/berita"
            className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] whitespace-nowrap shrink-0 hover:underline"
          >
            Semua Berita
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:mt-8 sm:gap-6 md:grid-cols-3">
          {items.slice(0, 3).map((artikel) => (
            <Card
              key={artikel.id}
              className="flex flex-col justify-between transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-[var(--warna-border-kuat)]"
            >
              <div>
                <CardHeader>
                  <p className="tabular-nums text-xs text-[var(--warna-teks-muted)]">
                    {artikel.kategori}
                    {artikel.tanggalPublikasi
                      ? ` · ${artikel.tanggalPublikasi}`
                      : ''}
                  </p>
                  <CardTitle className="mt-1">
                    <Link
                      to={`/berita/${artikel.slug}`}
                      className="hover:text-[var(--warna-aksen-emas)]"
                    >
                      {artikel.judul}
                    </Link>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-2">
                  <ExpandableText
                    text={artikel.ringkasan}
                    maxChars={95}
                    textClassName="text-sm leading-relaxed text-[var(--warna-teks-sekunder)]"
                  />
                </CardContent>
              </div>
              <CardFooter className="border-t border-[var(--warna-border)] pt-4">
                <Link
                  to={`/berita/${artikel.slug}`}
                  className="group inline-flex items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] hover:underline"
                >
                  Baca Selengkapnya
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
  );
}
