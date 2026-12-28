import { Link } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';

export interface PaginationProps {
  basePath: string;
  page: number;
  totalPages: number;
  searchParams?: Record<string, string | undefined>;
}

export function buildPaginationHref(
  basePath: string,
  targetPage: number,
  searchParams?: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  if (searchParams) {
    for (const [key, value] of Object.entries(searchParams)) {
      if (value && value.trim()) {
        params.set(key, value.trim());
      }
    }
  }
  if (targetPage > 1) {
    params.set('page', String(targetPage));
  }
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function Pagination({
  basePath,
  page,
  totalPages,
  searchParams,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, idx) => idx + 1);

  return (
    <nav
      aria-label="Navigasi halaman berita"
      className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--warna-border)] pt-6"
    >
      <p className="tabular-nums text-xs text-[var(--warna-teks-muted)]">
        Halaman {page} dari {totalPages}
      </p>

      <ol className="flex flex-wrap items-center gap-1.5">
        <li>
          {page > 1 ? (
            <Link
              to={buildPaginationHref(basePath, page - 1, searchParams)}
              rel="prev"
              className="inline-flex h-9 items-center gap-1 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3 text-xs font-medium text-[var(--warna-teks-utama)] hover:bg-[var(--warna-permukaan-sekunder)]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Sebelumnya
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex h-9 items-center gap-1 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] px-3 text-xs font-medium text-[var(--warna-teks-muted)] opacity-60"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Sebelumnya
            </span>
          )}
        </li>

        {pages.map((pageNumber) => {
          const isCurrent = pageNumber === page;
          return (
            <li key={pageNumber}>
              <Link
                to={buildPaginationHref(basePath, pageNumber, searchParams)}
                aria-current={isCurrent ? 'page' : undefined}
                aria-label={`Halaman ${pageNumber}`}
                className={cn(
                  'inline-flex h-9 min-w-[36px] items-center justify-center rounded-md border px-3 tabular-nums text-xs font-medium transition-colors',
                  isCurrent
                    ? 'border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-[var(--warna-aksen-emas-teks-atas)] font-semibold'
                    : 'border-[var(--warna-border-kuat)] bg-transparent text-[var(--warna-teks-sekunder)]',
                )}
              >
                {pageNumber}
              </Link>
            </li>
          );
        })}

        <li>
          {page < totalPages ? (
            <Link
              to={buildPaginationHref(basePath, page + 1, searchParams)}
              rel="next"
              className="inline-flex h-9 items-center gap-1 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3 text-xs font-medium text-[var(--warna-teks-utama)] hover:bg-[var(--warna-permukaan-sekunder)]"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex h-9 items-center gap-1 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] px-3 text-xs font-medium text-[var(--warna-teks-muted)] opacity-60"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
        </li>
      </ol>
    </nav>
  );
}
