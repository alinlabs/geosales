import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { EmptyState } from '@/components/feedback/empty-state';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { Portofolio } from '@/types/domain';

export interface SectionPortofolioLayananProps {
  items: Portofolio[];
  emptyTitle?: string;
  emptyDescription?: string;
  layananSlug?: string;
}

export function SectionPortofolioLayanan({
  items,
  emptyTitle = 'Portofolio Terverifikasi Sedang Diperbarui',
  emptyDescription = 'GMG hanya mempublikasikan ringkasan proyek dan studi kasus yang telah memperoleh izin resmi dari mitra terkait.',
  layananSlug,
}: SectionPortofolioLayananProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={
          <Link
            to={
              layananSlug
                ? `/hubungi-kami?layanan=${layananSlug}`
                : '/hubungi-kami'
            }
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Konsultasikan Kebutuhan Terkait
          </Link>
        }
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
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
              <CardDescription>{item.ringkasanKebutuhan}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                {item.hasilTerverifikasi}
              </p>
            </CardContent>
          </div>
          <CardFooter className="border-t border-[var(--warna-border)] pt-4">
            <Link
              to={`/portofolio/${item.slug}`}
              className="group inline-flex items-center gap-1.5 text-sm font-medium text-[var(--warna-aksen-emas)] hover:underline"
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
  );
}
