import { useCallback, useEffect, useLayoutEffect, type RefObject } from 'react';
import {
  installAdminFetchAuthBridge,
  syncClientAdminSession,
} from '@/lib/keamanan/admin-session-client';
import { ensureDevSandboxSeeded } from '@/lib/dev-sandbox/idb-store';
import {
  isDevSandboxRuntimeAllowed,
  isTempDevSandboxUser,
  setDevSandboxSession,
} from '@/lib/dev-sandbox/sandbox-config';
import { logDiagWarn } from '@/lib/utilitas/dev-logger';
import type { AdminLayoutUser } from './admin-layout-types';
import { FLOATING_POPUP_OPEN_EVENT } from './sidebar-notification-bell';

export function useAdminLayoutSessionSync(user: AdminLayoutUser) {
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
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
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
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (Date.now() - lastRefreshMs < MIN_REFRESH_INTERVAL_MS) return;
      lastRefreshMs = Date.now();
      runSessionSync();
    };

    const intervalId = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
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
}

export function useHeaderFilterPopup(params: {
  filterOpen: boolean;
  setFilterOpen: (val: boolean) => void;
  filterPopupId: string;
  filterToggleRef: RefObject<HTMLButtonElement | null>;
  filterContainerRef: RefObject<HTMLDivElement | null>;
  filterPanelRef: RefObject<HTMLDivElement | null>;
  setFilterCoords: (coords: { top: number; right: number }) => void;
}) {
  const {
    filterOpen,
    setFilterOpen,
    filterPopupId,
    filterToggleRef,
    filterContainerRef,
    filterPanelRef,
    setFilterCoords,
  } = params;

  const updateFilterCoords = useCallback(() => {
    const el = filterToggleRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    setFilterCoords({
      top: Math.round(rect.bottom + 10),
      right: Math.max(8, Math.round(window.innerWidth - rect.right)),
    });
  }, [filterToggleRef, setFilterCoords]);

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
  }, [filterOpen, filterPopupId, filterContainerRef, filterPanelRef, setFilterOpen]);
}
