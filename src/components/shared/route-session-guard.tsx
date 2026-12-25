import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  isRunningInIframe,
  readSavedAppRoute,
  saveAppRoute,
  shouldRestoreSavedRouteOnBoot,
} from '@/lib/utilitas/route-persistence';

/**
 * Menyimpan rute aktif ke sessionStorage agar saat halaman di-refresh di dalam
 * preview/iframe yang selalu memuat ulang dari "/", pengguna otomatis kembali
 * ke halaman terakhir yang sedang dibuka beserta parameter query & hash-nya.
 * Klik eksplisit ke tautan Beranda ("/") akan memperbarui rute terakhir ke "/".
 */
export function RouteSessionGuard() {
  const location = useLocation();
  const navigate = useNavigate();
  const bootEvaluatedRef = useRef(false);
  const restoringTargetRef = useRef<string | null>(null);
  const explicitHomeClickRef = useRef(false);

  // Deteksi klik eksplisit ke tautan Beranda ("/") agar pengguna tetap bisa kembali ke beranda
  useEffect(() => {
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
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const targetAttr = anchor.getAttribute('target');
      if (targetAttr && targetAttr !== '_self') return;

      try {
        const parsed = new URL(anchor.href, window.location.origin);
        if (parsed.origin !== window.location.origin) return;
        if (parsed.pathname === '/' && !parsed.search && !parsed.hash) {
          explicitHomeClickRef.current = true;
          saveAppRoute('/', '', '');
        } else {
          explicitHomeClickRef.current = false;
        }
      } catch {
        // Abaikan tautan tidak valid
      }
    };

    document.addEventListener('click', onDocumentClick, true);
    return () => {
      document.removeEventListener('click', onDocumentClick, true);
    };
  }, []);

  useEffect(() => {
    const currentRoute = `${location.pathname}${location.search}${location.hash}`;

    if (!bootEvaluatedRef.current) {
      bootEvaluatedRef.current = true;
      const savedRoute = readSavedAppRoute();
      const targetToRestore = shouldRestoreSavedRouteOnBoot({
        currentRoute,
        savedRoute,
        isInIframe: isRunningInIframe(),
        explicitHomeNavigation: explicitHomeClickRef.current,
      });

      if (targetToRestore) {
        restoringTargetRef.current = targetToRestore;
        navigate(targetToRestore, { replace: true });
        return;
      }
    }

    if (restoringTargetRef.current) {
      // Tunggu sampai rute pemulihan benar-benar termuat (atau dialihkan ke auth=login)
      if (
        currentRoute === restoringTargetRef.current ||
        currentRoute.startsWith('/auth') ||
        currentRoute.startsWith('/login') ||
        currentRoute.startsWith('/admin?auth=login')
      ) {
        restoringTargetRef.current = null;
      } else {
        return;
      }
    }

    saveAppRoute(location.pathname, location.search, location.hash);
  }, [location.hash, location.pathname, location.search, navigate]);

  return null;
}
