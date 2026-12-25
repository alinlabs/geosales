import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate, useRouteLoaderData } from 'react-router';
import {
  Activity,
  Briefcase,
  ChevronLeft,
  ClipboardCheck,
  Database,
  FileCheck2,
  FileText,
  Filter,
  HardDrive,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  Newspaper,
  Package,
  Route as RouteIcon,
  Scale,
  ScrollText,
  Search,
  Server,
  Settings,
  ShieldAlert,
  Sliders,
  StickyNote,
  Target,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { PlatformInstallLogo } from '@/components/shared/platform-install-logo';
import { InstallAppGuideModal, usePWAInstall } from '@/components/shared/pwa-provider';
import { PWA_APP_CONFIGS, type PwaAppKey } from '@/lib/pwa/pwa-config';
import { RouteTransitionLoader } from '@/components/feedback/brand-lazy-loader';
import { Select } from '@/components/ui/select';
import pengaturanSitus from '@/data/pengaturan-situs.json';
import { resolveSalesPortalPath, type HostRole } from '@/lib/keamanan/admin-host';
import { canPerformAdminAction } from '@/lib/keamanan/admin-permissions';
import {
  adminFetch,
  clearClientAdminToken,
  installAdminFetchAuthBridge,
  syncClientAdminSession,
} from '@/lib/keamanan/admin-session-client';
import { d1RealtimeCache } from '@/lib/cloudflare/d1-realtime-cache';
import { ensureDevSandboxSeeded } from '@/lib/dev-sandbox/idb-store';
import {
  isDevSandboxRuntimeAllowed,
  isTempDevSandboxUser,
  setDevSandboxSession,
} from '@/lib/dev-sandbox/sandbox-config';
import { resolveClientLogoutUrl } from '@/lib/keamanan/logout-redirect';
import { logDiagWarn } from '@/lib/utilitas/dev-logger';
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
import type { PeranAdmin } from '@/types/domain';
import { Sidebar, type SidebarIconProps, type SidebarNavGroup } from './sidebar';
import {
  FLOATING_POPUP_OPEN_EVENT,
  SidebarNotificationBell,
} from './sidebar-notification-bell';

export interface AdminLayoutUser {
  id: string;
  email: string;
  nama: string;
  role: PeranAdmin;
  aktif: boolean;
  avatarUrl?: string;
}

export interface AdminBreadcrumbItem {
  label: string;
  href?: string;
}

export interface AdminHeaderFilterOption {
  value: string;
  label: string;
}

export interface AdminHeaderFilterField {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  defaultValue?: string;
  options: AdminHeaderFilterOption[];
}

export interface AdminHeaderSearchConfig {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  filters?: AdminHeaderFilterField[];
  onReset?: () => void;
}

export interface AdminLayoutProps {
  user: AdminLayoutUser;
  breadcrumbs?: AdminBreadcrumbItem[];
  title: string;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
  headerTabs?: ReactNode;
  hideHeaderTitle?: boolean;
  hideHeader?: boolean;
  hideSidebar?: boolean;
  headerBeforeSearch?: ReactNode;
  headerSearch?: AdminHeaderSearchConfig;
  bottomBar?: ReactNode;
  fullWidth?: boolean;
  flushContent?: boolean;
  companyName?: string;
  children: ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<SidebarIconProps>;
  exact?: boolean;
  group?: 'Sales Team' | 'Ruang Internal' | 'Akses & Sistem';
  allowedRoles: readonly PeranAdmin[];
}

const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'Dashboard',
    href: '/admin',
    icon: LayoutDashboard,
    exact: true,
    allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'],
  },
  {
    label: 'Milestone',
    href: '/admin/milestone',
    icon: Target,
    group: 'Ruang Internal',
    allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'],
  },
  {
    label: 'Keuangan',
    href: '/admin/keuangan',
    icon: Wallet,
    group: 'Ruang Internal',
    allowedRoles: ['admin', 'super_admin'],
  },
  {
    label: 'Catatan',
    href: '/admin/catatan',
    icon: StickyNote,
    group: 'Ruang Internal',
    allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'],
  },
  {
    label: 'G-Drive',
    href: '/admin/dokumen',
    icon: HardDrive,
    group: 'Ruang Internal',
    allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'],
  },
  {
    label: 'Database',
    href: '/admin/database',
    icon: Database,
    group: 'Ruang Internal',
    allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'],
  },
  {
    label: 'Daftar Produk',
    href: '/admin/produk',
    icon: Package,
    group: 'Ruang Internal',
    allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'],
  },
  {
    label: 'Dokumen',
    href: '/admin/penawaran',
    icon: FileText,
    group: 'Ruang Internal',
    allowedRoles: ['editor', 'admin', 'super_admin'],
  },
  {
    label: 'Daftar Sales',
    href: '/admin/sales',
    icon: Users,
    group: 'Sales Team',
    allowedRoles: ['admin', 'super_admin'],
  },
  {
    label: 'Rute Sales',
    href: '/admin/rute',
    icon: RouteIcon,
    group: 'Sales Team',
    allowedRoles: ['admin', 'super_admin'],
  },
  {
    label: 'Presensi Sales',
    href: '/admin/presensi',
    icon: UserCheck,
    group: 'Sales Team',
    allowedRoles: ['admin', 'super_admin'],
  },
  {
    label: 'Pengguna & Peran',
    href: '/admin/pengguna',
    icon: Users,
    group: 'Akses & Sistem',
    allowedRoles: ['super_admin'],
  },
  {
    label: 'Audit Log',
    href: '/admin/audit-log',
    icon: ShieldAlert,
    group: 'Akses & Sistem',
    allowedRoles: ['admin', 'super_admin'],
  },
  {
    label: 'Pengaturan',
    href: '/admin/pengaturan',
    icon: Settings,
    group: 'Akses & Sistem',
    allowedRoles: ['viewer', 'editor', 'admin', 'super_admin'],
  },
];


