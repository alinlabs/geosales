import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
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
  X,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import {
  completeToastExit,
  computeToastTopOffset,
  enqueueToast,
  INITIAL_TOAST_QUEUE_STATE,
  markToastEntered,
  normalizeToastItem,
  requestToastExit,
  TOAST_ENTER_MS,
  TOAST_EXIT_MS,
  type ToastInput,
  type ToastItem,
  type ToastMediaKind,
  type ToastQueueState,
  type ToastStatus,
} from '@/lib/utilitas/toast-logic';
import { recordLocalNotification } from '@/lib/utilitas/notification-center';

export type { ToastInput, ToastItem, ToastMediaKind, ToastStatus };

export interface RichFeedbackPayload {
  ok: boolean;
  message: string;
  title?: string;
  imageUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  mediaKind?: ToastMediaKind;
  durationMs?: number;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => void;
  dismissToast: (id?: string) => void;
  pushFeedback: (feedback: RichFeedbackPayload) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

type ToastListener = (toast: ToastInput) => void;
let activeToastListener: ToastListener | null = null;

/**
 * Emits a floating toast from anywhere on the client when a mounted ToastProvider is active.
 */
export function emitToast(toast: ToastInput): void {
  activeToastListener?.(toast);
}

const STATUS_BORDER_STYLE: Record<ToastStatus, string> = {
  info: 'border-[var(--warna-border-kuat)]',
  sukses: 'border-emerald-500/45',
  peringatan: 'border-amber-500/50',
  error: 'border-rose-500/50',
};

const STATUS_STRIPE_STYLE: Record<ToastStatus, string> = {
  info: 'bg-[var(--warna-aksen-emas)]',
  sukses: 'bg-emerald-500',
  peringatan: 'bg-amber-500',
  error: 'bg-rose-500',
};

const STATUS_PROGRESS_STYLE: Record<ToastStatus, string> = {
  info: 'bg-[var(--warna-aksen-emas)]',
  sukses: 'bg-emerald-500',
  peringatan: 'bg-amber-500',
  error: 'bg-rose-500',
};

function ToastVisualSlot({ item }: { item: ToastItem }) {
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    setImgBroken(false);
  }, [item.id, item.imageUrl]);

  if (item.imageUrl && !imgBroken) {
    return (
      <div className="relative h-11 w-11 shrink-0">
        <img
          src={item.imageUrl}
          alt={item.fileName || item.title}
          data-testid="toast-image-preview"
          onError={() => setImgBroken(true)}
          className="h-11 w-11 rounded-md border border-[var(--warna-border)] bg-[var(--warna-latar)] object-cover"
        />
        <span
          aria-hidden="true"
          className={cn(
            'absolute -right-1 -bottom-1 inline-flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--warna-permukaan-elevated)] text-white',
            item.status === 'error'
              ? 'bg-rose-500'
              : item.status === 'peringatan'
                ? 'bg-amber-500'
                : item.status === 'info'
                  ? 'bg-[var(--warna-aksen-emas)]'
                  : 'bg-emerald-500',
          )}
        >
          {item.status === 'error' ? (
            <X className="h-2.5 w-2.5" strokeWidth={3} />
          ) : item.status === 'peringatan' ? (
            <AlertTriangle className="h-2.5 w-2.5" strokeWidth={2.5} />
          ) : (
            <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={2.8} />
          )}
        </span>
      </div>
    );
  }

  let badgeClass = 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25';
  let Icon = CheckCircle2;

  if (item.mediaKind === 'pdf') {
    badgeClass = 'bg-red-500/12 text-red-600 dark:text-red-400 border-red-500/30';
    Icon = FileText;
  } else if (item.mediaKind === 'excel') {
    badgeClass = 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    Icon = FileSpreadsheet;
  } else if (item.mediaKind === 'docs') {
    badgeClass = 'bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/30';
    Icon = FileText;
  } else if (item.mediaKind === 'slide') {
    badgeClass = 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/30';
    Icon = Presentation;
  } else if (item.mediaKind === 'image') {
    badgeClass = 'bg-[var(--warna-aksen-emas)]/15 text-[var(--warna-aksen-emas)] border-[var(--warna-aksen-emas)]/35';
    Icon = ImageIcon;
  } else if (item.mediaKind === 'delete') {
    badgeClass =
      item.status === 'error'
        ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/30'
        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25';
    Icon = Trash2;
  } else if (item.mediaKind === 'upload') {
    badgeClass = 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    Icon = UploadCloud;
  } else if (item.mediaKind === 'download') {
    badgeClass = 'bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/30';
    Icon = Download;
  } else if (item.mediaKind === 'update') {
    badgeClass =
      item.status === 'error'
        ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/30'
        : 'bg-[var(--warna-aksen-emas)]/15 text-[var(--warna-aksen-emas)] border-[var(--warna-aksen-emas)]/30';
    Icon = Pencil;
  } else if (item.mediaKind === 'sync') {
    badgeClass = 'bg-[var(--warna-aksen-emas)]/15 text-[var(--warna-aksen-emas)] border-[var(--warna-aksen-emas)]/30';
    Icon = RefreshCw;
  } else if (item.status === 'error') {
    badgeClass = 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/30';
    Icon = XCircle;
  } else if (item.status === 'peringatan') {
    badgeClass = 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/30';
    Icon = AlertTriangle;
  } else if (item.status === 'info') {
    badgeClass = 'bg-[var(--warna-aksen-emas)]/12 text-[var(--warna-aksen-emas)] border-[var(--warna-aksen-emas)]/30';
    Icon = Info;
  }

  return (
    <div
      data-testid="toast-media-badge"
      data-media-kind={item.mediaKind}
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-md border',
        badgeClass,
      )}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
    </div>
  );
}

