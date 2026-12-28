import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Container } from '@/components/ui/container';

export function SectionCta() {
  return (
    <section aria-labelledby="cta-judul" className="bg-[var(--warna-latar)] py-8 sm:py-20">
      <Container>
        <div className="flex flex-col justify-between gap-5 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-4 shadow-[var(--bayangan-halus)] sm:gap-8 sm:p-10 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2 sm:space-y-3">
            <p className="text-[11px] font-semibold tracking-wider text-[var(--warna-aksen-emas)] sm:text-xs">
              Mulai Diskusi Bisnis
            </p>
            <h2
              id="cta-judul"
              className="text-[clamp(1.18rem,2.5vw,2rem)] font-semibold leading-snug text-[var(--warna-teks-utama)] sm:text-[clamp(1.5rem,2.5vw,2rem)]"
            >
              Siap Mendiskusikan Kebutuhan Pengadaan atau Pengembangan Bisnis
              Perusahaan Anda?
            </h2>
            <p className="text-xs leading-relaxed text-[var(--warna-teks-sekunder)] sm:text-base">
              Sampaikan kebutuhan Anda melalui formulir konsultasi agar tim GMG
              dapat meninjau ruang lingkup yang sesuai secara terarah.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:gap-3">
            <Link
              to="/hubungi-kami"
              className={buttonVariants({
                variant: 'primary',
                size: 'sm',
                className: 'group sm:min-h-12 sm:px-6 sm:py-3 sm:text-base',
              })}
            >
              Konsultasikan Kebutuhan
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 sm:h-4 sm:w-4"
                aria-hidden="true"
              />
            </Link>
            <Link
              to="/layanan"
              className={buttonVariants({
                variant: 'outline',
                size: 'sm',
                className: 'sm:min-h-12 sm:px-6 sm:py-3 sm:text-base',
              })}
            >
              Lihat Layanan
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