interface SalesNavItem {
  label: string;
  href: string;
  icon: ComponentType<SidebarIconProps>;
  exact?: boolean;
  group?: 'Aktivitas Lapangan' | 'Komersial' | 'Akun';
}

const SALES_NAV_ITEMS: readonly SalesNavItem[] = [
  {
    label: 'Dashboard Sales',
    href: '/sales',
    icon: LayoutDashboard,
    exact: true,
  },
  {
    label: 'Presensi',
    href: '/sales/presensi',
    icon: UserCheck,
    group: 'Aktivitas Lapangan',
  },
  {
    label: 'Rute Kunjungan',
    href: '/sales/rute',
    icon: RouteIcon,
    group: 'Aktivitas Lapangan',
  },
  {
    label: 'Database Klien',
    href: '/sales/klien',
    icon: Database,
    group: 'Komersial',
  },
  {
    label: 'Pengajuan Harga',
    href: '/sales/penawaran',
    icon: FileText,
    group: 'Komersial',
  },
  {
    label: 'Dokumen Penawaran',
    href: '/sales/dokumen',
    icon: FileCheck2,
    group: 'Komersial',
  },
  {
    label: 'Pengaturan',
    href: '/sales/pengaturan',
    icon: Settings,
    group: 'Akun',
  },
];

const SALES_NAV_GROUPS: readonly SalesNavItem['group'][] = [
  'Aktivitas Lapangan',
  'Komersial',
  'Akun',
];

interface DevNavItem {
  label: string;
  href: string;
  icon: ComponentType<SidebarIconProps>;
  exact?: boolean;
  group?:
    | 'Monitoring & Analitik'
    | 'Internal PT GMG'
    | 'CMS Website Publik'
    | 'Sistem & Keamanan'
    | 'Akun';
}

