import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { EmptyState } from '@/components/feedback/empty-state';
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
import { Pagination } from '@/components/ui/pagination';
import { SectionHeading } from '@/components/ui/section-heading';
import { cn } from '@/lib/utilitas/cn';
import {
  formatTanggalIndonesia,
  hitungMenitBaca,
} from '@/lib/utilitas/tanggal';
import type { PaginatedResult } from '@/services/repository';
import type { Berita, TaksonomiBerita } from '@/types/domain';

export interface BeritaListViewProps {
  basePath: string;
  taksonomi: TaksonomiBerita;
  pagination: PaginatedResult<Berita>;
  activeKategori?: string;
  activeTag?: string;
  isDevPreview?: boolean;
}

function buildFilterHref(
  basePath: string,
  params: { kategori?: string; tag?: string },
): string {
  const qs = new URLSearchParams();
  if (params.kategori) qs.set('kategori', params.kategori);
  if (params.tag) qs.set('tag', params.tag);
  const query = qs.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function BeritaListView({
  basePath,
  taksonomi,
  pagination,
  activeKategori,
  activeTag,
  isDevPreview = false,
}: BeritaListViewProps) {
  const hasFilter = Boolean(activeKategori || activeTag);
  const tagMap = new Map(taksonomi.tags.map((item) => [item.slug, item.nama]));

  return (
    <section className="bg-[var(--warna-latar)] py-14 sm:py-18">
      <Container>
        <Breadcrumb
          items={[
            { label: 'Beranda', to: '/' },
            { label: isDevPreview ? 'Pratinjau Seed Berita (Dev)' : 'Berita & Wawasan' },
          ]}
        />

        {isDevPreview && (
          <div
            role="note"
            className="mb-8 rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-sekunder)] p-4 text-xs leading-relaxed text-[var(--warna-teks-utama)]"
          >
            <p className="font-semibold">
              Mode Pratinjau Seed Internal (`noindex, nofollow`)
            </p>
            <p className="mt-1 text-[var(--warna-teks-sekunder)]">
              Halaman ini hanya tersedia pada mode pengembangan untuk menguji
              filter kategori, filter tag, pagination, detail artikel, schema
              BlogPosting, serta redirect slug lama. Produksi{' '}
              <code>/berita</code> tetap membaca sumber data resmi tanpa artikel
              contoh ini.
            </p>
          </div>
        )}

        <SectionHeading
          as="h1"
          eyebrow="Publikasi & Wawasan Terverifikasi"
          title="Berita & Wawasan Industri"
          description="Artikel informasional seputar penyediaan tenaga sales, pemasaran digital, pengembangan perangkat lunak & otomasi AI, serta fasilitasi OEM/TKDN yang melewati tinjauan sumber primer."
        />

        <div className="mt-8 space-y-4 rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] p-5">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[var(--warna-teks-muted)]">
              Filter Kategori
            </p>
            <nav
              aria-label="Filter kategori berita"
              className="mt-2.5 flex flex-wrap gap-2"
            >
              <Link
                to={buildFilterHref(basePath, { tag: activeTag })}
                aria-current={!activeKategori ? 'true' : undefined}
                className={cn(
                  'inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                  !activeKategori
                    ? 'border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-[var(--warna-aksen-emas-teks-atas)]'
                    : 'border-[var(--warna-border-kuat)] bg-transparent text-[var(--warna-teks-sekunder)]',
                )}
              >
                Semua Topik
              </Link>
              {taksonomi.kategori.map((kat) => {
                const isSelected = activeKategori === kat.slug;
                return (
                  <Link
                    key={kat.slug}
                    to={buildFilterHref(basePath, {
                      kategori: kat.slug,
                      tag: activeTag,
                    })}
                    aria-current={isSelected ? 'true' : undefined}
                    className={cn(
                      'inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                      isSelected
                        ? 'border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-[var(--warna-aksen-emas-teks-atas)]'
                        : 'border-[var(--warna-border-kuat)] bg-transparent text-[var(--warna-teks-sekunder)]',
                    )}
                  >
                    {kat.nama}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-[var(--warna-border)] pt-3.5">
            <p className="text-xs font-semibold tracking-wider text-[var(--warna-teks-muted)]">
              Topik Spesifik (Tag)
            </p>
            <nav
              aria-label="Filter tag berita"
              className="mt-2 flex flex-wrap items-center gap-2"
            >
              {taksonomi.tags.map((tagItem) => {
                const isSelected = activeTag === tagItem.slug;
                return (
                  <Link
                    key={tagItem.slug}
                    to={buildFilterHref(basePath, {
                      kategori: activeKategori,
                      tag: isSelected ? undefined : tagItem.slug,
                    })}
                    aria-current={isSelected ? 'true' : undefined}
                    className={cn(
                      'inline-flex items-center rounded-md border px-2.5 py-1 text-xs transition-colors',
                      isSelected
                        ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-permukaan-sekunder)] font-semibold text-[var(--warna-teks-utama)]'
                        : 'border-[var(--warna-border)] text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                    )}
                  >
                    #{tagItem.nama}
                  </Link>
                );
              })}
              {hasFilter && (
                <Link
                  to={basePath}
                  className="ml-1 text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline"
                >
                  Reset Filter
                </Link>
              )}
            </nav>
          </div>
        </div>

        <div className="mt-10">
          {pagination.items.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {pagination.items.map((artikel) => {
                  const formattedPublished = formatTanggalIndonesia(
                    artikel.tanggalPublikasi,
                  );
                  const readingMinutes = hitungMenitBaca(artikel.isi);
                  return (
                    <Card
                      key={artikel.id}
                      className="flex flex-col justify-between"
                    >
                      <CardHeader>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--warna-teks-muted)]">
                          <span className="font-semibold text-[var(--warna-aksen-emas)]">
                            {artikel.kategori}
                          </span>
                          {formattedPublished && (
                            <>
                              <span aria-hidden="true">·</span>
                              <time dateTime={artikel.tanggalPublikasi ?? undefined}>
                                {formattedPublished}
                              </time>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{readingMinutes} mnt baca</span>
                        </div>
                        <CardTitle className="mt-2 leading-snug">
                          <Link
                            to={`${basePath}/${artikel.slug}`}
                            className="hover:text-[var(--warna-aksen-emas)] hover:underline"
                          >
                            {artikel.judul}
                          </Link>
                        </CardTitle>
                        <CardDescription className="mt-2">
                          {artikel.ringkasan}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="pt-0">
                        {artikel.tags.length > 0 && (
                          <p className="text-xs text-[var(--warna-teks-muted)]">
                            {artikel.tags
                              .map((slug) => `#${tagMap.get(slug) ?? slug}`)
                              .join(' · ')}
                          </p>
                        )}
                      </CardContent>

                      <CardFooter className="flex items-center justify-between border-t border-[var(--warna-border)] pt-4">
                        <span className="text-xs text-[var(--warna-teks-sekunder)]">
                          {artikel.penulis}
                        </span>
                        <Link
                          to={`${basePath}/${artikel.slug}`}
                          className="group inline-flex items-center gap-1 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline"
                        >
                          Baca artikel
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

              <Pagination
                basePath={basePath}
                page={pagination.page}
                totalPages={pagination.totalPages}
                searchParams={{
                  kategori: activeKategori,
                  tag: activeTag,
                }}
              />
            </>
          ) : (
            <EmptyState
              title={
                hasFilter
                  ? 'Tidak ada artikel pada kombinasi filter ini'
                  : 'Belum ada publikasi berita yang diterbitkan'
              }
              description={
                hasFilter
                  ? 'Silakan ubah pilihan kategori atau topik agar melihat publikasi lain yang tersedia.'
                  : 'Artikel resmi perusahaan dan wawasan industri terverifikasi akan ditayangkan setelah melewati proses fact-check serta persetujuan editor.'
              }
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  {hasFilter ? (
                    <Link
                      to={basePath}
                      className={buttonVariants({ variant: 'primary', size: 'sm' })}
                    >
                      Lihat Semua Berita
                    </Link>
                  ) : (
                    <Link
                      to="/layanan"
                      className={buttonVariants({ variant: 'primary', size: 'sm' })}
                    >
                      Jelajahi 3 Pilar Layanan
                    </Link>
                  )}
                  <Link
                    to="/"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Kembali ke Beranda
                  </Link>
                </div>
              }
            />
          )}
        </div>
      </Container>
    </section>
  );
}
