import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Home,
  LogIn,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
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
  official: 'Situs Resmi (/)',
  sales: 'Portal Sales (/sales)',
  admin: 'Portal Manajemen (/admin)',
  developer: 'Portal Developer (/developer)',
  login: 'Portal Login (/auth)',
  other: 'Aplikasi Geo Mitra Sales',
};

const HOST_HEADER_SLOGANS: Record<HostRole, string> = {
  official: 'All In One Sales Solution',
  sales: 'Portal Sales Lapangan',
  admin: 'Portal Manajemen Mitra',
  developer: 'Portal Developer Internal',
  login: 'Portal Autentikasi Terpusat',
  other: 'All In One Sales Solution',
};

const PUBLIC_NAV_LINKS = [
  { label: 'Beranda', href: '/' },
  { label: 'Solusi', href: '/katalog-solusi' },
  { label: 'Layanan', href: '/layanan' },
  { label: 'Berita', href: '/berita' },
  { label: 'Tentang', href: '/tentang' },
] as const;

export function ErrorPage({
  formatted,
  requestedPath,
  hostname,
  hostRole = 'other',
}: ErrorPageProps) {
  const [copied, setCopied] = useState(false);

  const cleanPath = (requestedPath ?? '').trim().toLowerCase();
  const effectiveRole: HostRole =
    cleanPath === '/developer' || cleanPath.startsWith('/developer/')
      ? 'developer'
      : cleanPath === '/sales' || cleanPath.startsWith('/sales/')
        ? 'sales'
        : cleanPath === '/admin' || cleanPath.startsWith('/admin/')
          ? 'admin'
          : cleanPath === '/auth' || cleanPath.startsWith('/auth/') || cleanPath === '/login'
            ? 'login'
            : hostRole;

  const recovery =
    formatted.status === 404 ? null : resolveErrorRecoveryTarget(requestedPath);
  const loginTarget = resolveErrorLoginUrl(effectiveRole, requestedPath);
  const statusDisplay =
    formatted.status !== null ? String(formatted.status) : 'ERROR';
  const showLoginButton =
    formatted.status === 401 || formatted.status === 403;
  const hostDisplay = hostname
    ? `${hostname} (${HOST_ROLE_LABELS[effectiveRole]})`
    : HOST_ROLE_LABELS[effectiveRole];
  const isPortalHost =
    effectiveRole === 'sales' ||
    effectiveRole === 'admin' ||
    effectiveRole === 'developer' ||
    effectiveRole === 'login';
  const logoBrand = effectiveRole === 'sales' ? 'sales' : 'official';
  const headerSlogan = HOST_HEADER_SLOGANS[effectiveRole];
  const homeHref = '/';

  async function handleCopyDetails() {
    const lines = [
      `Status: ${formatted.statusLabel}`,
      `Judul: ${formatted.title}`,
      `Penyebab: ${formatted.cause}`,
      `Alamat Diminta: ${requestedPath || '/'}`,
      `Domain / Portal: ${hostDisplay}`,
    ];
    if (formatted.suggestion) {
      lines.push(`Saran: ${formatted.suggestion}`);
    }
    const text = lines.join('\n');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
        return;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore copy failure in restricted contexts
    }
  }

  return (
    <div
      data-testid="full-error-page"
      className="fixed inset-0 z-50 flex h-screen w-full flex-col overflow-hidden bg-[var(--warna-latar)] text-[var(--warna-teks-utama)] supports-[height:100dvh]:h-dvh"
    >
      <header className="gmg-header-surface relative z-30 h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 rounded-t-none rounded-b-xl border-b border-[var(--warna-header-border)] bg-[var(--warna-header-bg)] pt-[env(safe-area-inset-top)] text-[var(--warna-header-teks)] shadow-[var(--bayangan-halus)] sm:h-[calc(4rem+env(safe-area-inset-top))] lg:rounded-b-none">
        <Container className="h-full">
          <div className="flex h-full items-center justify-between gap-3 lg:gap-8">
            <a
              href={homeHref}
              aria-label={`Geo Mitra Sales — ${headerSlogan}`}
              className="inline-flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-95"
            >
              <BrandLogo
                size="sm"
                variant="white"
                brand={logoBrand}
                className="shrink-0 sm:h-8 sm:w-8 lg:h-9 lg:w-9"
              />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[15px] font-bold leading-[1.15] tracking-tight text-white sm:text-base">
                  Geo Mitra Sales
                </span>
                <span className="truncate text-[11px] font-normal leading-[1.25] text-white/85">
                  {headerSlogan}
                </span>
              </span>
            </a>

            <div className="flex shrink-0 items-center gap-4 lg:gap-6 xl:gap-8">
              {!isPortalHost && (
                <nav
                  aria-label="Navigasi utama"
                  className="hidden items-center gap-5 lg:flex xl:gap-7"
                >
                  {PUBLIC_NAV_LINKS.map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      className="shrink-0 whitespace-nowrap border-b-2 border-transparent py-1 text-sm font-medium text-white/85 transition-colors hover:border-white/70 hover:text-white"
                    >
                      {item.label}
                    </a>
                  ))}
                </nav>
              )}

              {!isPortalHost ? (
                <a
                  href="/hubungi-kami"
                  className={buttonVariants({
                    variant: 'primary',
                    size: 'sm',
                    className:
                      'hidden border-white bg-white text-[var(--warna-header-bg)] hover:border-white/90 hover:bg-white/90 lg:inline-flex',
                  })}
                >
                  Konsultasi
                </a>
              ) : (
                <a
                  href={homeHref}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-white/45 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20 active:bg-white/25"
                >
                  <Home className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Beranda</span>
                </a>
              )}

              <span
                data-testid="error-page-status-label"
                className="hidden shrink-0 font-mono text-xs font-semibold tracking-wider text-white/90 sm:inline-block"
              >
                {formatted.statusLabel}
              </span>
            </div>
          </div>
        </Container>
      </header>

      <div className="gmg-layout-scroll flex-1 overflow-y-auto overflow-x-hidden">
        <div className="flex min-h-full flex-col justify-between">
          <main
            id="konten-utama"
            className="flex flex-1 items-center py-6 sm:py-10"
          >
            <Container narrow>
              <section
                aria-labelledby="error-page-heading"
                className="overflow-hidden rounded-xl border border-[var(--warna-border)] bg-[var(--warna-permukaan)] shadow-[var(--bayangan-kartu)]"
              >
                <div className="border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)]/60 px-5 py-5 sm:px-8 sm:py-6">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--warna-error)]/30 bg-[var(--warna-error)]/10 text-[var(--warna-error)] sm:h-14 sm:w-14">
                      {formatted.status === 401 || formatted.status === 403 ? (
                        <ShieldAlert className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                        <p
                          data-testid="error-page-code"
                          className="font-mono text-2xl font-bold tabular-nums tracking-tight text-[var(--warna-error)] sm:text-3xl"
                        >
                          {statusDisplay}
                        </p>
                        <span className="font-mono text-[11px] font-semibold tracking-wider text-[var(--warna-teks-muted)]">
                          {formatted.statusLabel}
                        </span>
                      </div>
                      <h1
                        id="error-page-heading"
                        className="mt-1 text-lg font-semibold tracking-tight text-[var(--warna-teks-utama)] sm:text-2xl"
                      >
                        {formatted.title}
                      </h1>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
                    {formatted.detail}
                  </p>
                </div>

                <div className="space-y-4 px-5 py-5 sm:space-y-5 sm:px-8 sm:py-6">
                  <div className="rounded-lg border border-[var(--warna-border)] bg-[var(--warna-latar)] p-4 sm:p-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--warna-teks-muted)]">
                      Informasi &amp; Penyebab Error
                    </p>
                    <p
                      data-testid="error-page-cause"
                      className="mt-2 break-words text-sm leading-relaxed font-medium text-[var(--warna-teks-utama)]"
                    >
                      {formatted.cause}
                    </p>

                    {formatted.suggestion && (
                      <p className="mt-3 border-t border-[var(--warna-border)] pt-3 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                        <span className="font-semibold text-[var(--warna-teks-utama)]">
                          Saran Penanganan:{' '}
                        </span>
                        {formatted.suggestion}
                      </p>
                    )}

                    <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--warna-border)] pt-4 text-xs sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-[var(--warna-teks-muted)]">Alamat Diminta</dt>
                        <dd
                          data-testid="error-page-path"
                          title={requestedPath || '/'}
                          className="mt-0.5 break-all font-mono text-[var(--warna-teks-utama)]"
                        >
                          {requestedPath || '/'}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[var(--warna-teks-muted)]">Domain / Portal</dt>
                        <dd
                          title={hostDisplay}
                          className="mt-0.5 break-words font-mono text-[var(--warna-teks-utama)]"
                        >
                          {hostDisplay}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                    {showLoginButton && (
                      <a
                        href={loginTarget.href}
                        className={buttonVariants({ variant: 'primary', size: 'sm' })}
                      >
                        <LogIn className="h-4 w-4" aria-hidden="true" />
                        <span>{loginTarget.label}</span>
                      </a>
                    )}

                    {!showLoginButton && recovery && (
                      <a
                        href={recovery.href}
                        className={buttonVariants({ variant: 'primary', size: 'sm' })}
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
                        size: 'sm',
                      })}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Kembali ke Beranda</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>Muat Ulang</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyDetails()}
                      data-testid="error-page-copy-btn"
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-[var(--warna-sukses)]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{copied ? 'Detail Tersalin' : 'Salin Detail'}</span>
                    </button>
                  </div>
                </div>
              </section>
            </Container>
          </main>

          <footer className="shrink-0 border-t border-[var(--warna-border)] bg-[var(--warna-permukaan)] py-4">
            <Container className="flex flex-col gap-1 text-center text-xs text-[var(--warna-teks-muted)] sm:flex-row sm:items-center sm:justify-between sm:text-left">
              <span>Geo Mitra Sales &copy; 2026 PT Galaksi Mitra Gemilang</span>
              <span className="font-mono">{formatted.statusLabel}</span>
            </Container>
          </footer>
        </div>
      </div>
    </div>
  );
}
