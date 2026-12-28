import type { PwaAppKey, PwaHostRole } from './pwa-config';

export const PWA_INSTALLED_STORAGE_KEY = 'gmg_pwa_installed_apps_v1';

export type PwaInstallSource =
  | 'standalone'
  | 'appinstalled'
  | 'related_apps'
  | 'prompt_accepted';

export interface InstalledAppEntry {
  installedAtIso: string;
  source: PwaInstallSource;
}

export type InstalledAppsMap = Partial<Record<PwaAppKey, InstalledAppEntry>>;

export interface RelatedAppRecord {
  platform?: string;
  url?: string;
  id?: string;
}

export const PWA_RELATED_MANIFEST_URLS: Record<PwaAppKey, string> = {
  public: 'https://official.geosales.my.id/manifest.webmanifest',
  sales: 'https://geosales.my.id/sales/manifest.webmanifest',
  admin: 'https://admin.geosales.my.id/admin/manifest.webmanifest',
  developer: 'https://dev.geosales.my.id/developer/manifest.webmanifest',
};

const VALID_APP_KEYS = new Set<PwaAppKey>([
  'public',
  'admin',
  'developer',
  'sales',
]);

const VALID_SOURCES = new Set<PwaInstallSource>([
  'standalone',
  'appinstalled',
  'related_apps',
  'prompt_accepted',
]);

const STANDALONE_DISPLAY_MODES = [
  '(display-mode: standalone)',
  '(display-mode: fullscreen)',
  '(display-mode: minimal-ui)',
  '(display-mode: window-controls-overlay)',
] as const;

export function detectStandaloneDisplayMode(params?: {
  matchMedia?: (query: string) => { matches: boolean };
  navigatorStandalone?: boolean;
  referrer?: string;
}): boolean {
  const win = typeof window !== 'undefined' ? window : undefined;
  const mm =
    params?.matchMedia ??
    (win && typeof win.matchMedia === 'function'
      ? (q: string) => win.matchMedia(q)
      : undefined);

  if (mm) {
    for (const query of STANDALONE_DISPLAY_MODES) {
      try {
        if (mm(query).matches) return true;
      } catch {
        // ignore unsupported media query
      }
    }
  }

  const navStandalone =
    params?.navigatorStandalone ??
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as { standalone?: boolean }).standalone === true
      : false);
  if (navStandalone === true) return true;

  const referrer =
    params?.referrer ??
    (typeof document !== 'undefined' ? document.referrer : '');
  if (typeof referrer === 'string' && referrer.startsWith('android-app://')) {
    return true;
  }

  return false;
}

export function getStandaloneDisplayMediaQueries(): readonly string[] {
  return STANDALONE_DISPLAY_MODES;
}

export function parseInstalledAppsMap(raw: string | null | undefined): InstalledAppsMap {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: InstalledAppsMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!VALID_APP_KEYS.has(key as PwaAppKey)) continue;
      if (!value || typeof value !== 'object') continue;
      const entry = value as { installedAtIso?: unknown; source?: unknown };
      if (typeof entry.installedAtIso !== 'string' || !entry.installedAtIso.trim()) {
        continue;
      }
      const source = VALID_SOURCES.has(entry.source as PwaInstallSource)
        ? (entry.source as PwaInstallSource)
        : 'appinstalled';
      result[key as PwaAppKey] = {
        installedAtIso: entry.installedAtIso,
        source,
      };
    }
    return result;
  } catch {
    return {};
  }
}

export function loadInstalledAppsMap(
  storage?: Pick<Storage, 'getItem'> | null,
): InstalledAppsMap {
  try {
    const target =
      storage ??
      (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!target) return {};
    return parseInstalledAppsMap(target.getItem(PWA_INSTALLED_STORAGE_KEY));
  } catch {
    return {};
  }
}

export function saveInstalledAppsMap(
  map: InstalledAppsMap,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const target =
      storage ??
      (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!target) return;
    target.setItem(PWA_INSTALLED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota / private mode errors
  }
}

