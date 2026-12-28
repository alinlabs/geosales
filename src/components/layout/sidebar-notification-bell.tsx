import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate, useRouteLoaderData } from 'react-router';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Info,
  Pencil,
  Presentation,
  RefreshCw,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import {
  NOTIFICATION_CENTER_EVENT,
  NOTIFICATION_CENTER_STORAGE_KEY,
  countUnreadNotifications,
  formatRelativeTimeId,
  getNotificationSourceLabel,
  markAllNotificationsRead,
  markNotificationRead,
  readLocalNotifications,
  saveLocalNotifications,
  type LocalNotificationRecord,
} from '@/lib/utilitas/notification-center';
import { cn } from '@/lib/utilitas/cn';
import { resolvePortalHref } from '@/lib/keamanan/portal-paths';
import type { HostRole } from '@/lib/keamanan/admin-host';

export function useLocalNotifications() {
  const [items, setItems] = useState<LocalNotificationRecord[]>([]);

  useEffect(() => {
    setItems(readLocalNotifications());

    const handleCustom = (event: Event) => {
      const custom = event as CustomEvent<LocalNotificationRecord[]>;
      if (Array.isArray(custom.detail)) {
        setItems(custom.detail);
      } else {
        setItems(readLocalNotifications());
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === NOTIFICATION_CENTER_STORAGE_KEY) {
        setItems(readLocalNotifications());
      }
    };

    window.addEventListener(NOTIFICATION_CENTER_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(NOTIFICATION_CENTER_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const unreadCount = countUnreadNotifications(items);

  return { items, unreadCount };
}

export function NotificationVisualBadge({
  item,
  size = 'sm',
}: {
  item: Pick<
    LocalNotificationRecord,
    'status' | 'mediaKind' | 'imageUrl' | 'fileName' | 'title'
  >;
  size?: 'sm' | 'md';
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [item.imageUrl]);

  const boxClass = size === 'md' ? 'h-10 w-10' : 'h-8 w-8';
  const iconClass = size === 'md' ? 'h-4.5 w-4.5' : 'h-4 w-4';

  if (item.imageUrl && !broken) {
    return (
      <img
        src={item.imageUrl}
        alt={item.fileName || item.title}
        onError={() => setBroken(true)}
        className={cn(
          boxClass,
          'shrink-0 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] object-cover',
        )}
      />
    );
  }

  let badgeClass =
    'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25';
  let Icon = CheckCircle2;

  if (item.mediaKind === 'pdf') {
    badgeClass =
      'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/30';
    Icon = FileText;
  } else if (item.mediaKind === 'excel') {
    badgeClass =
      'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    Icon = FileSpreadsheet;
  } else if (item.mediaKind === 'docs') {
    badgeClass =
      'bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/30';
    Icon = FileText;
  } else if (item.mediaKind === 'slide') {
    badgeClass =
      'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/30';
    Icon = Presentation;
  } else if (item.mediaKind === 'image') {
    badgeClass =
      'bg-[var(--warna-aksen-emas)]/15 text-[var(--warna-aksen-emas)] border-[var(--warna-aksen-emas)]/35';
    Icon = ImageIcon;
  } else if (item.mediaKind === 'delete') {
    badgeClass =
      item.status === 'error'
        ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/30'
        : 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/30';
    Icon = Trash2;
  } else if (item.mediaKind === 'upload') {
    badgeClass =
      'bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/30';
    Icon = UploadCloud;
  } else if (item.mediaKind === 'download') {
    badgeClass =
      'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 border-indigo-500/30';
    Icon = Download;
  } else if (item.mediaKind === 'update') {
    badgeClass =
      'bg-[var(--warna-aksen-emas)]/15 text-[var(--warna-aksen-emas)] border-[var(--warna-aksen-emas)]/35';
    Icon = Pencil;
  } else if (item.mediaKind === 'sync') {
    badgeClass =
      'bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/30';
    Icon = RefreshCw;
  } else if (item.status === 'error') {
    badgeClass =
      'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/30';
    Icon = XCircle;
  } else if (item.status === 'peringatan') {
    badgeClass =
      'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/30';
    Icon = AlertTriangle;
  } else if (item.status === 'info') {
    badgeClass =
      'bg-[var(--warna-aksen-emas)]/15 text-[var(--warna-aksen-emas)] border-[var(--warna-aksen-emas)]/35';
    Icon = Info;
  }

  return (
    <span
      className={cn(
        boxClass,
        badgeClass,
        'inline-flex shrink-0 items-center justify-center rounded-md border',
      )}
      aria-hidden="true"
    >
      <Icon className={iconClass} />
    </span>
  );
}

export const FLOATING_POPUP_OPEN_EVENT = 'gmg:floating-popup-open';

const FLOATING_POPUP_SELECTOR =
  '[role="menu"], [role="listbox"], [role="dialog"], [aria-modal="true"], [data-floating-popup="true"]';

function containsNewFloatingPopup(
  addedNodes: NodeList,
  ownCard: HTMLElement | null,
): boolean {
  for (let i = 0; i < addedNodes.length; i += 1) {
    const node = addedNodes[i];
    if (!(node instanceof Element)) continue;
    if (ownCard && (node === ownCard || ownCard.contains(node))) continue;
    if (node.getAttribute('data-testid') === 'sidebar-notification-popover') {
      continue;
    }
    if (node.matches(FLOATING_POPUP_SELECTOR)) return true;
    const nested = node.querySelector(FLOATING_POPUP_SELECTOR);
    if (
      nested &&
      nested !== ownCard &&
      !ownCard?.contains(nested) &&
      nested.getAttribute('data-testid') !== 'sidebar-notification-popover'
    ) {
      return true;
    }
  }
  return false;
}

export interface SidebarNotificationBellProps {
  onNavigate?: () => void;
  tone?: 'default' | 'onRed';
}

export function SidebarNotificationBell({
  onNavigate,
  tone = 'default',
}: SidebarNotificationBellProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const rootData = useRouteLoaderData('root') as { hostRole?: HostRole } | undefined;
  const hostRole = rootData?.hostRole;
  const { items, unreadCount } = useLocalNotifications();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const prevRouteRef = useRef(`${location.pathname}${location.search}`);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Tutup otomatis ketika rute/query berpindah
  useEffect(() => {
    const nextRoute = `${location.pathname}${location.search}`;
    if (prevRouteRef.current !== nextRoute) {
      prevRouteRef.current = nextRoute;
      setOpen(false);
    }
  }, [location.pathname, location.search]);

  const syncPosition = useCallback(() => {
    const trigger = triggerRef.current;
    const card = cardRef.current;
    if (!trigger || !card || typeof window === 'undefined') return;

    const rect = trigger.getBoundingClientRect();
    const vv = window.visualViewport;
    const vTop = vv ? Math.max(0, vv.offsetTop) : 0;
    const vLeft = vv ? Math.max(0, vv.offsetLeft) : 0;
    const vw = vv ? vv.width : window.innerWidth;
    const vh = vv ? vv.height : window.innerHeight;
    const cardWidth = Math.min(340, vw - 24);
    card.style.width = `${cardWidth}px`;

    // Pada desktop letakkan di samping kanan header sidebar (mudah dijangkau & tidak menutupi menu)
    if (vw >= 1024) {
      const left = Math.min(vLeft + vw - cardWidth - 12, Math.max(vLeft + 12, rect.right + 12));
      const top = Math.min(vTop + vh - 180, Math.max(vTop + 12, rect.top));
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
    } else {
      // Pada mobile letakkan tepat di bawah header drawer, sejajar aman di dalam layar
      const left = Math.min(
        vLeft + vw - cardWidth - 12,
        Math.max(vLeft + 12, rect.left - cardWidth + rect.width),
      );
      const top = Math.min(vTop + vh - 200, Math.max(vTop + 12, rect.bottom + 8));
      card.style.left = `${Math.max(vLeft + 12, left)}px`;
      card.style.top = `${top}px`;
    }
  }, []);

  useLayoutEffect(() => {
    if (!open || !mounted) return;
    syncPosition();
  }, [open, mounted, syncPosition]);

  useEffect(() => {
    if (!open) return;

    window.dispatchEvent(
      new CustomEvent(FLOATING_POPUP_OPEN_EVENT, {
        detail: 'sidebar-notification-bell',
      }),
    );

    const isInsideSelf = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false;
      return Boolean(
        triggerRef.current?.contains(target) || cardRef.current?.contains(target),
      );
    };

    const isInsideCard = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false;
      return Boolean(cardRef.current?.contains(target));
    };

    // Capture phase menangkap klik luar meski handler menu lain memanggil stopPropagation
    const handlePointerDown = (event: PointerEvent) => {
      if (!isInsideSelf(event.target)) {
        setOpen(false);
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (!isInsideSelf(event.target)) {
        setOpen(false);
      }
    };

    // Tutup otomatis saat halaman/kontainer luar discroll atau di-wheel, tetap izinkan scroll internal daftar notifikasi
    const handleScroll = (event: Event) => {
      if (!isInsideCard(event.target)) {
        setOpen(false);
      }
    };

    const handleWheel = (event: WheelEvent) => {
      if (!isInsideCard(event.target)) {
        setOpen(false);
      }
    };

    const handleResize = () => {
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleOtherPopupOpen = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (custom.detail !== 'sidebar-notification-bell') {
        setOpen(false);
      }
    };

    const observer =
      typeof MutationObserver !== 'undefined' && document.body
        ? new MutationObserver((mutations) => {
            for (const mutation of mutations) {
              if (
                mutation.addedNodes.length > 0 &&
                containsNewFloatingPopup(mutation.addedNodes, cardRef.current)
              ) {
                setOpen(false);
                break;
              }
            }
          })
        : null;

    observer?.observe(document.body, { childList: true, subtree: true });

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('focusin', handleFocusIn, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('wheel', handleWheel, { capture: true, passive: true });
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener(FLOATING_POPUP_OPEN_EVENT, handleOtherPopupOpen);

    return () => {
      observer?.disconnect();
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('focusin', handleFocusIn, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('wheel', handleWheel, true);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener(FLOATING_POPUP_OPEN_EVENT, handleOtherPopupOpen);
    };
  }, [open]);

  const recentItems = items.slice(0, 6);

  function handleMarkAllRead() {
    saveLocalNotifications(markAllNotificationsRead(items));
  }

  function handleOpenItem(item: LocalNotificationRecord) {
    saveLocalNotifications(markNotificationRead(items, item.id));
    setOpen(false);
    onNavigate?.();
    if (item.sourcePath) {
      navigate(resolvePortalHref(item.sourcePath, hostRole));
    } else {
      navigate(resolvePortalHref('/admin/notifikasi', hostRole));
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Buka notifikasi (${unreadCount} belum dibaca)`
            : 'Buka notifikasi'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="sidebar-notification-bell"
        className={cn(
          'relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border p-0 transition-colors',
          tone === 'onRed'
            ? open
              ? 'border-white/50 bg-white/20 text-white'
              : 'border-transparent text-white/90 hover:border-white/30 hover:bg-white/15 hover:text-white'
            : open
              ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas-bg)]/15 text-[var(--warna-aksen-emas)]'
              : 'border-transparent text-[var(--warna-teks-sekunder)] hover:border-[var(--warna-border)] hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)]',
        )}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-testid="sidebar-notification-badge"
            className={cn(
              'absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums',
              tone === 'onRed'
                ? 'bg-white text-[var(--warna-header-bg)]'
                : 'bg-[var(--warna-aksen-emas)] text-white',
            )}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            ref={cardRef}
            role="dialog"
            aria-label="Kartu notifikasi terbaru"
            data-testid="sidebar-notification-popover"
            data-floating-popup="true"
            className="fixed z-[1280] flex max-h-[min(460px,calc(100dvh-24px))] flex-col overflow-hidden rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-elevated)] text-[var(--warna-teks-utama)] shadow-[var(--bayangan-elevated)]"
          >
            {/* Header Floating Card */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--warna-border)] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Notifikasi
                </span>
                {unreadCount > 0 && (
                  <span className="rounded bg-[var(--warna-aksen-emas-bg)]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warna-aksen-emas)] tabular-nums">
                    {unreadCount} baru
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  data-testid="popover-mark-all-read"
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[var(--warna-aksen-emas)] hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tandai dibaca</span>
                </button>
              )}
            </div>

            {/* Daftar Notifikasi Terbaru */}
            <div className="gmg-layout-scroll min-h-0 flex-1 overflow-y-auto">
              {recentItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
                  <Bell
                    className="h-7 w-7 text-[var(--warna-teks-muted)]/60"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-xs font-medium text-[var(--warna-teks-sekunder)]">
                    Belum ada notifikasi lokal
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--warna-teks-muted)]">
                    Aktivitas simpan, unggah, dan hapus akan otomatis muncul di sini.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--warna-border)]">
                  {recentItems.map((item) => {
                    const sourceLabel = getNotificationSourceLabel(item.sourcePath);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleOpenItem(item)}
                          data-testid="popover-notification-item"
                          className={cn(
                            'flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--warna-permukaan-sekunder)]',
                            !item.read && 'bg-[var(--warna-aksen-emas-bg)]/[0.06]',
                          )}
                        >
                          <NotificationVisualBadge item={item} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className={cn(
                                  'truncate text-xs leading-snug',
                                  item.read
                                    ? 'font-medium text-[var(--warna-teks-sekunder)]'
                                    : 'font-semibold text-[var(--warna-teks-utama)]',
                                )}
                              >
                                {item.title}
                              </p>
                              {!item.read && (
                                <span
                                  aria-label="Belum dibaca"
                                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--warna-aksen-emas)]"
                                />
                              )}
                            </div>
                            {item.description && (
                              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--warna-teks-muted)]">
                                {item.description}
                              </p>
                            )}
                            <p className="mt-1 text-[10px] text-[var(--warna-teks-muted)]">
                              {formatRelativeTimeId(item.createdAtIso)}
                              {sourceLabel ? ` · ${sourceLabel}` : ''}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer menuju halaman notifikasi penuh */}
            <Link
              to="/admin/notifikasi"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              data-testid="popover-view-all-notifications"
              className="flex shrink-0 items-center justify-center gap-1.5 border-t border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-3.5 py-2.5 text-xs font-semibold text-[var(--warna-aksen-emas)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)]"
            >
              <span>Lihat Semua Notifikasi</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>,
          document.body,
        )}
    </>
  );
}
