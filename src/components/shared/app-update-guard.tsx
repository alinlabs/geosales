import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { RefreshCw, X } from 'lucide-react';
import {
  DEFAULT_APP_VERSION_CHECK_INTERVAL_MS,
  DEFAULT_APP_VERSION_POLL_MS,
  buildHardNavigationUrl,
  canPerformSafeAutoReload,
  forceRefreshToLatestUi,
  isDynamicImportChunkError,
  isNewBuildDetected,
  shouldCheckAppVersion,
} from '@/lib/utilitas/app-version-check';
import { cn } from '@/lib/utilitas/cn';

export const APP_UPDATE_CHECK_EVENT = 'gmg:app-update-check-now';
export const APP_UPDATE_STATUS_EVENT = 'gmg:app-update-status';

export interface AppUpdateStatusDetail {
  currentBuildId: string | null;
  latestBuildId: string | null;
  updateAvailable: boolean;
  lastCheckedAtIso: string | null;
  checking: boolean;
}

interface VersionPayload {
  ok?: boolean;
  buildId?: string;
}

export function triggerAppVersionCheck(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(APP_UPDATE_CHECK_EVENT));
}

export function AppUpdateGuard() {
  const location = useLocation();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const currentBuildRef = useRef<string | null>(null);
  const latestBuildRef = useRef<string | null>(null);
  const etagRef = useRef<string | null>(null);
  const lastCheckedRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const updateAvailableRef = useRef<boolean>(false);

  const emitStatus = useCallback((checking: boolean) => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent<AppUpdateStatusDetail>(APP_UPDATE_STATUS_EVENT, {
        detail: {
          currentBuildId: currentBuildRef.current,
          latestBuildId: latestBuildRef.current,
          updateAvailable: updateAvailableRef.current,
          lastCheckedAtIso: lastCheckedRef.current
            ? new Date(lastCheckedRef.current).toISOString()
            : null,
          checking,
        },
      }),
    );
  }, []);

  const checkVersion = useCallback(
    async (options?: { force?: boolean }) => {
      if (typeof window === 'undefined' || inFlightRef.current) return;
      const isVisible =
        typeof document === 'undefined' || document.visibilityState === 'visible';
      const isOnline =
        typeof navigator === 'undefined' || navigator.onLine !== false;

      if (
        !shouldCheckAppVersion({
          lastCheckedAtMs: lastCheckedRef.current,
          minIntervalMs: DEFAULT_APP_VERSION_CHECK_INTERVAL_MS,
          force: options?.force,
          isDocumentVisible: isVisible,
          isOnline,
        })
      ) {
        return;
      }

      inFlightRef.current = true;
      lastCheckedRef.current = Date.now();
      emitStatus(true);

      try {
        const headers: Record<string, string> = {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
        };
        if (etagRef.current) {
          headers['If-None-Match'] = etagRef.current;
        }

        const resp = await fetch('/api/app-version', {
          method: 'GET',
          cache: 'no-store',
          headers,
        });

        const nextEtag = resp.headers.get('ETag');
        if (nextEtag) {
          etagRef.current = nextEtag;
        }

        if (resp.status === 304 || !resp.ok) {
          return;
        }

        const payload = (await resp.json().catch(() => null)) as VersionPayload | null;
        const remoteBuildId =
          typeof payload?.buildId === 'string' ? payload.buildId.trim() : '';
        if (!remoteBuildId) return;

        latestBuildRef.current = remoteBuildId;
        if (!currentBuildRef.current) {
          currentBuildRef.current = remoteBuildId;
          return;
        }

        if (isNewBuildDetected(currentBuildRef.current, remoteBuildId)) {
          updateAvailableRef.current = true;
          setUpdateAvailable(true);
          setDismissed(false);
        }
      } catch {
        // Abaikan kegagalan jaringan sementara agar tidak mengganggu pengguna
      } finally {
        inFlightRef.current = false;
        emitStatus(false);
      }
    },
    [emitStatus],
  );

  // Initial check + visibility / focus / online / manual check / polling
  useEffect(() => {
    void checkVersion({ force: true });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkVersion();
      }
    };
    const onFocus = () => {
      void checkVersion();
    };
    const onOnline = () => {
      void checkVersion({ force: true });
    };
    const onManualCheck = () => {
      void checkVersion({ force: true });
    };

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkVersion();
      }
    }, DEFAULT_APP_VERSION_POLL_MS);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener(APP_UPDATE_CHECK_EVENT, onManualCheck);

    return () => {
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener(APP_UPDATE_CHECK_EVENT, onManualCheck);
    };
  }, [checkVersion]);

  // Cek versi ringan saat pengguna berpindah route (dibatasi throttle 25 detik)
  useEffect(() => {
    void checkVersion();
  }, [location.pathname, checkVersion]);

  // Auto-reload aman saat chunk lama gagal dimuat (Vite preloadError / dynamic import)
  useEffect(() => {
    const isProtectedPortalArea = () => {
      try {
        const path = window.location.pathname;
        return (
          path === '/admin' ||
          path.startsWith('/admin/') ||
          path === '/sales' ||
          path.startsWith('/sales/') ||
          path === '/developer' ||
          path.startsWith('/developer/')
        );
      } catch {
        return false;
      }
    };

    const handleChunkFailure = (err: unknown) => {
      if (!isDynamicImportChunkError(err)) return;
      if (!isProtectedPortalArea() && canPerformSafeAutoReload()) {
        void forceRefreshToLatestUi(window.location.href);
      } else {
        updateAvailableRef.current = true;
        setUpdateAvailable(true);
        setDismissed(false);
      }
    };

    const onPreloadError = (event: Event) => {
      event.preventDefault();
      if (!isProtectedPortalArea() && canPerformSafeAutoReload()) {
        void forceRefreshToLatestUi(window.location.href);
      } else {
        updateAvailableRef.current = true;
        setUpdateAvailable(true);
        setDismissed(false);
      }
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      handleChunkFailure(event.reason);
    };

    const onError = (event: ErrorEvent) => {
      handleChunkFailure(event.error || event.message);
    };

    window.addEventListener('vite:preloadError', onPreloadError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('error', onError);

    return () => {
      window.removeEventListener('vite:preloadError', onPreloadError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('error', onError);
    };
  }, []);

  // Ketika build baru terdeteksi, klik tautan internal publik memuat ulang dengan bundle terbaru.
  // Di area /admin, navigasi SPA dipertahankan agar sesi header dan pekerjaan pengguna tidak terputus mendadak.
  useEffect(() => {
    if (!updateAvailable) return;

    const onDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const curPath = window.location.pathname;
      if (
        curPath === '/admin' ||
        curPath.startsWith('/admin/') ||
        curPath === '/sales' ||
        curPath.startsWith('/sales/') ||
        curPath === '/developer' ||
        curPath.startsWith('/developer/')
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.hasAttribute('download')) return;
      const targetAttr = anchor.getAttribute('target');
      if (targetAttr && targetAttr !== '_self') return;

      const rawHref = anchor.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      const nextUrl = buildHardNavigationUrl(anchor.href, window.location.origin);
      if (
        !nextUrl ||
        nextUrl === '/admin' ||
        nextUrl.startsWith('/admin/') ||
        nextUrl === '/sales' ||
        nextUrl.startsWith('/sales/') ||
        nextUrl === '/developer' ||
        nextUrl.startsWith('/developer/')
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      setIsRefreshing(true);
      void forceRefreshToLatestUi(nextUrl);
    };

    document.addEventListener('click', onDocumentClick, true);
    return () => {
      document.removeEventListener('click', onDocumentClick, true);
    };
  }, [updateAvailable]);

  if (!updateAvailable || dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="app-update-banner"
      className="fixed right-4 top-4 z-50 flex max-w-sm items-center gap-3 rounded-lg border border-[var(--warna-aksen-emas)]/60 bg-[var(--warna-permukaan)] p-3 shadow-[var(--bayangan-elevated)]"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--warna-aksen-emas-bg)]/15 text-[var(--warna-aksen-emas)]">
        <RefreshCw
          className={cn('h-4 w-4', isRefreshing && 'animate-spin')}
          aria-hidden="true"
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[var(--warna-teks-utama)]">
          Pembaruan tampilan tersedia
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--warna-teks-muted)]">
          Klik tautan menu atau tombol di samping agar selalu memakai versi terbaru.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setIsRefreshing(true);
            void forceRefreshToLatestUi(window.location.href);
          }}
          disabled={isRefreshing}
          className="cursor-pointer rounded-md bg-[var(--warna-aksen-emas)] px-2.5 py-1.5 text-[11px] font-semibold text-[#111316] transition-opacity hover:opacity-90 disabled:opacity-60"
          data-testid="btn-app-update-reload"
        >
          {isRefreshing ? 'Memuat...' : 'Perbarui'}
        </button>
        <button
          type="button"
          aria-label="Tutup pemberitahuan pembaruan"
          onClick={() => setDismissed(true)}
          className="cursor-pointer rounded-md p-1 text-[var(--warna-teks-muted)] hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
