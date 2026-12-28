import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigation, useRouteLoaderData } from 'react-router';
import { ChevronDown } from 'lucide-react';
import {
  normalizePortalPathForMatch,
  type HostRole,
} from '@/lib/keamanan/admin-host';
import { cn } from '@/lib/utilitas/cn';

const sidebarScrollPositions = new Map<string, number>();

export interface SidebarIconProps {
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

export interface SidebarNavChildItem {
  label: string;
  href: string;
  exact?: boolean;
  active?: boolean;
  badge?: string | number;
  reloadDocument?: boolean;
}

export interface SidebarNavItem {
  label: string;
  href: string;
  icon?: ComponentType<SidebarIconProps>;
  exact?: boolean;
  active?: boolean;
  badge?: string | number;
  onClick?: () => void;
  testId?: string;
  reloadDocument?: boolean;
  children?: SidebarNavChildItem[];
}

export interface SidebarNavGroup {
  title?: string;
  items: SidebarNavItem[];
}

export interface SidebarProps {
  groups: SidebarNavGroup[];
  header?: ReactNode;
  footer?: ReactNode;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  mobileTitle?: string;
  mobileHeader?: ReactNode;
  mobileHeaderClassName?: string;
  ariaLabel?: string;
  widthClassName?: string;
  activeHref?: string;
  mobileOnly?: boolean;
  className?: string;
}

function matchSidebarHref(
  currentPath: string,
  currentSearch: string,
  href: string,
  exact?: boolean,
): boolean {
  const [targetPath = '', targetQuery = ''] = href.split('?');
  const normalizedCurrent = currentPath.replace(/\/+$/, '') || '/';
  const normalizedTarget = targetPath.replace(/\/+$/, '') || '/';

  if (targetQuery) {
    if (normalizedCurrent !== normalizedTarget) return false;
    const currentParams = new URLSearchParams(currentSearch);
    const targetParams = new URLSearchParams(targetQuery);
    for (const [key, val] of targetParams.entries()) {
      if (currentParams.get(key) !== val) return false;
    }
    return true;
  }

  if (exact) return normalizedCurrent === normalizedTarget;
  return (
    normalizedCurrent === normalizedTarget ||
    normalizedCurrent.startsWith(`${normalizedTarget}/`)
  );
}

export function Sidebar({
  groups,
  header,
  footer,
  mobileOpen = false,
  onMobileClose,
  mobileTitle = 'Menu Navigasi',
  mobileHeader,
  mobileHeaderClassName = 'pt-[env(safe-area-inset-top)] h-[calc(3.5rem+env(safe-area-inset-top))] sm:h-[calc(4rem+env(safe-area-inset-top))]',
  ariaLabel = 'Navigasi Sidebar',
  widthClassName = 'w-64',
  activeHref,
  mobileOnly = false,
  className,
}: SidebarProps) {
  const location = useLocation();
  const navigation = useNavigation();
  const hostRole = useRouteLoaderData<{ hostRole?: HostRole }>('root')?.hostRole;
  const rawCurrentPath =
    activeHref ?? navigation.location?.pathname ?? location.pathname;
  const currentPath = normalizePortalPathForMatch(rawCurrentPath, hostRole);
  const currentSearch = activeHref
    ? ''
    : (navigation.location?.search ?? location.search);
  const desktopNavRef = useRef<HTMLElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const desktopScrollKey = `desktop:${ariaLabel}`;
  const mobileScrollKey = `mobile:${ariaLabel}`;
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const isChildActive = (child: SidebarNavChildItem) => {
    if (typeof child.active === 'boolean') return child.active;
    return matchSidebarHref(
      currentPath,
      currentSearch,
      normalizePortalPathForMatch(child.href.split('?')[0] ?? child.href, hostRole) +
        (child.href.includes('?') ? `?${child.href.split('?')[1]}` : ''),
      child.exact,
    );
  };

  const isItemActive = (item: SidebarNavItem) => {
    if (item.children && item.children.length > 0) {
      return false;
    }
    if (typeof item.active === 'boolean') return item.active;
    return matchSidebarHref(
      currentPath,
      currentSearch,
      normalizePortalPathForMatch(item.href.split('?')[0] ?? item.href, hostRole) +
        (item.href.includes('?') ? `?${item.href.split('?')[1]}` : ''),
      item.exact,
    );
  };

  const hasActiveChild = (item: SidebarNavItem) =>
    Boolean(item.children?.some((child) => isChildActive(child)));

  // Auto-expand dropdown saat salah satu sub-menu aktif
  useEffect(() => {
    const nextPatch: Record<string, boolean> = {};
    let changed = false;
    for (const group of groups) {
      for (const item of group.items) {
        if (item.children && item.children.length > 0 && hasActiveChild(item)) {
          if (!expandedGroups[item.href]) {
            nextPatch[item.href] = true;
            changed = true;
          }
        }
      }
    }
    if (changed) {
      setExpandedGroups((prev) => ({ ...prev, ...nextPatch }));
    }
  }, [currentPath, currentSearch, groups]);

  // Pertahankan posisi scroll sidebar persis di tempatnya setiap kali navigasi diklik / rute berubah
  useLayoutEffect(() => {
    const saved = sidebarScrollPositions.get(desktopScrollKey);
    if (desktopNavRef.current && typeof saved === 'number') {
      desktopNavRef.current.scrollTop = saved;
    }
  }, [currentPath, desktopScrollKey]);

  useLayoutEffect(() => {
    if (!mobileOpen) return;
    const saved = sidebarScrollPositions.get(mobileScrollKey);
    if (mobileNavRef.current && typeof saved === 'number') {
      mobileNavRef.current.scrollTop = saved;
    }
  }, [mobileOpen, mobileScrollKey]);

  const onMobileCloseRef = useRef(onMobileClose);
  const prevMobilePathRef = useRef(currentPath);

  useEffect(() => {
    onMobileCloseRef.current = onMobileClose;
  }, [onMobileClose]);

  useEffect(() => {
    if (prevMobilePathRef.current !== currentPath) {
      prevMobilePathRef.current = currentPath;
      if (mobileOpen) {
        onMobileCloseRef.current?.();
      }
    }
  }, [currentPath, mobileOpen]);

  useEffect(() => {
    const rootEl = document.documentElement;
    if (!mobileOpen) {
      rootEl.classList.remove('gmg-mobile-sidebar-open');
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    rootEl.classList.add('gmg-mobile-sidebar-open');

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onMobileCloseRef.current?.();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      rootEl.classList.remove('gmg-mobile-sidebar-open');
    };
  }, [mobileOpen]);

  const toggleExpanded = (key: string, currentOpen: boolean) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [key]: !currentOpen,
    }));
  };

  const renderNavContent = (
    navRef: RefObject<HTMLElement | null>,
    scrollKey: string,
    isMobile: boolean,
  ) => (
    <nav
      ref={navRef}
      aria-label={ariaLabel}
      data-testid={isMobile ? 'sidebar-nav-mobile' : 'sidebar-nav-desktop'}
      onScroll={(event) => {
        sidebarScrollPositions.set(scrollKey, event.currentTarget.scrollTop);
      }}
      className="gmg-layout-scroll flex-1 space-y-5 overflow-y-auto px-3 py-4 [overflow-anchor:none]"
    >
      {groups.map((group, groupIdx) => {
        if (group.items.length === 0) return null;
        return (
          <div key={group.title || `ungrouped-${groupIdx}`} className="space-y-0.5">
            {group.title ? (
              <p className="px-3 pb-1 text-[10px] font-light uppercase tracking-[0.09em] text-[var(--warna-teks-muted)]">
                {group.title}
              </p>
            ) : null}
            {group.items.map((item) => {
              const Icon = item.icon;
              const hasChildren = Boolean(item.children && item.children.length > 0);

              if (hasChildren && item.children) {
                const childActive = hasActiveChild(item);
                const isOpen = expandedGroups[item.href] ?? childActive;

                return (
                  <div key={item.href} className="space-y-0.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      data-testid={`sidebar-dropdown-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                      onClick={() => toggleExpanded(item.href, isOpen)}
                      className={cn(
                        'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors lg:min-h-9 lg:py-1.5',
                        childActive
                          ? 'font-medium text-[var(--warna-teks-utama)]'
                          : 'font-medium text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {Icon && (
                          <Icon
                            className="h-4 w-4 shrink-0 text-[var(--warna-teks-muted)]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{item.label}</span>
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 text-[var(--warna-teks-muted)] transition-transform duration-150',
                          isOpen && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </button>

                    {isOpen && (
                      <div className="relative space-y-0.5">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 bottom-4 left-[19.5px] w-px bg-[var(--warna-border)]"
                        />
                        {item.children.map((child) => {
                          const subActive = isChildActive(child);
                          return (
                            <Link
                              key={child.href}
                              to={child.href}
                              reloadDocument={child.reloadDocument}
                              aria-current={subActive ? 'page' : undefined}
                              onClick={() => {
                                if (navRef.current) {
                                  sidebarScrollPositions.set(
                                    scrollKey,
                                    navRef.current.scrollTop,
                                  );
                                }
                                onMobileClose?.();
                              }}
                              className={cn(
                                'relative flex min-h-10 items-center justify-between gap-2 px-3 py-1.5 text-[13.5px] transition-colors lg:min-h-8 lg:py-1 lg:text-[13px]',
                                subActive
                                  ? 'font-semibold text-[var(--warna-aksen-emas)]'
                                  : 'font-normal text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span
                                  aria-hidden="true"
                                  className="relative z-10 flex h-4 w-4 shrink-0 items-center justify-center"
                                >
                                  <span
                                    className={cn(
                                      'h-1.5 w-1.5 rounded-full ring-2 ring-[var(--warna-permukaan)] transition-colors',
                                      subActive
                                        ? 'bg-[var(--warna-aksen-emas)]'
                                        : 'bg-[var(--warna-teks-muted)]',
                                    )}
                                  />
                                </span>
                                <span className="truncate">{child.label}</span>
                              </span>
                              {child.badge !== undefined && (
                                <span className="shrink-0 text-[11px] font-medium tabular-nums text-[var(--warna-teks-muted)]">
                                  {child.badge}
                                </span>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              const active = !item.onClick && isItemActive(item);

              if (item.onClick) {
                return (
                  <button
                    key={item.href}
                    type="button"
                    data-testid={item.testId}
                    onClick={() => {
                      if (navRef.current) {
                        sidebarScrollPositions.set(scrollKey, navRef.current.scrollTop);
                      }
                      onMobileClose?.();
                      item.onClick?.();
                    }}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium text-[var(--warna-teks-sekunder)] transition-colors hover:text-[var(--warna-teks-utama)] lg:min-h-9 lg:py-1.5"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {Icon && (
                        <Icon
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[var(--warna-teks-muted)]">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              }

              return (
                <Link
                  key={item.href}
                  data-testid={item.testId}
                  to={item.href}
                  reloadDocument={item.reloadDocument}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    if (navRef.current) {
                      sidebarScrollPositions.set(scrollKey, navRef.current.scrollTop);
                    }
                    onMobileClose?.();
                  }}
                  className={cn(
                    'flex min-h-11 items-center justify-between gap-2 px-3 py-2 text-sm transition-colors lg:min-h-9 lg:py-1.5',
                    active
                      ? 'font-semibold text-[var(--warna-aksen-emas)]'
                      : 'font-medium text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {Icon && (
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          active
                            ? 'text-[var(--warna-aksen-emas)]'
                            : 'text-[var(--warna-teks-muted)]',
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={cn(
                        'shrink-0 text-[11px] font-semibold tabular-nums',
                        active
                          ? 'text-[var(--warna-aksen-emas)]'
                          : 'text-[var(--warna-teks-muted)]',
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {!mobileOnly && (
        <aside
          className={cn(
            'hidden h-full shrink-0 flex-col border-r border-[var(--warna-border)] bg-[var(--warna-permukaan)] lg:flex',
            widthClassName,
            className,
          )}
        >
          {header}
          {renderNavContent(desktopNavRef, desktopScrollKey, false)}
          {footer}
        </aside>
      )}

      {mobileOpen &&
        onMobileClose &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="sidebar-mobile-drawer"
            className="pointer-events-auto fixed top-0 right-0 bottom-0 left-0 z-[1250] flex h-screen w-full overflow-hidden supports-[height:100dvh]:h-dvh lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={mobileTitle}
          >
            <div
              className="absolute inset-0 bg-[var(--backdrop-overlay)]"
              onClick={() => onMobileCloseRef.current?.()}
              aria-hidden="true"
            />
            <div
              data-testid="sidebar-mobile-panel"
              className="relative z-10 flex h-full min-h-0 w-[280px] max-w-[84vw] flex-col overflow-hidden border-r border-[var(--warna-border)] bg-[var(--warna-permukaan)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] shadow-xl"
            >
              <div
                className={cn(
                  'gmg-header-surface flex shrink-0 items-center justify-between border-b border-[var(--warna-header-border)] bg-[var(--warna-header-bg)] px-3.5 text-white sm:px-4',
                  mobileHeaderClassName,
                )}
              >
                {mobileHeader ?? (
                  <span className="truncate text-[15px] font-semibold text-white">
                    {mobileTitle}
                  </span>
                )}
              </div>
              {renderNavContent(mobileNavRef, mobileScrollKey, true)}
              {footer}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
