import { type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, Menu } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { resolvePortalHref, type HostRole } from '@/lib/keamanan/admin-host';

export interface AdminLayoutHeaderMainProps {
  title: string;
  subtitle?: string;
  hideSidebar: boolean;
  hideHeaderTitle: boolean;
  isSalesPortal: boolean;
  isOnDeveloperRoute: boolean;
  isCleanSalesHost: boolean;
  hostRole: HostRole;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onBack?: () => void;
  backHref?: string;
  backLabel?: string;
  activeHeaderTabs?: ReactNode;
  rightActionsSlot: ReactNode;
}

export function AdminLayoutHeaderMain({
  title,
  subtitle,
  hideSidebar,
  hideHeaderTitle,
  isSalesPortal,
  isOnDeveloperRoute,
  isCleanSalesHost,
  hostRole,
  drawerOpen,
  onToggleDrawer,
  onBack,
  backHref,
  backLabel,
  activeHeaderTabs,
  rightActionsSlot,
}: AdminLayoutHeaderMainProps) {
  return (
            <div
              className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 sm:gap-3 sm:px-6 sm:py-2.5 ${
                !hideHeaderTitle && activeHeaderTabs ? 'flex-wrap lg:flex-nowrap' : ''
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                {!hideSidebar && !onBack && !backHref && (
                  <button
                    type="button"
                    onClick={onToggleDrawer}
                    aria-expanded={drawerOpen}
                    aria-label={
                      isSalesPortal
                        ? 'Buka menu portal sales'
                        : isOnDeveloperRoute
                          ? 'Buka menu developer'
                          : 'Buka menu manajemen'
                    }
                    title="Buka menu navigasi"
                    data-testid="admin-mobile-menu-toggle"
                    className="relative z-10 inline-flex h-9 w-9 -ml-1 shrink-0 cursor-pointer touch-manipulation select-none items-center justify-center overflow-hidden rounded-md bg-transparent p-0 text-white transition-colors hover:bg-white/15 active:bg-white/20 lg:hidden"
                  >
                    <span
                      className="gmg-logo-menu-logo pointer-events-none absolute inset-0 flex items-center justify-center p-1.5"
                      aria-hidden="true"
                    >
                      <BrandLogo
                        size="xs"
                        variant="white"
                        brand={isSalesPortal ? 'sales' : 'official'}
                        className="h-full w-full"
                      />
                    </span>
                    <span
                      className="gmg-logo-menu-icon pointer-events-none absolute inset-0 flex items-center justify-center"
                      aria-hidden="true"
                    >
                      <Menu className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </button>
                )}
                {onBack ? (
                  <button
                    type="button"
                    onClick={onBack}
                    aria-label={backLabel ?? 'Kembali'}
                    title={backLabel ?? 'Kembali'}
                    data-testid="admin-header-back"
                    className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/45 bg-white/10 p-0 text-white transition-colors hover:bg-white/20 active:bg-white/25"
                  >
                    <ChevronLeft className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
                  </button>
                ) : (
                  backHref && (
                    <Link
                      to={resolvePortalHref(backHref, hostRole)}
                      reloadDocument={isSalesPortal && isCleanSalesHost}
                      aria-label={backLabel ?? 'Kembali'}
                      title={backLabel ?? 'Kembali'}
                      data-testid="admin-header-back"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/45 bg-white/10 p-0 text-white transition-colors hover:bg-white/20 active:bg-white/25"
                    >
                      <ChevronLeft className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
                    </Link>
                  )
                )}

                {hideHeaderTitle ? (
                  <>
                    <h1 data-testid="admin-header-title" className="sr-only">
                      {title}
                    </h1>
                    {activeHeaderTabs && (
                      <div
                        data-testid="admin-header-tabs"
                        className="flex min-w-0 items-center"
                      >
                        {activeHeaderTabs}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="min-w-0 flex-1">
                    <h1
                      data-testid="admin-header-title"
                      className="truncate text-[15px] font-semibold leading-[1.2] text-white sm:text-base"
                    >
                      {title}
                    </h1>
                    {subtitle && (
                      <p
                        data-testid="admin-header-subtitle"
                        className="truncate text-[11px] leading-[1.25] text-white/85 sm:text-xs"
                      >
                        {subtitle}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {!hideHeaderTitle && activeHeaderTabs && (
                <div
                  data-testid="admin-header-tabs"
                  className="order-3 flex w-full shrink-0 items-center lg:order-none lg:w-auto"
                >
                  {activeHeaderTabs}
                </div>
              )}

              <div className="gmg-admin-header-actions flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
                {rightActionsSlot}
              </div>
            </div>
  );
}
