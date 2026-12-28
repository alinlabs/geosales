import type { ReactNode } from 'react';
import type { PeranAdmin } from '@/types/domain';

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

