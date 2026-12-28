/**
 * Logika murni dan utilitas klien untuk deteksi otomatis pembaruan UI (build baru)
 * agar pengguna tidak terjebak di cache lama dan tampilan otomatis diperbarui
 * ketika berpindah halaman / mengklik tautan / kembali ke tab.
 */

export const DEFAULT_APP_VERSION_CHECK_INTERVAL_MS = 25_000;
export const DEFAULT_APP_VERSION_POLL_MS = 90_000;
export const RELOAD_GUARD_STORAGE_KEY = 'gmg_ui_auto_reload_guard_v1';
export const RELOAD_GUARD_COOLDOWN_MS = 15_000;

export interface AppVersionCheckState {
  currentBuildId: string | null;
  latestBuildId: string | null;
  updateAvailable: boolean;
  lastCheckedAtMs: number;
}

export function isNewBuildDetected(
  currentBuildId: string | null | undefined,
  remoteBuildId: string | null | undefined,
): boolean {
  const cur = (currentBuildId ?? '').trim();
  const rem = (remoteBuildId ?? '').trim();
  if (!cur || !rem) return false;
  return cur !== rem;
}

export function shouldCheckAppVersion(params: {
  lastCheckedAtMs: number;
  nowMs?: number;
  minIntervalMs?: number;
  force?: boolean;
  isDocumentVisible?: boolean;
  isOnline?: boolean;
}): boolean {
  if (params.isOnline === false) return false;
  if (params.force) return true;
  if (params.isDocumentVisible === false) return false;
  const nowMs = params.nowMs ?? Date.now();
  const minIntervalMs = params.minIntervalMs ?? DEFAULT_APP_VERSION_CHECK_INTERVAL_MS;
  return nowMs - params.lastCheckedAtMs >= minIntervalMs;
}

export function shouldAutoReloadForChunkError(params: {
  lastReloadAtMs: number | null;
  nowMs?: number;
  cooldownMs?: number;
}): boolean {
  if (!params.lastReloadAtMs || !Number.isFinite(params.lastReloadAtMs)) {
    return true;
  }
  const nowMs = params.nowMs ?? Date.now();
  const cooldownMs = params.cooldownMs ?? RELOAD_GUARD_COOLDOWN_MS;
  return nowMs - params.lastReloadAtMs >= cooldownMs;
}

export function isDynamicImportChunkError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  if (!msg) return false;
  return (
    /failed to fetch dynamically imported module/i.test(msg) ||
    /importing a module script failed/i.test(msg) ||
    /loading chunk [\w-]+ failed/i.test(msg) ||
    /loading css chunk/i.test(msg)
  );
}

export function buildHardNavigationUrl(
  rawHref: string,
  currentOrigin: string,
): string | null {
  try {
    const parsed = new URL(rawHref, currentOrigin);
    if (parsed.origin !== currentOrigin) return null;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function canPerformSafeAutoReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(RELOAD_GUARD_STORAGE_KEY);
    const lastMs = raw ? Number(raw) : null;
    return shouldAutoReloadForChunkError({ lastReloadAtMs: lastMs });
  } catch {
    return true;
  }
}

export function markAutoReloadExecuted(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(RELOAD_GUARD_STORAGE_KEY, String(Date.now()));
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

/**
 * Menghapus cache service worker/CacheStorage lama bila ada, lalu memuat ulang
 * dengan URL target agar browser langsung menarik bundle UI terbaru.
 */
export async function forceRefreshToLatestUi(targetHref?: string): Promise<void> {
  if (typeof window === 'undefined') return;
  markAutoReloadExecuted();

  try {
    if ('caches' in window && typeof window.caches?.keys === 'function') {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof navigator.serviceWorker.getRegistrations === 'function'
    ) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
    }
  } catch {
    // Abaikan kegagalan pembersihan cache opsional
  }

  const dest = targetHref
    ? buildHardNavigationUrl(targetHref, window.location.origin)
    : null;
  if (dest) {
    window.location.assign(dest);
  } else {
    window.location.reload();
  }
}
