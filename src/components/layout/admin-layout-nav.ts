import type { ComponentType } from 'react';
import {
  Activity,
  Briefcase,
  ClipboardCheck,
  Database,
  FileText,
  HardDrive,
  Image as ImageIcon,
  LayoutDashboard,
  MapPin,
  Route as RouteIcon,
  ScrollText,
  Server,
  Settings,
  ShieldAlert,
  Sliders,
  StickyNote,
  Target,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type { PeranAdmin } from '@/types/domain';
import type { SidebarIconProps, SidebarNavGroup } from './sidebar';

export interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<SidebarIconProps>;
  allowedRoles: readonly PeranAdmin[];
  exact?: boolean;
  group?: 'Operasional' | 'Ruang Internal' | 'Sales Team' | 'Akses & Sistem' | 'Sistem';
}

export interface SalesNavItem {
  label: string;
  href: string;
  icon: ComponentType<SidebarIconProps>;
  exact?: boolean;
  group?: 'Aktivitas Lapangan' | 'Komersial' | 'Akun';
}

export const SALES_NAV_ITEMS: readonly SalesNavItem[] = [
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
    label: 'Pengaturan',
    href: '/sales/pengaturan',
    icon: Settings,
    group: 'Akun',
  },
];

export const SALES_NAV_GROUPS: readonly SalesNavItem['group'][] = [
  'Aktivitas Lapangan',
  'Komersial',
  'Akun',
];

export interface DevNavItem {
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

export const DEV_NAV_ITEMS: readonly DevNavItem[] = [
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

export const DEV_NAV_GROUPS: readonly DevNavItem['group'][] = [
  'Monitoring & Analitik',
  'Internal PT GMG',
  'CMS Website Publik',
  'Sistem & Keamanan',
  'Akun',
];

export const NAV_GROUPS: readonly NavItem['group'][] = [
  'Sales Team',
  'Ruang Internal',
  'Akses & Sistem',
];


import { resolveSalesPortalPath, type HostRole } from '@/lib/keamanan/admin-host';

export function buildDeveloperSidebarGroups(): SidebarNavGroup[] {
  return [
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
      items: DEV_NAV_ITEMS.filter((item) => item.group === group).map((item) => ({
        label: item.label,
        href: item.href,
        icon: item.icon,
        exact: item.exact,
      })),
    })).filter((g) => g.items.length > 0),
  ];
}

export function buildSalesSidebarGroups(hostRole: HostRole, isCleanSalesHost: boolean): SidebarNavGroup[] {
  return [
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
      items: SALES_NAV_ITEMS.filter((item) => item.group === group).map((item) => ({
        label: item.label,
        href: resolveSalesPortalPath(item.href, hostRole),
        icon: item.icon,
        exact: item.exact,
        reloadDocument: isCleanSalesHost,
      })),
    })).filter((g) => g.items.length > 0),
  ];
}

export function buildAdminSidebarGroups(params: {
  visibleNavItems: readonly NavItem[];
  ungroupedNavItems: readonly NavItem[];
  canReadCrm: boolean;
  normalizedAdminPath: string;
  search: string;
}): SidebarNavGroup[] {
  const { visibleNavItems, ungroupedNavItems, canReadCrm, normalizedAdminPath, search } = params;
  const currentSearchParams = new URLSearchParams(search);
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

  return [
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
                  ? [{ label: 'Klien', href: '/admin/database?tab=klien', active: isDbKlienActive }]
                  : []),
                { label: 'Mitra', href: '/admin/database?tab=mitra', active: isDbMitraActive },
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
                { label: 'Transaksi', href: '/admin/keuangan?tab=transaksi', active: isKeuanganTransaksiActive },
                { label: 'Invoice', href: '/admin/keuangan?tab=invoice', active: isKeuanganInvoiceActive },
                { label: 'Neraca', href: '/admin/keuangan?tab=neraca', active: isKeuanganNeracaActive },
                { label: 'Laba Rugi', href: '/admin/keuangan?tab=laba_rugi', active: isKeuanganLabaRugiActive },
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
  ];
}
