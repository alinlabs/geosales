import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { Download, Share, WifiOff, X } from 'lucide-react';
import {
  PWA_APP_CONFIGS,
  resolvePwaAppForPath,
  type PwaAppConfig,
  type PwaAppKey,
  type PwaHostRole,
} from '@/lib/pwa/pwa-config';
import {
  PlatformInstallLogo,
  detectInstallPlatform,
  type InstallPlatform,
} from './platform-install-logo';
import { cn } from '@/lib/utilitas/cn';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaContextValue {
  currentApp: PwaAppConfig;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  platform: InstallPlatform;
  isOnline: boolean;
  install: () => Promise<boolean>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isAppleTouchDevice = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    ua.includes('macintosh') &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  return isAppleTouchDevice || isIPadOS;
}

function upsertHeadLink(rel: string, href: string) {
  let el = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  if (el.getAttribute('href') !== href) {
    el.setAttribute('href', href);
  }
}

function upsertHeadMeta(name: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.name = name;
    document.head.appendChild(el);
  }
  if (el.getAttribute('content') !== content) {
    el.setAttribute('content', content);
  }
}

export function PwaProvider({
  children,
  hostRole,
}: {
  children: ReactNode;
  hostRole?: PwaHostRole;
}) {
  const location = useLocation();
  const currentApp = useMemo(
    () => resolvePwaAppForPath(location.pathname, hostRole),
    [hostRole, location.pathname],
  );

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>('windows');
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setIsInstalled(detectStandalone());
    setIsIOS(detectIOS());
    setPlatform(detectInstallPlatform());
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayMode = (e: MediaQueryListEvent) => {
      setIsInstalled(e.matches || detectStandalone());
    };
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    mediaQuery.addEventListener?.('change', handleDisplayMode);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      mediaQuery.removeEventListener?.('change', handleDisplayMode);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Synchronize manifest, icons, favicon, meta tags, and scoped service worker on SPA route changes
  useEffect(() => {
    if (typeof document === 'undefined') return;
    upsertHeadLink('icon', currentApp.favicon);
    upsertHeadLink('shortcut icon', currentApp.favicon);
    upsertHeadLink('manifest', currentApp.manifestUrl);
    upsertHeadLink('apple-touch-icon', currentApp.appleTouchIcon);
    upsertHeadMeta('theme-color', currentApp.themeColor);
    upsertHeadMeta('apple-mobile-web-app-title', currentApp.shortName);

    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker
        .register(currentApp.swUrl, { scope: currentApp.swScope })
        .catch(() => {
          // Ignore registration errors in restricted preview/iframe contexts
        });
    }
  }, [currentApp]);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const value = useMemo<PwaContextValue>(
    () => ({
      currentApp,
      isInstallable: Boolean(deferredPrompt),
      isInstalled,
      isIOS,
      platform,
      isOnline,
      install,
    }),
    [currentApp, deferredPrompt, install, isIOS, isInstalled, isOnline, platform],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePWAInstall() {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    return {
      currentApp: PWA_APP_CONFIGS.public,
      isInstallable: false,
      isInstalled: false,
      isIOS: false,
      platform: 'windows' as InstallPlatform,
      isOnline: true,
      install: async () => false,
    };
  }
  return ctx;
}

export function useOnlineStatus(): boolean {
  const ctx = useContext(PwaContext);
  return ctx ? ctx.isOnline : true;
}

export interface PWAInstallButtonProps {
  appKey?: PwaAppKey;
  variant?: 'default' | 'compact' | 'sidebar' | 'link';
  className?: string;
}

export function PWAInstallButton({
  appKey,
  variant = 'default',
  className,
}: PWAInstallButtonProps) {
  const { currentApp, isInstallable, isInstalled, isIOS, install } =
    usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const targetApp = appKey ? PWA_APP_CONFIGS[appKey] : currentApp;

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) return null;

  const canRender = isInstallable || isIOS;
  if (!canRender) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const buttonClasses =
    variant === 'sidebar'
      ? 'flex w-full items-center justify-center gap-2 rounded-md border border-[var(--warna-aksen-emas-bg)]/40 bg-[var(--warna-aksen-emas-bg)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--warna-aksen-emas)] transition-colors hover:bg-[var(--warna-aksen-emas-bg)]/20 cursor-pointer'
      : variant === 'compact'
        ? 'inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] text-[var(--warna-aksen-emas)] transition-colors hover:border-[var(--warna-aksen-emas)]/60 hover:bg-[var(--warna-permukaan-sekunder)] sm:h-9 sm:w-auto sm:gap-1.5 sm:px-2.5 cursor-pointer'
        : variant === 'link'
          ? 'inline-flex items-center gap-1.5 text-xs text-[var(--warna-aksen-emas)] transition-colors hover:text-[var(--warna-aksen-emas-hover)] cursor-pointer'
          : 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-[var(--warna-aksen-emas-bg)]/50 bg-[var(--warna-aksen-emas-bg)]/10 px-3.5 py-2 text-xs font-semibold text-[var(--warna-aksen-emas)] transition-colors hover:bg-[var(--warna-aksen-emas-bg)]/20 cursor-pointer';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={targetApp.installLabel}
        title={targetApp.installLabel}
        data-testid={`pwa-install-btn-${targetApp.key}`}
        className={cn(buttonClasses, className)}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className={variant === 'compact' ? 'hidden sm:inline text-xs font-medium' : undefined}>
          {targetApp.installLabel}
        </span>
      </button>

      {showIOSGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1200] flex items-center justify-center bg-[var(--backdrop-overlay)] p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-ios-guide-title"
          >
            <div className="w-full max-w-sm rounded-xl border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] p-5 shadow-[var(--bayangan-elevated)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={targetApp.appleTouchIcon}
                    alt={`Ikon ${targetApp.name}`}
                    className="h-11 w-11 rounded-lg border border-[var(--warna-border)]"
                  />
                  <div>
                    <h2
                      id="pwa-ios-guide-title"
                      className="text-sm font-semibold text-[var(--warna-teks-utama)]"
                    >
                      Pasang {targetApp.shortName} di iPhone / iPad
                    </h2>
                    <p className="text-xs text-[var(--warna-teks-muted)]">
                      {targetApp.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan instalasi"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--warna-teks-muted)] hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                <li className="flex items-start gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">
                    1
                  </span>
                  <span>
                    Ketuk tombol{' '}
                    <strong className="inline-flex items-center gap-1 text-[var(--warna-teks-utama)]">
                      <Share className="inline h-3.5 w-3.5" aria-hidden="true" />
                      Bagikan (Share)
                    </strong>{' '}
                    pada bilah navigasi Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">
                    2
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih{' '}
                    <strong className="text-[var(--warna-teks-utama)]">
                      Tambah ke Layar Utama (Add to Home Screen)
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">
                    3
                  </span>
                  <span>
                    Ketuk <strong className="text-[var(--warna-teks-utama)]">Tambah</strong> untuk membuka{' '}
                    {targetApp.shortName} sebagai aplikasi mandiri.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-md bg-[var(--warna-aksen-emas-bg)] px-4 py-2 text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] transition-opacity hover:opacity-90 cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="pwa-offline-indicator"
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] z-[1150] flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1c1a16]/95 px-3.5 py-2.5 text-xs font-medium text-amber-300 shadow-[var(--bayangan-elevated)] backdrop-blur-sm sm:right-auto sm:py-2"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
      <span>Mode Offline — Memakai data tersimpan</span>
    </div>
  );
}

