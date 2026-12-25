import { AlertTriangle, ArrowLeft, LogIn, RefreshCw, ShieldAlert } from 'lucide-react';
import { BrandLogo, buttonVariants, Container } from '@/components';
import type { HostRole } from '@/lib/keamanan/admin-host';
import {
  resolveErrorLoginUrl,
  resolveErrorRecoveryTarget,
  type FormattedRouteError,
} from '@/lib/utilitas/error-boundary';

export interface ErrorPageProps {
  formatted: FormattedRouteError;
  requestedPath: string;
  hostname?: string;
  hostRole?: HostRole;
}

const HOST_ROLE_LABELS: Record<HostRole, string> = {
  official: 'Situs Resmi (official.geosales.my.id)',
  sales: 'Portal Sales (geosales.my.id)',
  admin: 'Portal Manajemen (admin.geosales.my.id)',
  developer: 'Portal Developer (dev.geosales.my.id)',
  login: 'Portal Login (login.geosales.my.id)',
  other: 'Aplikasi Geo Mitra Sales',
};

export function ErrorPage({
  formatted,
  requestedPath,
  hostname,
  hostRole = 'other',
}: ErrorPageProps) {
  const recovery =
    formatted.status === 404 ? null : resolveErrorRecoveryTarget(requestedPath);
  const loginTarget = resolveErrorLoginUrl(hostRole, requestedPath);
  const statusDisplay =
    formatted.status !== null ? String(formatted.status) : 'ERROR';
  const showLoginButton =
    formatted.status === 401 || formatted.status === 403;
  const hostDisplay = hostname
    ? `${hostname} (${HOST_ROLE_LABELS[hostRole]})`
    : HOST_ROLE_LABELS[hostRole];
  const homeHref = hostRole === 'login' ? '/' : '/';

  return (
    <div
      data-testid="full-error-page"
      className="flex min-h-dvh w-full flex-col justify-between bg-[var(--warna-latar)] text-[var(--warna-teks-utama)]"
    >
      <header className="rounded-t-none rounded-b-xl border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] lg:rounded-b-none">
        <Container className="flex h-16 items-center justify-between gap-4">
          <a
            href={homeHref}
            className="inline-flex items-center gap-2.5 transition-opacity hover:opacity-90"
          >
            <BrandLogo size="sm" brand="official" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--warna-teks-utama)]">
                Geo Mitra Sales
              </p>
              <p className="truncate text-[11px] text-[var(--warna-teks-muted)]">
                PT Galaksi Mitra Gemilang (GMG)
              </p>
            </div>
          </a>
          <span
            data-testid="error-page-status-label"
            className="shrink-0 font-mono text-xs font-semibold tracking-wider text-[var(--warna-error)]"
          >
            {formatted.statusLabel}
          </span>
        </Container>
      </header>

      <main className="flex flex-1 items-center py-10 sm:py-16">
        <Container narrow>
          <section
            aria-labelledby="error-page-heading"
            className="overflow-hidden rounded-xl border border-[var(--warna-border)] bg-[var(--warna-permukaan)] shadow-[var(--bayangan-kartu)]"
          >
            <div className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/60 px-6 py-6 sm:px-8 sm:py-7">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[var(--warna-error)]/30 bg-[var(--warna-error)]/10 text-[var(--warna-error)]">
                  {formatted.status === 401 || formatted.status === 403 ? (
                    <ShieldAlert className="h-7 w-7" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-7 w-7" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    data-testid="error-page-code"
                    className="font-mono text-2xl font-bold tabular-nums tracking-tight text-[var(--warna-error)] sm:text-3xl"
                  >
                    {statusDisplay}
                  </p>
                  <h1
                    id="error-page-heading"
                    className="mt-1 text-xl font-semibold tracking-tight text-[var(--warna-teks-utama)] sm:text-2xl"
                  >
                    {formatted.title}
                  </h1>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                {formatted.detail}
              </p>
            </div>

            <div className="space-y-5 px-6 py-6 sm:px-8 sm:py-7">
              <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--warna-teks-muted)]">
                  Informasi &amp; Penyebab Error
                </p>
                <p
                  data-testid="error-page-cause"
                  className="mt-2 text-sm leading-relaxed font-medium text-[var(--warna-teks-utama)]"
                >
                  {formatted.cause}
                </p>
                <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--warna-border)] pt-4 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[var(--warna-teks-muted)]">Alamat Diminta</dt>
                    <dd
                      data-testid="error-page-path"
                      className="mt-0.5 truncate font-mono text-[var(--warna-teks-utama)]"
                    >
                      {requestedPath || '/'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--warna-teks-muted)]">Domain / Portal</dt>
                    <dd className="mt-0.5 truncate font-mono text-[var(--warna-teks-utama)]">
                      {hostDisplay}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {showLoginButton && (
                  <a
                    href={loginTarget.href}
                    className={buttonVariants({ variant: 'primary' })}
                  >
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>{loginTarget.label}</span>
                  </a>
                )}

                {!showLoginButton && recovery && (
                  <a
                    href={recovery.href}
                    className={buttonVariants({ variant: 'primary' })}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>{recovery.label}</span>
                  </a>
                )}

                <a
                  href={homeHref}
                  className={buttonVariants({
                    variant:
                      showLoginButton || recovery ? 'outline' : 'primary',
                  })}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Kembali ke Beranda</span>
                </a>

                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Muat Ulang Halaman</span>
                </button>
              </div>
            </div>
          </section>
        </Container>
      </main>

      <footer className="border-t border-[var(--warna-border)] bg-[var(--warna-permukaan)] py-4">
        <Container className="flex flex-col gap-1 text-center text-xs text-[var(--warna-teks-muted)] sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <span>Geo Mitra Sales &copy; 2026 PT Galaksi Mitra Gemilang</span>
          <span className="font-mono">{formatted.statusLabel}</span>
        </Container>
      </footer>
    </div>
  );
}