export function markAppInstalled(
  map: InstalledAppsMap,
  appKey: PwaAppKey,
  source: PwaInstallSource,
  nowIso = new Date().toISOString(),
): InstalledAppsMap {
  return {
    ...map,
    [appKey]: {
      installedAtIso: nowIso,
      source,
    },
  };
}

export function clearAppInstalled(
  map: InstalledAppsMap,
  appKey: PwaAppKey,
): InstalledAppsMap {
  if (!map[appKey]) return map;
  const next: InstalledAppsMap = { ...map };
  delete next[appKey];
  return next;
}

export function matchInstalledRelatedApps(
  relatedApps: readonly RelatedAppRecord[],
): PwaAppKey[] {
  const matched = new Set<PwaAppKey>();

  for (const app of relatedApps) {
    const platform = (app.platform ?? '').trim().toLowerCase();
    if (platform && platform !== 'webapp') continue;

    const rawUrl = (app.url ?? '').trim().toLowerCase();
    const rawId = (app.id ?? '').trim().toLowerCase();

    if (rawUrl) {
      if (
        rawUrl.endsWith('/sales/manifest.webmanifest') ||
        rawUrl === PWA_RELATED_MANIFEST_URLS.sales.toLowerCase()
      ) {
        matched.add('sales');
        continue;
      }
      if (
        rawUrl.endsWith('/admin/manifest.webmanifest') ||
        rawUrl === PWA_RELATED_MANIFEST_URLS.admin.toLowerCase()
      ) {
        matched.add('admin');
        continue;
      }
      if (
        rawUrl.endsWith('/developer/manifest.webmanifest') ||
        rawUrl === PWA_RELATED_MANIFEST_URLS.developer.toLowerCase()
      ) {
        matched.add('developer');
        continue;
      }
      if (
        rawUrl.endsWith('/manifest.webmanifest') ||
        rawUrl === PWA_RELATED_MANIFEST_URLS.public.toLowerCase()
      ) {
        matched.add('public');
        continue;
      }
    }

    if (rawId) {
      if (rawId === '/sales' || rawId.endsWith('/sales')) {
        matched.add('sales');
      } else if (rawId === '/admin' || rawId.endsWith('/admin')) {
        matched.add('admin');
      } else if (rawId === '/developer' || rawId.endsWith('/developer')) {
        matched.add('developer');
      } else if (rawId === '/' || rawId === '') {
        matched.add('public');
      }
    }
  }

  return Array.from(matched);
}

export function resolveAppInstalledStatus(params: {
  appKey: PwaAppKey;
  activeAppKey: PwaAppKey;
  isStandalone: boolean;
  installedApps: InstalledAppsMap;
  hasDeferredPromptForApp: boolean;
}): { installed: boolean; source: PwaInstallSource | null } {
  if (params.isStandalone && params.activeAppKey === params.appKey) {
    return { installed: true, source: 'standalone' };
  }
  if (params.hasDeferredPromptForApp) {
    return { installed: false, source: null };
  }
  const entry = params.installedApps[params.appKey];
  if (entry) {
    return { installed: true, source: entry.source };
  }
  return { installed: false, source: null };
}

export function shouldShowInstallButtonForApp(params: {
  appKey: PwaAppKey;
  activeAppKey: PwaAppKey;
  isStandalone: boolean;
  installedApps: InstalledAppsMap;
  hasDeferredPromptForApp: boolean;
}): boolean {
  if (params.isStandalone) return false;
  return !resolveAppInstalledStatus(params).installed;
}

export function resolveLoginInstallAppKey(
  authMode: 'sales' | 'admin' | 'developer' | 'all' | undefined,
  hostRole?: PwaHostRole,
): PwaAppKey {
  if (authMode === 'sales') return 'sales';
  if (authMode === 'admin') return 'admin';
  if (authMode === 'developer') return 'developer';
  if (hostRole === 'sales') return 'sales';
  if (hostRole === 'admin') return 'admin';
  if (hostRole === 'developer') return 'developer';
  return 'public';
}
