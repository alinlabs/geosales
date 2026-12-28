import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useRouteLoaderData } from 'react-router';
import {
  Database,
  FileText,
  HardDrive,
  LayoutDashboard,
  Loader2,
  LogOut,
  Route as RouteIcon,
  Search,
  Settings,
  ShieldAlert,
  StickyNote,
  Target,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { PlatformInstallLogo } from '@/components/shared/platform-install-logo';
import { InstallAppGuideModal, usePWAInstall } from '@/components/shared/pwa-provider';
import { PWA_APP_CONFIGS, type PwaAppKey } from '@/lib/pwa/pwa-config';
import pengaturanSitus from '@/data/pengaturan-situs.json';
import { resolveSalesPortalPath, type HostRole } from '@/lib/keamanan/admin-host';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import { adminFetch, clearClientAdminToken } from '@/lib/keamanan/admin-session-client';
import { d1RealtimeCache } from '@/lib/cloudflare/d1-realtime-cache';
import { setDevSandboxSession } from '@/lib/dev-sandbox/sandbox-config';
import { resolveClientLogoutUrl } from '@/lib/keamanan/logout-redirect';
import { clearSavedAppRoute } from '@/lib/utilitas/route-persistence';
import {
  clearOfflineGpsQueue,
  enqueueOfflineGpsPoint,
  generatePortalEntityId,
  getLastSalesGpsPoint,
  loadOfflineGpsQueue,
  recordSalesGpsPoint,
  saveSalesGpsPointsBatch,
} from '@/services/portal-extensions-db';
import {
  buildSyncedGpsPoints,
  getTodayWibDateIso,
  shouldRecordGpsBreadcrumb,
} from '@/services/sales-logic';
import {
  readGpsRoutePrefs,
  subscribeGpsRoutePrefs,
} from '@/lib/utilitas/portal-preferences';
import { Sidebar, type SidebarIconProps, type SidebarNavGroup } from './sidebar';
import { SidebarNotificationBell } from './sidebar-notification-bell';
import type {
  AdminBreadcrumbItem,
  AdminHeaderFilterField,
  AdminHeaderFilterOption,
  AdminHeaderSearchConfig,
  AdminLayoutProps,
  AdminLayoutUser,
} from './admin-layout-types';
import { useAdminLayoutSessionSync, useHeaderFilterPopup } from './admin-layout-hooks';
import { AdminLayoutHeaderMain } from './admin-layout-header-main';
import {
  buildAdminSidebarGroups,
  buildDeveloperSidebarGroups,
  buildSalesSidebarGroups,
  type NavItem,
} from './admin-layout-nav';
import { RouteTransitionLoader } from '@/components/feedback/brand-lazy-loader';
import { AdminLayoutMainBody } from './admin-layout-main-body';
import { AdminLayoutSearchBar } from './admin-layout-search-bar';

export type {
  AdminBreadcrumbItem,
  AdminHeaderFilterField,
  AdminHeaderFilterOption,
  AdminHeaderSearchConfig,
  AdminLayoutProps,
  AdminLayoutUser,
};

const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', href: '/admin', icon: LayoutDashboard, exact: true, allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'], },
  { label: 'Milestone', href: '/admin/milestone', icon: Target, group: 'Ruang Internal', allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'], },
  { label: 'Keuangan', href: '/admin/keuangan', icon: Wallet, group: 'Ruang Internal', allowedRoles: ['admin', 'super_admin'], },
  { label: 'Catatan', href: '/admin/catatan', icon: StickyNote, group: 'Ruang Internal', allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'], },
  { label: 'G-Drive', href: '/admin/dokumen', icon: HardDrive, group: 'Ruang Internal', allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'], },
  { label: 'Database', href: '/admin/database', icon: Database, group: 'Ruang Internal', allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'], },
  { label: 'Dokumen', href: '/admin/penawaran', icon: FileText, group: 'Ruang Internal', allowedRoles: ['editor', 'admin', 'super_admin'], },
  { label: 'Daftar Sales', href: '/admin/sales', icon: Users, group: 'Sales Team', allowedRoles: ['admin', 'super_admin'], },
  { label: 'Rute Sales', href: '/admin/rute', icon: RouteIcon, group: 'Sales Team', allowedRoles: ['admin', 'super_admin'], },
  { label: 'Presensi Sales', href: '/admin/presensi', icon: UserCheck, group: 'Sales Team', allowedRoles: ['admin', 'super_admin'], },
  { label: 'Pengguna & Peran', href: '/admin/pengguna', icon: Users, group: 'Akses & Sistem', allowedRoles: ['super_admin'], },
  { label: 'Audit Log', href: '/admin/audit-log', icon: ShieldAlert, group: 'Akses & Sistem', allowedRoles: ['admin', 'super_admin'], },
  { label: 'Pengaturan', href: '/admin/pengaturan', icon: Settings, group: 'Akses & Sistem', allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'], },
];



const RUANG_INTERNAL_PREFIXES = [
  '/admin/milestone',
  '/admin/keuangan',
  '/admin/catatan',
  '/admin/dokumen',
  '/admin/database',
  '/admin/penawaran',
  '/admin/principal',
  '/admin/crm',
  '/admin/pelanggan',
  '/admin/sales',
  '/admin/rute',
  '/admin/presensi',
  '/sales',
  '/developer',
] as const;

export function isRuangInternalAdminPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean === '/sales' || clean === '/developer') {
    return true;
  }
  return RUANG_INTERNAL_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`),
  );
}

export function AdminLayout({
  user,
  breadcrumbs,
  title,
  subtitle,
  backHref,
  onBack,
  backLabel,
  actions,
  headerTabs,
  hideHeaderTitle = false,
  hideHeader = false,
  hideSidebar = false,
  headerBeforeSearch,
  headerSearch,
  bottomBar,
  fullWidth = false,
  flushContent = false,
  companyName,
  children,
}: AdminLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const rootData = useRouteLoaderData<{ hostRole?: HostRole }>('root');
  const hostRole = rootData?.hostRole;
  const isCleanSalesHost = hostRole === 'sales';
  const [drawerOpen, setDrawerOpen] = useState(false);
  const handleCloseDrawer = useCallback(() => setDrawerOpen(false), []);
  const [loggingOut, setLoggingOut] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const filterPopupId = useId();
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterCoords, setFilterCoords] = useState<{ top: number; right: number } | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const filterContainerRef = useRef<HTMLDivElement>(null);
  const filterToggleRef = useRef<HTMLButtonElement>(null);
  const filterPanelRef = useRef<HTMLDivElement>(null);

  const {
    currentApp: pwaApp,
    isStandalone: pwaIsStandalone,
    isAppInstallable,
    shouldShowInstallFor,
    platform: pwaPlatform,
    install: installPwa,
  } = usePWAInstall();
  const normalizedAdminPath = location.pathname.replace(/\/+$/, '') || '/';
  const isDeveloperSubdomainRoot =
    normalizedAdminPath === '/' && pwaApp.key === 'developer';
  const isSalesSubdomainRoot =
    normalizedAdminPath === '/' && pwaApp.key === 'sales';

  const isUnderDevelopment =
    !isRuangInternalAdminPath(location.pathname) &&
    normalizedAdminPath !== '/admin/pengaturan' &&
    normalizedAdminPath !== '/admin/notifikasi' &&
    normalizedAdminPath !== '/admin/audit-log' &&
    normalizedAdminPath !== '/admin/pengguna' &&
    !normalizedAdminPath.startsWith('/admin/pengguna/');
  const activeHeaderBeforeSearch = isUnderDevelopment
    ? undefined
    : headerBeforeSearch;
  const activeHeaderSearch = isUnderDevelopment ? undefined : headerSearch;
  const activeHeaderTabs = isUnderDevelopment ? undefined : headerTabs;
  const activeActions = isUnderDevelopment ? undefined : actions;
  const activeBottomBar = isUnderDevelopment ? undefined : bottomBar;

  const isDeveloperPortal =
    user.role === 'developer' &&
    !normalizedAdminPath.startsWith('/admin') &&
    !normalizedAdminPath.startsWith('/sales') &&
    !isSalesSubdomainRoot;

  const isOnDeveloperRoute =
    normalizedAdminPath === '/developer' ||
    normalizedAdminPath.startsWith('/developer/') ||
    isDeveloperSubdomainRoot ||
    isDeveloperPortal;

  const isSalesPortal =
    !isOnDeveloperRoute &&
    (user.role === 'sales' ||
      normalizedAdminPath === '/sales' ||
      normalizedAdminPath.startsWith('/sales/') ||
      isSalesSubdomainRoot);

  const visibleNavItems = ADMIN_NAV_ITEMS.filter((item) =>
    item.allowedRoles.includes(user.role),
  );

  const ungroupedNavItems = visibleNavItems.filter((item) => !item.group);

  const canReadCrm =
    canPerformAdminAction(user, 'crm:read_all') ||
    canPerformAdminAction(user, 'crm:read_own');
  const sidebarAppKey: PwaAppKey = isSalesPortal
    ? 'sales'
    : isOnDeveloperRoute
      ? 'developer'
      : 'admin';
  const sidebarAppConfig = PWA_APP_CONFIGS[sidebarAppKey];
  const showSidebarInstall =
    !pwaIsStandalone && shouldShowInstallFor(sidebarAppKey);

  const handleInstallAppClick = useCallback(() => {
    if (isAppInstallable(sidebarAppKey)) {
      void installPwa(sidebarAppKey);
      return;
    }
    setInstallGuideOpen(true);
  }, [installPwa, isAppInstallable, sidebarAppKey]);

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

  const quickAccessGroups: SidebarNavGroup[] = showSidebarInstall
    ? [
        {
          title: 'Akses Lebih Cepat',
          items: [
            {
              label: sidebarAppConfig.installLabel,
              href: '#install-app',
              icon: InstallLogoIcon,
              onClick: handleInstallAppClick,
              testId: 'sidebar-install-app-btn',
            },
          ],
        },
      ]
    : [];

  const sidebarGroups: SidebarNavGroup[] = isOnDeveloperRoute
    ? [...buildDeveloperSidebarGroups(), ...quickAccessGroups]
    : isSalesPortal
      ? [...buildSalesSidebarGroups(hostRole ?? 'other', isCleanSalesHost), ...quickAccessGroups]
      : [
          ...buildAdminSidebarGroups({
            visibleNavItems,
            ungroupedNavItems,
            canReadCrm,
            normalizedAdminPath,
            search: location.search,
          }),
          ...quickAccessGroups,
        ];
  // Rekam titik lokasi berkala sesuai pengaturan Rute GPS (termasuk riwayat offline saat tidak ada kuota).
  useEffect(() => {
    if (user.role !== 'sales') return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    let watchId: number | null = null;
    let pollTimerId: number | null = null;
    let cancelled = false;
    let currentPrefs = readGpsRoutePrefs();

    const getIntervalMs = () => currentPrefs.intervalMinutes * 60 * 1000;

    const recordPosition = (pos: GeolocationPosition) => {
      if (!currentPrefs.enabled) return;
      const captureDate =
        Number.isFinite(pos.timestamp) && pos.timestamp > 0
          ? new Date(pos.timestamp)
          : new Date();
      const ts = captureDate.toISOString();
      const tanggal = getTodayWibDateIso(captureDate);
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lon = Number(pos.coords.longitude.toFixed(6));
      const last = getLastSalesGpsPoint(user.id, tanggal);
      if (
        !shouldRecordGpsBreadcrumb(
          last,
          { timestampIso: ts, latitude: lat, longitude: lon },
          getIntervalMs(),
          35,
        )
      ) {
        return;
      }
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const point = {
        id: generatePortalEntityId('gps'),
        userId: user.id,
        userNama: user.nama,
        tanggal,
        // Waktu asli perekaman GPS di perangkat — tidak pernah ditimpa saat sync ulang
        timestampIso: ts,
        latitude: lat,
        longitude: lon,
        accuracyMeters: Math.round(pos.coords.accuracy),
        source: 'session' as const,
        isOfflineQueued: isOffline,
        syncedAtIso: isOffline ? undefined : new Date().toISOString(),
      };
      try {
        if (isOffline) {
          if (currentPrefs.offlineQueueEnabled) {
            recordSalesGpsPoint(point);
            enqueueOfflineGpsPoint(point);
          }
        } else {
          recordSalesGpsPoint(point);
        }
      } catch {
        // Abaikan bila penyimpanan lokal penuh
      }
    };

    const flushOfflinePoints = () => {
      const queued = loadOfflineGpsQueue();
      if (queued.length === 0) return;
      try {
        const synced = buildSyncedGpsPoints(queued, new Date().toISOString());
        saveSalesGpsPointsBatch(synced);
        clearOfflineGpsQueue(new Set(queued.map((p) => p.id)));
      } catch {
        // Coba ulang saat event online berikutnya
      }
    };

    const pollOnce = () => {
      if (cancelled || !currentPrefs.enabled) return;
      navigator.geolocation.getCurrentPosition(
        recordPosition,
        () => {
          // Izin belum diberikan atau sinyal GPS tidak tersedia
        },
        { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
      );
    };

    const stopWatch = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (pollTimerId !== null) {
        window.clearInterval(pollTimerId);
        pollTimerId = null;
      }
    };

    const startQuietWatch = () => {
      if (cancelled || !currentPrefs.enabled) return;
      if (watchId === null) {
        watchId = navigator.geolocation.watchPosition(
          recordPosition,
          () => {
            // Izin belum diberikan atau sinyal GPS tidak tersedia
          },
          { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
        );
      }
      if (pollTimerId !== null) {
        window.clearInterval(pollTimerId);
      }
      pollTimerId = window.setInterval(pollOnce, getIntervalMs());
    };

    const unsubscribePrefs = subscribeGpsRoutePrefs((nextPrefs) => {
      currentPrefs = nextPrefs;
      if (!nextPrefs.enabled) {
        stopWatch();
        return;
      }
      if (watchId !== null || pollTimerId !== null) {
        startQuietWatch();
      }
    });

    flushOfflinePoints();
    window.addEventListener('online', flushOfflinePoints);

    // Jangan meminta izin lokasi di awal pemuatan halaman.
    // Pelacakan GPS hanya dimulai setelah pengguna secara eksplisit menekan tombol fitur lokasi.
    const handleExplicitActivate = () => {
      currentPrefs = readGpsRoutePrefs();
      if (currentPrefs.enabled) {
        startQuietWatch();
      }
    };
    window.addEventListener('gmg:gps-tracking-activate', handleExplicitActivate);

    return () => {
      cancelled = true;
      unsubscribePrefs();
      window.removeEventListener('online', flushOfflinePoints);
      window.removeEventListener('gmg:gps-tracking-activate', handleExplicitActivate);
      stopWatch();
    };
  }, [user.id, user.nama, user.role]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    setSearchOpen(false);
    setFilterOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    } else {
      setFilterOpen(false);
    }
  }, [searchOpen]);

  useHeaderFilterPopup({
    filterOpen,
    setFilterOpen,
    filterPopupId,
    filterToggleRef,
    filterContainerRef,
    filterPanelRef,
    setFilterCoords,
  });

  const hasFiltersConfig = Boolean(activeHeaderSearch?.filters?.length);
  const hasActiveFilterValue = Boolean(
    activeHeaderSearch?.filters?.some(
      (f) => f.value !== (f.defaultValue ?? f.options[0]?.value ?? ''),
    ),
  );
  const hasActiveSearchOrFilter = Boolean(
    activeHeaderSearch &&
      (activeHeaderSearch.value.trim().length > 0 || hasActiveFilterValue),
  );

  function handleResetHeaderSearch() {
    if (!activeHeaderSearch) return;
    if (activeHeaderSearch.onReset) {
      activeHeaderSearch.onReset();
      return;
    }
    activeHeaderSearch.onChange('');
    activeHeaderSearch.filters?.forEach((f) => {
      f.onChange(f.defaultValue ?? f.options[0]?.value ?? '');
    });
  }

  async function handleLogout() {
    setLoggingOut(true);
    let serverRedirectTo: string | null = null;
    try {
      const resp = await adminFetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'GMG-Admin-Client',
        },
      });
      const payload = (await resp.json().catch(() => null)) as {
        redirectTo?: string;
      } | null;
      if (payload && typeof payload.redirectTo === 'string') {
        serverRedirectTo = payload.redirectTo;
      }
    } catch {
      // Tetap lanjutkan pembersihan sesi dan arahkan ke halaman login
    } finally {
      d1RealtimeCache.clearAll();
      setDevSandboxSession(null);
      clearClientAdminToken();
      clearSavedAppRoute();
      setLoggingOut(false);
      const targetUrl = resolveClientLogoutUrl(
        typeof window !== 'undefined' ? window.location.hostname : '',
        serverRedirectTo,
      );
      if (typeof window !== 'undefined') {
        window.location.replace(targetUrl);
      } else {
        navigate('/auth', { replace: true });
      }
    }
  }

  const partnerCompanyName =
    (companyName ?? pengaturanSitus.namaPerusahaan ?? 'PT Galaksi Mitra Gemilang').trim();
  const sidebarAriaLabel = isOnDeveloperRoute ? 'Navigasi Portal Developer' : isSalesPortal ? 'Navigasi Portal Sales' : 'Navigasi Portal Manajemen';
  const settingsAccountHref = isOnDeveloperRoute ? '/developer/pengaturan?tab=akun' : isSalesPortal ? resolveSalesPortalPath('/sales/pengaturan?tab=akun', hostRole) : '/admin/pengaturan?tab=akun';
  const ROLE_LABELS: Record<string, string> = { developer: 'Developer GMS', sales: 'Sales Lapangan', super_admin: 'Super Admin', admin: 'Admin / Manajer', editor: 'Editor' };
  const rolePositionLabel = ROLE_LABELS[user.role] ?? 'Viewer';
  const userInitials = (user.nama || user.email).trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || 'U';
  const activePwaAppKey = isSalesPortal ? 'sales' : isOnDeveloperRoute ? 'developer' : 'admin';

  const sidebarHeader = (
    <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[var(--warna-header-border)] bg-[var(--warna-header-bg)] px-4 text-white">
      <div className="flex min-w-0 items-center gap-2.5">
        <BrandLogo size="md" variant="white" brand={isSalesPortal ? 'sales' : 'official'} />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold leading-[1.2] text-white">
            Geo Sales
          </p>
          <p className="truncate text-[11px] font-medium leading-[1.25] text-white/85">
            {partnerCompanyName}
          </p>
        </div>
      </div>
      <SidebarNotificationBell tone="onRed" />
    </div>
  );

  const sidebarFooter = (
    <div className="flex shrink-0 items-center gap-2 border-t border-[var(--warna-border)] px-3.5 py-3">
      <Link
        to={settingsAccountHref}
        reloadDocument={isSalesPortal && isCleanSalesHost}
        onClick={() => setDrawerOpen(false)}
        data-testid="sidebar-account-card"
        aria-label={`Buka pengaturan akun ${user.nama}`}
        title="Pengaturan Akun"
        className="flex min-w-0 flex-1 items-center gap-2.5 transition-colors hover:opacity-85"
      >
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.nama}
            className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[var(--warna-border)]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--warna-aksen-emas-bg)] text-xs font-semibold text-white"
          >
            {userInitials}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold leading-tight text-[var(--warna-teks-utama)]">
            {user.nama}
          </p>
          <p className="truncate text-[11px] leading-tight text-[var(--warna-teks-muted)]">
            {rolePositionLabel}
          </p>
        </div>
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        data-testid="sidebar-logout-btn"
        aria-label="Keluar dari akun"
        title="Keluar"
        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md p-0 text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-aksen-emas-bg)]/10 hover:text-[var(--warna-aksen-emas)] disabled:opacity-50"
      >
        {loggingOut ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <LogOut className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-[var(--warna-latar)] text-[var(--warna-teks-utama)] supports-[height:100dvh]:h-dvh">
      <InstallAppGuideModal
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        appKey={activePwaAppKey}
      />
      {!hideSidebar && (
        <Sidebar
          groups={sidebarGroups}
          header={sidebarHeader}
          footer={sidebarFooter}
          mobileOpen={drawerOpen}
          onMobileClose={handleCloseDrawer}
          mobileTitle={`Geo Sales — ${partnerCompanyName}`}
          mobileHeader={
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandLogo size="sm" variant="white" brand={isSalesPortal ? 'sales' : 'official'} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold leading-[1.15] text-white">
                    Geo Sales
                  </p>
                  <p className="truncate text-[11px] font-medium leading-[1.2] text-white/85">
                    {partnerCompanyName}
                  </p>
                </div>
              </div>
              <SidebarNotificationBell
                tone="onRed"
                onNavigate={handleCloseDrawer}
              />
            </div>
          }
          ariaLabel={sidebarAriaLabel}
        />
      )}

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {!(hideHeader && !isUnderDevelopment) && (
        <header className="gmg-admin-header gmg-header-surface relative z-30 flex min-h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center rounded-t-none rounded-b-xl border-b border-[var(--warna-header-border)] bg-[var(--warna-header-bg)] pt-[env(safe-area-inset-top)] text-white sm:min-h-[calc(4rem+env(safe-area-inset-top))] lg:h-[calc(4rem+env(safe-area-inset-top))] lg:rounded-b-none">
          {activeHeaderSearch && searchOpen ? (
            <AdminLayoutSearchBar
              activeHeaderSearch={activeHeaderSearch}
              searchInputRef={searchInputRef}
              filterContainerRef={filterContainerRef}
              filterToggleRef={filterToggleRef}
              filterPanelRef={filterPanelRef}
              filterOpen={filterOpen}
              setFilterOpen={setFilterOpen}
              setSearchOpen={setSearchOpen}
              filterCoords={filterCoords}
              hasFiltersConfig={hasFiltersConfig}
              hasActiveFilterValue={hasActiveFilterValue}
              hasActiveSearchOrFilter={hasActiveSearchOrFilter}
              onReset={handleResetHeaderSearch}
            />
          ) : (
            <AdminLayoutHeaderMain
              title={title}
              subtitle={subtitle}
              hideSidebar={hideSidebar}
              hideHeaderTitle={hideHeaderTitle}
              isSalesPortal={isSalesPortal}
              isOnDeveloperRoute={isOnDeveloperRoute}
              isCleanSalesHost={isCleanSalesHost}
              hostRole={hostRole ?? 'other'}
              drawerOpen={drawerOpen}
              onToggleDrawer={() => setDrawerOpen((prev) => !prev)}
              onBack={onBack}
              backHref={backHref}
              backLabel={backLabel}
              activeHeaderTabs={activeHeaderTabs}
              rightActionsSlot={
                <>
                  {activeHeaderBeforeSearch}
                  {activeHeaderSearch && (
                    <button
                      type="button"
                      onClick={() => setSearchOpen(true)}
                      aria-label="Cari"
                      title="Cari"
                      data-testid="admin-header-search-toggle"
                      className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md p-0 text-white/90 transition-colors hover:bg-white/15 hover:text-white active:bg-white/20"
                    >
                      <Search className="h-4 w-4" aria-hidden="true" />
                      {hasActiveSearchOrFilter && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-white"
                        />
                      )}
                    </button>
                  )}
                  {activeActions}
                </>
              }
            />
          )}
        </header>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <AdminLayoutMainBody
            flushContent={flushContent}
            activeBottomBar={activeBottomBar}
            isUnderDevelopment={isUnderDevelopment}
          >
            {children}
          </AdminLayoutMainBody>
          <RouteTransitionLoader scope="panel" />
        </div>
      </div>
    </div>
  );
}
