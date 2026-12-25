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
import type { Portofolio } from '@/types/domain';

export interface SectionPortofolioProps {
  items: Portofolio[];
}

export function SectionPortofolio({ items }: SectionPortofolioProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="portofolio-judul"
      className="border-b border-[var(--warna-border)] bg-[var(--warna-latar)] py-8 sm:py-18"
    >
      <Container>
        <div className="flex flex-col justify-between gap-3 sm:gap-6 md:flex-row md:items-end">
          <SectionHeading
            id="portofolio-judul"
            as="h2"
            eyebrow="Portofolio Terverifikasi"
            title="Pengalaman Pekerjaan Pilihan"
            description="Ringkasan proyek yang telah memperoleh izin publikasi resmi."
          />
          <Link
            to="/layanan#portofolio"
            className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] whitespace-nowrap shrink-0 hover:underline"
          >
            Lihat Semua Portofolio
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:mt-8 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, 3).map((item) => (
            <Card
              key={item.id}
              className="flex flex-col justify-between transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-[var(--warna-border-kuat)]"
            >
              <div>
                <CardHeader>
                  <p className="text-xs font-medium text-[var(--warna-aksen-emas)]">
                    {item.kategoriIndustri}
                    {item.periode ? ` · ${item.periode}` : ''}
                  </p>
                  <CardTitle className="mt-1">
                    <Link
                      to={`/portofolio/${item.slug}`}
                      className="hover:text-[var(--warna-aksen-emas)]"
                    >
                      {item.judul}
                    </Link>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-2 space-y-2.5">
                  <ExpandableText
                    text={item.ringkasanKebutuhan}
                    maxChars={100}
                    textClassName="text-sm leading-relaxed text-[var(--warna-teks-sekunder)]"
                  />
                  <p className="border-t border-[var(--warna-border)] pt-2.5 text-xs leading-relaxed text-[var(--warna-teks-muted)]">
                    {item.hasilTerverifikasi}
                  </p>
                </CardContent>
              </div>
              <CardFooter className="border-t border-[var(--warna-border)] pt-4">
                <Link
                  to={`/portofolio/${item.slug}`}
                  className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
                >
                  Lihat Ringkasan Proyek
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
