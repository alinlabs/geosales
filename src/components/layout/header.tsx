import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigation, useRouteLoaderData } from 'react-router';
import {
  Briefcase,
  ChevronLeft,
  Home,
  Info,
  Layers,
  LogIn,
  Menu,
  MessageSquare,
  Moon,
  Newspaper,
  Sun,
} from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { PlatformInstallLogo } from '@/components/shared/platform-install-logo';
import {
  InstallAppGuideModal,
  usePWAInstall,
} from '@/components/shared/pwa-provider';
import { useTheme } from '@/components/shared/theme-provider';
import { buttonVariants } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import {
  Sidebar,
  type SidebarIconProps,
  type SidebarNavGroup,
} from './sidebar';
import type { HostRole } from '@/lib/keamanan/admin-host';
import { cn } from '@/lib/utilitas/cn';

export interface NavItem {
  label: string;
  to: string;
}

export const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: 'Beranda', to: '/' },
  { label: 'Solusi', to: '/katalog-solusi' },
  { label: 'Layanan', to: '/layanan' },
  { label: 'Berita', to: '/berita' },
  { label: 'Tentang', to: '/tentang' },
];

export const DEFAULT_OFFICIAL_SLOGAN = 'All In One Sales Solution';

export interface HeaderProps {
  brandShort?: string;
  brandName?: string;
  slogan?: string;
  navItems?: NavItem[];
  ctaLabel?: string;
  ctaTo?: string;
  backHref?: string;
  backLabel?: string;
  mobileTitle?: string;
}

function resolveNavIcon(to: string) {
  if (to === '/') return Home;
  if (to.startsWith('/katalog-solusi')) return Layers;
  if (to.startsWith('/layanan')) return Briefcase;
  if (to.startsWith('/berita')) return Newspaper;
  if (to.startsWith('/tentang')) return Info;
  if (to.startsWith('/hubungi-kami')) return MessageSquare;
  return Layers;
}