export interface InstallAppGuideModalProps {
  open: boolean;
  onClose: () => void;
  appKey?: PwaAppKey;
}

/**
 * Dialog panduan instalasi aplikasi yang menyesuaikan platform perangkat (Windows / Play Store / Apple).
 */
export function InstallAppGuideModal({
  open,
  onClose,
  appKey,
}: InstallAppGuideModalProps) {
  const { currentApp, isInstalled, platform } = usePWAInstall();
  const targetApp = appKey ? PWA_APP_CONFIGS[appKey] : currentApp;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const heading = isInstalled
    ? 'Aplikasi Sudah Terpasang'
    : platform === 'ios'
      ? 'Pasang di iPhone / iPad'
      : platform === 'android'
        ? 'Pasang di Android'
        : 'Pasang di Desktop Windows';

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-end justify-center bg-[var(--backdrop-overlay)] p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-app-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-t-2xl rounded-b-none border border-b-0 border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[var(--bayangan-elevated)] sm:rounded-xl sm:border-b sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-utama)]">
              <PlatformInstallLogo platform={platform} className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="install-app-guide-title"
                className="text-sm font-semibold text-[var(--warna-teks-utama)]"
              >
                {heading}
              </h2>
              <p className="truncate text-xs text-[var(--warna-teks-muted)]">
                {targetApp.key === 'public' ? targetApp.name : 'Geo Sales'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan instalasi"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--warna-teks-muted)] hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] sm:h-8 sm:w-8 sm:rounded-md"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isInstalled ? (
          <p className="mt-4 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
            {targetApp.shortName} sudah berjalan sebagai aplikasi terpasang di perangkat ini.
          </p>
        ) : platform === 'ios' ? (
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">1</span>
              <span>Ketuk tombol <strong className="inline-flex items-center gap-1 text-[var(--warna-teks-utama)]"><Share className="inline h-3.5 w-3.5" aria-hidden="true" /> Bagikan (Share)</strong> di bilah Safari.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">2</span>
              <span>Pilih <strong className="text-[var(--warna-teks-utama)]">Tambah ke Layar Utama</strong>.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">3</span>
              <span>Ketuk <strong className="text-[var(--warna-teks-utama)]">Tambah</strong> untuk menyelesaikan instalasi.</span>
            </li>
          </ol>
        ) : platform === 'android' ? (
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">1</span>
              <span>Ketuk menu titik tiga pada browser Chrome di ponsel Anda.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">2</span>
              <span>Pilih <strong className="text-[var(--warna-teks-utama)]">Instal aplikasi</strong> atau <strong className="text-[var(--warna-teks-utama)]">Tambahkan ke layar utama</strong>.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">3</span>
              <span>Konfirmasi <strong className="text-[var(--warna-teks-utama)]">Instal</strong> untuk membuka langsung dari beranda.</span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">1</span>
              <span>Buka halaman ini menggunakan Google Chrome atau Microsoft Edge di Windows.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">2</span>
              <span>Klik ikon <strong className="text-[var(--warna-teks-utama)]">Instal aplikasi</strong> di sisi kanan bilah alamat browser.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--warna-permukaan-sekunder)] text-[11px] font-semibold text-[var(--warna-aksen-emas)]">3</span>
              <span>Klik <strong className="text-[var(--warna-teks-utama)]">Instal</strong> agar {targetApp.key === 'public' ? targetApp.name : 'Geo Sales'} muncul sebagai aplikasi Windows mandiri.</span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-11 w-full cursor-pointer rounded-md bg-[var(--warna-aksen-emas-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--warna-aksen-emas-teks-atas)] transition-opacity hover:opacity-90 sm:min-h-0 sm:py-2 sm:text-xs"
        >
          Mengerti
        </button>
      </div>
    </div>,
    document.body,
  );
}