function measureHeaderBottom(): number | null {
  if (typeof window === 'undefined') return null;
  const headers = Array.from(document.querySelectorAll('header'));
  let maxBottom = 0;
  for (const el of headers) {
    const rect = el.getBoundingClientRect();
    const styles = window.getComputedStyle(el);
    if (styles.display === 'none' || styles.visibility === 'hidden') continue;
    if (rect.height <= 0 || rect.bottom <= 0) continue;
    // Ignore headers scrolled far above the viewport.
    if (rect.bottom > maxBottom && rect.top <= 40) {
      maxBottom = rect.bottom;
    }
  }
  return maxBottom > 0 ? maxBottom : null;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ToastQueueState>(INITIAL_TOAST_QUEUE_STATE);
  const [mounted, setMounted] = useState(false);
  const [paused, setPaused] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const remainingRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);
  const dismissTimerRef = useRef<number | null>(null);
  const phaseTimerRef = useRef<number | null>(null);
  const idCounterRef = useRef(0);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  const clearTimers = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (phaseTimerRef.current !== null) {
      window.clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback((id?: string) => {
    setState((prev) => requestToastExit(prev, id));
  }, []);

  const pushToast = useCallback((input: ToastInput) => {
    idCounterRef.current += 1;
    const id = `toast-${Date.now()}-${idCounterRef.current}`;
    const item = normalizeToastItem(input, id);
    setPaused(false);
    setState((prev) => enqueueToast(prev, item));
    if (input.persist !== false && typeof window !== 'undefined') {
      recordLocalNotification({
        id: item.id,
        title: item.title,
        description: item.description,
        status: item.status,
        mediaKind: item.mediaKind,
        imageUrl: item.imageUrl,
        fileName: item.fileName,
        mimeType: item.mimeType,
        sourcePath: window.location.pathname,
      });
    }
  }, []);

  const pushFeedback = useCallback(
    (feedback: RichFeedbackPayload) => {
      pushToast({
        status: feedback.ok ? 'sukses' : 'error',
        title: feedback.title,
        message: feedback.message,
        imageUrl: feedback.imageUrl,
        fileName: feedback.fileName,
        mimeType: feedback.mimeType,
        mediaKind: feedback.mediaKind,
        durationMs: feedback.durationMs,
      });
    },
    [pushToast],
  );

  // Register global bridge so non-hook utilities can emit standardized toasts.
  useEffect(() => {
    activeToastListener = pushToast;
    return () => {
      if (activeToastListener === pushToast) {
        activeToastListener = null;
      }
    };
  }, [pushToast]);

  // Synchronize container `top` right beneath the visible header (desktop & mobile).
  const syncHostPosition = useCallback(() => {
    const host = hostRef.current;
    if (!host || typeof window === 'undefined') return;
    const isMobile = window.innerWidth < 640;
    const topPx = computeToastTopOffset(measureHeaderBottom(), isMobile);
    host.style.top = `${topPx}px`;
  }, []);

  useLayoutEffect(() => {
    if (!state.active || !mounted) return;
    syncHostPosition();
    window.addEventListener('resize', syncHostPosition);
    window.addEventListener('scroll', syncHostPosition, { passive: true });
    return () => {
      window.removeEventListener('resize', syncHostPosition);
      window.removeEventListener('scroll', syncHostPosition);
    };
  }, [mounted, state.active, syncHostPosition]);

  // Set dynamic animation duration on the bottom progress bar via ref (no inline JSX style).
  useLayoutEffect(() => {
    const bar = progressRef.current;
    if (!bar || !state.active) return;
    bar.style.animationDuration = `${state.active.durationMs}ms`;
  }, [state.active]);

  // Manage enter -> visible -> exit phase transitions cleanly.
  useEffect(() => {
    clearTimers();
    const current = state.active;
    if (!current) return;

    if (state.phase === 'entering') {
      remainingRef.current = current.durationMs;
      phaseTimerRef.current = window.setTimeout(() => {
        setState((prev) => markToastEntered(prev));
      }, TOAST_ENTER_MS);
      return clearTimers;
    }

    if (state.phase === 'exiting') {
      phaseTimerRef.current = window.setTimeout(() => {
        setState((prev) => completeToastExit(prev));
      }, TOAST_EXIT_MS);
      return clearTimers;
    }

    if (state.phase === 'visible' && !paused) {
      startedAtRef.current = Date.now();
      const waitMs = Math.max(400, remainingRef.current);
      dismissTimerRef.current = window.setTimeout(() => {
        setState((prev) => requestToastExit(prev, current.id));
      }, waitMs);
      return clearTimers;
    }

    return clearTimers;
  }, [clearTimers, paused, state.active, state.phase]);

  const handleMouseEnter = () => {
    if (state.phase !== 'visible' || paused) return;
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(400, remainingRef.current - elapsed);
    setPaused(true);
  };

  const handleMouseLeave = () => {
    if (!paused) return;
    setPaused(false);
  };

  const value = useMemo(
    () => ({ pushToast, dismissToast, pushFeedback }),
    [pushToast, dismissToast, pushFeedback],
  );

  const active = state.active;
  const isExiting = state.phase === 'exiting';
  const role =
    active?.status === 'error' || active?.status === 'peringatan'
      ? 'alert'
      : 'status';

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted &&
        active &&
        createPortal(
          <div
            ref={hostRef}
            data-testid="floating-toast-host"
            aria-live={active.status === 'error' ? 'assertive' : 'polite'}
            aria-atomic="true"
            className="pointer-events-none fixed left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] z-[1400] flex justify-end sm:left-auto sm:right-[max(1.25rem,env(safe-area-inset-right))] sm:w-[372px] sm:max-w-[calc(100vw-2.5rem)]"
          >
            <div
              key={active.id}
              role={role}
              data-testid="floating-toast-card"
              data-status={active.status}
              data-phase={state.phase}
              data-media-kind={active.mediaKind}
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
              onFocus={handleMouseEnter}
              onBlur={handleMouseLeave}
              className={cn(
                'gmg-toast-card pointer-events-auto relative w-full overflow-hidden rounded-lg border bg-[var(--warna-permukaan-elevated)] text-[var(--warna-teks-utama)] shadow-[var(--bayangan-elevated)]',
                STATUS_BORDER_STYLE[active.status],
                isExiting ? 'gmg-toast-exit' : 'gmg-toast-enter',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'absolute inset-y-0 left-0 w-1',
                  STATUS_STRIPE_STYLE[active.status],
                )}
              />

              <div className="flex items-start gap-3 py-3 pr-2.5 pl-4">
                <ToastVisualSlot item={active} />

                <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                  <p className="text-[13px] font-semibold leading-snug text-[var(--warna-teks-utama)]">
                    {active.title}
                  </p>
                  {active.description && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-[var(--warna-teks-sekunder)]">
                      {active.description}
                    </p>
                  )}
                  {active.fileName && !active.description?.includes(active.fileName) && (
                    <p className="truncate text-[11px] font-medium text-[var(--warna-teks-muted)]">
                      {active.fileName}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="floating-toast-close"
                  onClick={() => dismissToast(active.id)}
                  aria-label={`Tutup notifikasi ${active.title}`}
                  className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--warna-teks-muted)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] sm:h-7 sm:w-7"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div
                aria-hidden="true"
                className="h-[2px] w-full bg-[var(--warna-border)]/50"
              >
                <div
                  ref={progressRef}
                  className={cn(
                    'gmg-toast-progress h-full w-full',
                    STATUS_PROGRESS_STYLE[active.status],
                  )}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast harus digunakan di dalam ToastProvider');
  }
  return ctx;
}