export function Header({
  brandName = 'Geo Mitra Sales',
  slogan = DEFAULT_OFFICIAL_SLOGAN,
  navItems = PUBLIC_NAV_ITEMS,
  ctaLabel = 'Konsultasi',
  ctaTo = '/hubungi-kami',
  backHref,
  backLabel = 'Kembali',
  mobileTitle,
}: HeaderProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const { pathname } = useLocation();
  const navigation = useNavigation();
  const activePathname = navigation.location?.pathname ?? pathname;
  const rootData = useRouteLoaderData<{ hostRole?: HostRole }>('root');
  const hostRole = rootData?.hostRole;
  const {
    isStandalone: pwaIsStandalone,
    isAppInstallable,
    shouldShowInstallFor,
    platform: pwaPlatform,
    install: installPwa,
  } = usePWAInstall();
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const showOfficialInstall =
    !pwaIsStandalone && shouldShowInstallFor('public');

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  function isActivePath(target: string): boolean {
    if (target === '/') return activePathname === '/';
    return activePathname === target || activePathname.startsWith(`${target}/`);
  }

  const handleInstallAppClick = useCallback(() => {
    if (isAppInstallable('public')) {
      void installPwa('public');
      return;
    }
    setInstallGuideOpen(true);
  }, [installPwa, isAppInstallable]);

  const InstallLogoIcon = useCallback(
    ({ className, 'aria-hidden': ariaHidden }: SidebarIconProps) => (
      <PlatformInstallLogo
        platform={pwaPlatform}
        className={className}
        aria-hidden={ariaHidden}
      />
    ),
    [pwaPlatform],
  );

  const sidebarGroups: SidebarNavGroup[] = [
    {
      title: 'Navigasi',
      items: [
        ...navItems.map((item) => ({
          label: item.label,
          href: item.to,
          icon: resolveNavIcon(item.to),
          exact: item.to === '/',
        })),
        {
          label: 'Hubungi Kami',
          href: ctaTo,
          icon: MessageSquare,
          exact: true,
        },
      ],
    },
    ...(showOfficialInstall
      ? [
          {
            title: 'Akses Lebih Cepat',
            items: [
              {
                label: 'Install Aplikasi',
                href: '#install-app',
                icon: InstallLogoIcon,
                onClick: handleInstallAppClick,
                testId: 'official-sidebar-install-app-btn',
              },
            ],
          },
        ]
      : []),
  ];

  const sidebarFooter = (
    <div className="shrink-0">
      <div className="px-3.5 pt-2 pb-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
          aria-pressed={isDark}
          data-testid="official-sidebar-theme-toggle"
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[13px] font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] sm:min-h-10 sm:text-xs"
        >
          <span className="flex items-center gap-2.5">
            {isDark ? (
              <Sun
                className="h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]"
                aria-hidden="true"
              />
            ) : (
              <Moon
                className="h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]"
                aria-hidden="true"
              />
            )}
            <span>{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
          </span>
          <span className="text-[11px] text-[var(--warna-teks-muted)]">
            {isDark ? 'Gelap' : 'Terang'}
          </span>
        </button>
      </div>

      <div className="border-t border-[var(--warna-border)] px-3.5 py-3">
        {hostRole === 'official' ? (
          <a
            href="https://login.geosales.my.id"
            onClick={() => setSidebarOpen(false)}
            data-testid="official-sidebar-login-link"
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[var(--warna-header-bg)] px-3 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 sm:min-h-10 sm:text-xs"
          >
            <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Masuk Portal</span>
          </a>
        ) : (
          <Link
            to="/auth"
            onClick={() => setSidebarOpen(false)}
            data-testid="official-sidebar-login-link"
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[var(--warna-header-bg)] px-3 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 sm:min-h-10 sm:text-xs"
          >
            <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Masuk Portal</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      <InstallAppGuideModal
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        appKey="public"
      />

      <Sidebar
        mobileOnly
        groups={sidebarGroups}
        footer={sidebarFooter}
        mobileOpen={sidebarOpen}
        onMobileClose={handleCloseSidebar}
        mobileTitle={brandName}
        mobileHeaderClassName="pt-[env(safe-area-inset-top)] h-[calc(3.5rem+env(safe-area-inset-top))] sm:h-[calc(4rem+env(safe-area-inset-top))]"
        mobileHeader={
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <BrandLogo
              size="sm"
              variant="white"
              brand="official"
              className="shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold leading-[1.15] text-white">
                {brandName}
              </p>
              <p className="truncate text-[10.5px] font-medium leading-[1.2] text-white/85">
                {slogan}
              </p>
            </div>
          </div>
        }
        ariaLabel="Navigasi situs resmi Geo Mitra Sales"
      />

      <header className="gmg-header-surface relative z-30 h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 rounded-t-none rounded-b-xl border-b border-[var(--warna-header-border)] bg-[var(--warna-header-bg)] pt-[env(safe-area-inset-top)] text-[var(--warna-header-teks)] shadow-[var(--bayangan-halus)] sm:h-[calc(4rem+env(safe-area-inset-top))] lg:rounded-b-none">
        <a
          href="#konten-utama"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--warna-header-bg)]"
        >
          Lewati ke konten utama
        </a>
        <Container className="h-full">
          <div className="flex h-full items-center justify-between gap-2.5 lg:gap-8">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3 lg:flex-none">
              {backHref ? (
                <>
                  <Link
                    to={backHref}
                    aria-label={backLabel}
                    title={backLabel}
                    data-testid="public-header-back"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/45 bg-white/10 p-0 text-white transition-colors hover:bg-white/20 active:bg-white/25 lg:hidden"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </Link>
                  {mobileTitle && (
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-[1.2] text-white lg:hidden">
                      {mobileTitle}
                    </span>
                  )}
                  <Link
                    to="/"
                    aria-label={`${brandName} — ${slogan}`}
                    className="hidden min-w-0 items-center gap-2.5 transition-opacity hover:opacity-95 lg:inline-flex"
                  >
                    <BrandLogo
                      size="sm"
                      variant="white"
                      brand="official"
                      className="shrink-0 sm:h-8 sm:w-8 lg:h-9 lg:w-9"
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[15px] font-bold leading-[1.15] tracking-tight text-white sm:text-base">
                        {brandName}
                      </span>
                      <span className="truncate text-[11px] font-normal leading-[1.25] text-white/85">
                        {slogan}
                      </span>
                    </span>
                  </Link>
                </>
              ) : (
                <>
                  {/* Tombol menu hamburger statis di kiri logo khusus halaman official mobile */}
                  <button
                    type="button"
                    onClick={() => setSidebarOpen((prev) => !prev)}
                    aria-expanded={sidebarOpen}
                    aria-label="Buka menu navigasi"
                    title="Buka menu navigasi"
                    data-testid="mobile-menu-toggle"
                    className="relative z-10 inline-flex h-9 w-9 -ml-1 shrink-0 cursor-pointer touch-manipulation select-none items-center justify-center rounded-md bg-transparent p-0 text-white transition-colors hover:bg-white/15 active:bg-white/20 lg:hidden"
                  >
                    <Menu className="h-5 w-5" aria-hidden="true" />
                  </button>

                  <Link
                    to="/"
                    aria-label={`${brandName} — ${slogan}`}
                    className="inline-flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-95"
                  >
                    <BrandLogo
                      size="sm"
                      variant="white"
                      brand="official"
                      className="shrink-0 sm:h-8 sm:w-8 lg:h-9 lg:w-9"
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[15px] font-bold leading-[1.15] tracking-tight text-white sm:text-base">
                        {brandName}
                      </span>
                      <span className="truncate text-[11px] font-normal leading-[1.25] text-white/85">
                        {slogan}
                      </span>
                    </span>
                  </Link>
                </>
              )}
            </div>

            <div className="hidden shrink-0 items-center gap-6 lg:flex xl:gap-8">
              <nav
                aria-label="Navigasi utama"
                className="flex items-center gap-5 xl:gap-7"
              >
                {navItems.map((item) => {
                  const active = isActivePath(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'border-b-2 py-1 text-sm whitespace-nowrap shrink-0 transition-colors',
                        active
                          ? 'border-white font-semibold text-white'
                          : 'border-transparent font-medium text-white/85 hover:border-white/70 hover:text-white',
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              <Link
                to={ctaTo}
                className={buttonVariants({
                  variant: 'primary',
                  size: 'sm',
                  className:
                    'border-white bg-white text-[var(--warna-header-bg)] hover:border-white/90 hover:bg-white/90',
                })}
              >
                {ctaLabel}
              </Link>
            </div>
          </div>
        </Container>
      </header>
    </>
  );
}