const DEV_NAV_ITEMS: readonly DevNavItem[] = [
  {
    label: 'Ringkasan Traffic',
    href: '/developer',
    icon: Activity,
    exact: true,
  },
  {
    label: 'Log Request',
    href: '/developer/log',
    icon: ScrollText,
    group: 'Monitoring & Analitik',
  },
  {
    label: 'Kontrol & Akses',
    href: '/developer/kontrol',
    icon: Sliders,
    group: 'Monitoring & Analitik',
  },
  {
    label: 'Legalitas & Bank PT',
    href: '/developer/legalitas',
    icon: Scale,
    group: 'Internal PT GMG',
  },
  {
    label: '90 Hari, SOP & L&D',
    href: '/developer/operasional',
    icon: ClipboardCheck,
    group: 'Internal PT GMG',
  },
  {
    label: 'Berita & Artikel',
    href: '/developer/berita',
    icon: Newspaper,
    group: 'CMS Website Publik',
  },
  {
    label: 'Portofolio',
    href: '/developer/portofolio',
    icon: Briefcase,
    group: 'CMS Website Publik',
  },
  {
    label: 'Media & Dokumen R2',
    href: '/developer/media',
    icon: ImageIcon,
    group: 'CMS Website Publik',
  },
  {
    label: 'Status Layanan',
    href: '/developer/sistem',
    icon: Server,
    group: 'Sistem & Keamanan',
  },
  {
    label: 'Audit & Aktivitas',
    href: '/developer/audit',
    icon: ShieldAlert,
    group: 'Sistem & Keamanan',
  },
  {
    label: 'Pengaturan Akun',
    href: '/developer/pengaturan',
    icon: Settings,
    group: 'Akun',
  },
];

const DEV_NAV_GROUPS: readonly DevNavItem['group'][] = [
  'Monitoring & Analitik',
  'Internal PT GMG',
  'CMS Website Publik',
  'Sistem & Keamanan',
  'Akun',
];

const NAV_GROUPS: readonly NavItem['group'][] = [
  'Sales Team',
  'Ruang Internal',
  'Akses & Sistem',
];

