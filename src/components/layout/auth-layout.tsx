import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { cn } from '@/lib/utilitas/cn';

export interface AuthLayoutProps {
  brandTitle?: string;
  brandHref?: string;
  children: ReactNode;
  maxWidthClassName?: string;
  layoutMode?: 'centered' | 'split';
  showBackLink?: boolean;
}

export function AuthLayout({
  brandTitle = 'Geo Mitra Sales — Portal Internal',
  brandHref = '/',
  children,
  maxWidthClassName,
  layoutMode = 'centered',
  showBackLink = true,
}: AuthLayoutProps) {
  const isSplit = layoutMode === 'split';
  const resolvedMaxWidth =
    maxWidthClassName ?? (isSplit ? 'max-w-[1120px]' : 'max-w-md');

  if (isSplit) {
    return (
      <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-[var(--warna-latar)] text-[var(--warna-teks-utama)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_18%_22%,var(--warna-aksen-emas-halus),transparent_70%)] opacity-60"
        />

        {showBackLink && (
          <header className="relative z-20 mx-auto flex w-full max-w-[1120px] shrink-0 items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-2 sm:px-8 sm:pt-[max(1.5rem,env(safe-area-inset-top))]">
            <Link
              to={brandHref}
              className="inline-flex min-h-10 items-center gap-2 text-xs font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:text-[var(--warna-teks-utama)] whitespace-nowrap shrink-0 sm:min-h-9"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tentang Kami</span>
            </Link>
          </header>
        )}

        <main className="relative z-10 flex flex-1 flex-col items-stretch justify-end px-0 pt-0 pb-0 lg:items-center lg:justify-center lg:px-8 lg:py-10">
          <div className={cn('flex flex-1 flex-col w-full lg:block lg:flex-none', resolvedMaxWidth)}>{children}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--warna-latar)] text-[var(--warna-teks-utama)]">
      <header className="gmg-header-surface z-30 flex min-h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center justify-between rounded-t-none rounded-b-xl border-b border-[var(--warna-header-border)] bg-[var(--warna-header-bg)] px-4 pt-[env(safe-area-inset-top)] text-white sm:min-h-[calc(4rem+env(safe-area-inset-top))] sm:px-8 lg:rounded-b-none">
        <Link
          to={brandHref}
          className="inline-flex items-center gap-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          <BrandLogo size="sm" variant="white" brand="official" />
          <span>{brandTitle}</span>
        </Link>
      </header>

      <main className="gmg-layout-scroll flex flex-1 items-center justify-center overflow-y-auto px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className={cn('w-full', resolvedMaxWidth)}>{children}</div>
      </main>
    </div>
  );
}