const RUANG_INTERNAL_PREFIXES = [
  '/admin/milestone',
  '/admin/keuangan',
  '/admin/catatan',
  '/admin/dokumen',
  '/admin/database',
  '/admin/produk',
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
  const currentSearchParams = new URLSearchParams(location.search);
  const currentDbTabRaw = (currentSearchParams.get('tab') ?? '').toLowerCase();
  const isDbRoot = normalizedAdminPath === '/admin/database';
  const isDbMitraActive =
    (isDbRoot && (currentDbTabRaw === 'mitra' || currentDbTabRaw === 'principal' || !canReadCrm)) ||
    normalizedAdminPath.startsWith('/admin/database/mitra') ||
    normalizedAdminPath.startsWith('/admin/principal');
  const isDbKlienActive =
    canReadCrm &&
    !isDbMitraActive &&
    (isDbRoot ||
      normalizedAdminPath.startsWith('/admin/database/klien') ||
      normalizedAdminPath.startsWith('/admin/crm') ||
      normalizedAdminPath.startsWith('/admin/pelanggan'));

  const currentKeuanganTabRaw = (currentSearchParams.get('tab') ?? 'transaksi').toLowerCase();
  const isKeuanganRoute =
    normalizedAdminPath === '/admin/keuangan' ||
    normalizedAdminPath.startsWith('/admin/keuangan/');
  const isKeuanganInvoiceActive =
    normalizedAdminPath.startsWith('/admin/keuangan/invoice') ||
    (normalizedAdminPath === '/admin/keuangan' && currentKeuanganTabRaw === 'invoice');
  const isKeuanganNeracaActive =
    normalizedAdminPath === '/admin/keuangan' && currentKeuanganTabRaw === 'neraca';
  const isKeuanganLabaRugiActive =
    normalizedAdminPath === '/admin/keuangan' && currentKeuanganTabRaw === 'laba_rugi';
  const isKeuanganTransaksiActive =
    isKeuanganRoute &&
    !isKeuanganInvoiceActive &&
    !isKeuanganNeracaActive &&
    !isKeuanganLabaRugiActive;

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
    ? [
        {
          items: DEV_NAV_ITEMS.filter((item) => !item.group).map((item) => ({
            label: item.label,
            href: item.href,
            icon: item.icon,
            exact: item.exact,
          })),
        },
        ...DEV_NAV_GROUPS.map((group) => ({
          title: group,
          items: DEV_NAV_ITEMS.filter((item) => item.group === group).map(
            (item) => ({
              label: item.label,
              href: item.href,
              icon: item.icon,
              exact: item.exact,
            }),
          ),
        })).filter((g) => g.items.length > 0),
        ...quickAccessGroups,
      ]
    : isSalesPortal
      ? [
          {
            items: SALES_NAV_ITEMS.filter((item) => !item.group).map((item) => ({
              label: item.label,
              href: resolveSalesPortalPath(item.href, hostRole),
              icon: item.icon,
              exact: item.exact,
              reloadDocument: isCleanSalesHost,
            })),
          },
          ...SALES_NAV_GROUPS.map((group) => ({
            title: group,
            items: SALES_NAV_ITEMS.filter((item) => item.group === group).map(
              (item) => ({
                label: item.label,
                href: resolveSalesPortalPath(item.href, hostRole),
                icon: item.icon,
                exact: item.exact,
                reloadDocument: isCleanSalesHost,
              }),
            ),
          })).filter((g) => g.items.length > 0),
          ...quickAccessGroups,
        ]
      : [
          ...(ungroupedNavItems.length > 0
            ? [
                {
                  items: ungroupedNavItems.map((item) => ({
                    label: item.label,
                    href: item.href,
                    icon: item.icon,
                    exact: item.exact,
                  })),
                },
              ]
            : []),
          ...NAV_GROUPS.map((group) => ({
            title: group,
            items: visibleNavItems
              .filter((item) => item.group === group)
              .map((item) => {
                if (item.href === '/admin/database') {
                  return {
                    label: item.label,
                    href: item.href,
                    icon: item.icon,
                    exact: item.exact,
                    children: [
                      ...(canReadCrm
                        ? [
                            {
                              label: 'Klien',
                              href: '/admin/database?tab=klien',
                              active: isDbKlienActive,
                            },
                          ]
                        : []),
                      {
                        label: 'Mitra',
                        href: '/admin/database?tab=mitra',
                        active: isDbMitraActive,
                      },
                    ],
                  };
                }
                if (item.href === '/admin/keuangan') {
                  return {
                    label: item.label,
                    href: item.href,
                    icon: item.icon,
                    exact: item.exact,
                    children: [
                      {
                        label: 'Transaksi',
                        href: '/admin/keuangan?tab=transaksi',
                        active: isKeuanganTransaksiActive,
                      },
                      {
                        label: 'Invoice',
                        href: '/admin/keuangan?tab=invoice',
                        active: isKeuanganInvoiceActive,
                      },
                      {
                        label: 'Neraca',
                        href: '/admin/keuangan?tab=neraca',
                        active: isKeuanganNeracaActive,
                      },
                      {
                        label: 'Laba Rugi',
                        href: '/admin/keuangan?tab=laba_rugi',
                        active: isKeuanganLabaRugiActive,
                      },
                    ],
                  };
                }
                return {
                  label: item.label,
                  href: item.href,
                  icon: item.icon,
                  exact: item.exact,
                };
              }),
          })).filter((g) => g.items.length > 0),
          ...quickAccessGroups,
        ];

  useEffect(() => {
    installAdminFetchAuthBridge();
    let lastRefreshMs = Date.now();
    const MIN_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
    const PERIODIC_REFRESH_MS = 15 * 60 * 1000;

    if (isDevSandboxRuntimeAllowed() && isTempDevSandboxUser(user)) {
      setDevSandboxSession(user);
      void ensureDevSandboxSeeded().catch(() => {});
    }

    const runSessionSync = () => {
      void syncClientAdminSession()
        .then((res) => {
          if (res.ok && res.workerConfigured && res.workerLinked === false) {
            logDiagWarn({
              scope: 'admin-session',
              event: 'worker_link_missing',
              status: res.status,
              code: 'WORKER_SESSION_REQUIRED',
              message:
                'Sesi admin belum terhubung ke Cloudflare Worker D1. Silakan keluar lalu masuk kembali agar unggah Google Drive dan ImageKit berjalan normal.',
            });
          }
        })
        .catch(() => {});
    };

    runSessionSync();

    const refreshIfStale = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRefreshMs < MIN_REFRESH_INTERVAL_MS) return;
      lastRefreshMs = Date.now();
      runSessionSync();
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        lastRefreshMs = Date.now();
        runSessionSync();
      }
    }, PERIODIC_REFRESH_MS);

    const refreshOnOnline = () => {
      lastRefreshMs = Date.now();
      runSessionSync();
    };

    document.addEventListener('visibilitychange', refreshIfStale);
    window.addEventListener('focus', refreshIfStale);
    window.addEventListener('online', refreshOnOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshIfStale);
      window.removeEventListener('focus', refreshIfStale);
      window.removeEventListener('online', refreshOnOnline);
    };
  }, []);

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

  const updateFilterCoords = useCallback(() => {
    const el = filterToggleRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    setFilterCoords({
      top: Math.round(rect.bottom + 10),
      right: Math.max(8, Math.round(window.innerWidth - rect.right)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!filterOpen) return;
    updateFilterCoords();
  }, [filterOpen, updateFilterCoords]);

  useEffect(() => {
    if (!filterOpen) return;
    window.dispatchEvent(
      new CustomEvent(FLOATING_POPUP_OPEN_EVENT, {
        detail: { sourceId: filterPopupId },
      }),
    );

    const handleOtherPopup = (event: Event) => {
      const detail = (event as CustomEvent<{ sourceId?: string }>).detail;
      if (detail?.sourceId !== filterPopupId) {
        setFilterOpen(false);
      }
    };

    const handleOutsideClick = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (filterContainerRef.current?.contains(target)) return;
      if (filterPanelRef.current?.contains(target)) return;
      // Select renders its listbox menu inside a portal on document.body
      if (target.closest('[role="listbox"]')) return;
      setFilterOpen(false);
    };

    const handleScrollOrResize = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target && filterPanelRef.current?.contains(target)) return;
      if (target?.closest?.('[role="listbox"]')) return;
      setFilterOpen(false);
    };

    document.addEventListener('pointerdown', handleOutsideClick, true);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener(FLOATING_POPUP_OPEN_EVENT, handleOtherPopup);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick, true);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener(FLOATING_POPUP_OPEN_EVENT, handleOtherPopup);
    };
  }, [filterOpen, filterPopupId]);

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
  const sidebarAriaLabel = isOnDeveloperRoute
    ? 'Navigasi Portal Developer'
    : isSalesPortal
      ? 'Navigasi Portal Sales'
      : 'Navigasi Portal Manajemen';
  const settingsAccountHref = isOnDeveloperRoute
    ? '/developer/pengaturan?tab=akun'
    : isSalesPortal
      ? resolveSalesPortalPath('/sales/pengaturan?tab=akun', hostRole)
      : '/admin/pengaturan?tab=akun';
  const rolePositionLabel =
    user.role === 'developer'
      ? 'Developer GMS'
      : user.role === 'sales'
        ? 'Sales Lapangan'
        : user.role === 'super_admin'
          ? 'Super Admin'
          : user.role === 'admin'
            ? 'Admin / Manajer'
            : user.role === 'editor'
              ? 'Editor'
              : 'Viewer';
  const userInitials = (user.nama || user.email)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'U';
  const activePwaAppKey = isSalesPortal
    ? 'sales'
    : isOnDeveloperRoute
      ? 'developer'
      : 'admin';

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
            <div
              data-testid="admin-header-search-bar"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  if (filterOpen) {
                    setFilterOpen(false);
                  } else {
                    setSearchOpen(false);
                  }
                }
              }}
              className="flex h-14 w-full items-center gap-2 px-3 sm:h-16 sm:gap-2.5 sm:px-6"
            >
              <button
                type="button"
                onClick={() => {
                  setFilterOpen(false);
                  setSearchOpen(false);
                }}
                aria-label="Tutup pencarian"
                title="Tutup pencarian"
                data-testid="admin-header-search-close"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md p-0 text-white/90 transition-colors hover:bg-white/15 hover:text-white active:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <input
                ref={searchInputRef}
                type="search"
                enterKeyHint="search"
                value={activeHeaderSearch.value}
                onChange={(e) => activeHeaderSearch.onChange(e.target.value)}
                placeholder={activeHeaderSearch.placeholder ?? 'Cari data...'}
                aria-label={activeHeaderSearch.ariaLabel ?? activeHeaderSearch.placeholder ?? 'Cari data'}
                data-testid="admin-header-search-input"
                className="h-full min-w-0 flex-1 border-0 bg-transparent px-1 text-base text-white placeholder:text-white/70 outline-none focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
              />

              {hasFiltersConfig && (
                <div ref={filterContainerRef} className="relative shrink-0">
                  <button
                    ref={filterToggleRef}
                    type="button"
                    onClick={() => setFilterOpen((prev) => !prev)}
                    aria-label="Buka opsi filter"
                    aria-expanded={filterOpen}
                    title="Filter"
                    data-testid="admin-header-filter-toggle"
                    className={`relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/45 p-0 transition-colors ${
                      filterOpen || hasActiveFilterValue
                        ? 'bg-white/20 text-white'
                        : 'text-white/85 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <Filter className="h-4 w-4" aria-hidden="true" />
                    {hasActiveFilterValue && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-white"
                      />
                    )}
                  </button>

                  {filterOpen &&
                    filterCoords &&
                    typeof document !== 'undefined' &&
                    createPortal(
                      <div
                        ref={filterPanelRef}
                        data-testid="admin-header-filter-panel"
                        data-floating-popup="true"
                        role="dialog"
                        aria-label="Opsi filter"
                        style={{
                          position: 'fixed',
                          top: `${filterCoords.top}px`,
                          right: `${filterCoords.right}px`,
                          zIndex: 1100,
                        }}
                        className="w-72 max-w-[calc(100vw-16px)] rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] p-4 text-[var(--warna-teks-utama)] shadow-[var(--bayangan-elevated)] sm:w-80 space-y-3"
                      >
                        <div className="flex items-center justify-between border-b border-[var(--warna-border)] pb-2">
                          <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                            Filter Data
                          </span>
                          {hasActiveSearchOrFilter && (
                            <button
                              type="button"
                              onClick={handleResetHeaderSearch}
                              data-testid="admin-header-filter-reset"
                              className="text-xs font-medium text-[var(--warna-aksen-emas)] hover:underline cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                        </div>

                        <div className="space-y-3">
                          {activeHeaderSearch.filters?.map((field) => (
                            <Select
                              key={field.id}
                              id={`hdr-filter-${field.id}`}
                              label={field.label}
                              size="sm"
                              value={field.value}
                              onChange={(e) => field.onChange(e.target.value)}
                              options={field.options}
                            />
                          ))}
                        </div>
                      </div>,
                      document.body,
                    )}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 sm:gap-3 sm:px-6 sm:py-2.5 ${
                !hideHeaderTitle && activeHeaderTabs ? 'flex-wrap lg:flex-nowrap' : ''
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                {!hideSidebar && !onBack && !backHref && (
                  <button
                    type="button"
                    onClick={() => setDrawerOpen((prev) => !prev)}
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
                      to={backHref}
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
              </div>
            </div>
          )}
        </header>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            className={
              flushContent
                ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden'
                : 'gmg-layout-scroll relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden'
            }
          >
            <main
              className={
                flushContent
                  ? 'flex h-full min-h-0 min-w-0 flex-1 flex-col p-0'
                  : activeBottomBar
                    ? 'flex min-h-full min-w-0 flex-col px-3.5 py-4 sm:px-6 sm:py-6'
                    : 'flex min-h-full min-w-0 flex-col px-3.5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6'
              }
            >
              <div
                className={
                  flushContent
                    ? 'flex h-full min-h-0 w-full flex-1 flex-col'
                    : 'flex w-full flex-1 flex-col space-y-3.5 sm:space-y-6'
                }
              >
                {isUnderDevelopment ? (
                  <div
                    data-testid="admin-under-development"
                    className="flex h-full min-h-[320px] w-full flex-1 items-center justify-center px-4 text-center"
                  >
                    <p className="text-sm font-medium text-[var(--warna-teks-sekunder)]">
                      Masih dalam tahap pengembangan
                    </p>
                  </div>
                ) : (
                  children
                )}
              </div>
            </main>
          </div>

          {activeBottomBar && (
            <div
              data-testid="admin-bottom-action-bar"
              className="shrink-0 border-t border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3.5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-3.5 sm:pb-[max(0.875rem,env(safe-area-inset-bottom))]"
            >
              <div className="flex w-full items-center gap-2 sm:gap-3">
                {activeBottomBar}
              </div>
            </div>
          )}
          <RouteTransitionLoader scope="panel" />
        </div>
      </div>
    </div>
  );
}
