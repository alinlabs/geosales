import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import {
  classifyFieldHint,
  normalizeInlineHint,
  parseFieldLabel,
} from '@/lib/utilitas/field-label';
import { getVisualViewportMetrics } from '@/lib/utilitas/visual-viewport';

export interface FieldLabelProps {
  htmlFor: string;
  label: string;
  /** Optional short label text placed on the right side of the title (e.g. "Opsional", "Min. 8 karakter"). */
  labelMeta?: string;
  /** Helper text: short text sits inline on the right of the title; longer text sits inside a "?" circle popover beside the title. */
  hint?: string;
  /** Explicit element rendered at the right side of the label row (e.g. counters or quick actions). */
  labelAction?: ReactNode;
  required?: boolean;
  size?: 'sm' | 'md';
  tone?: 'secondary' | 'muted';
  className?: string;
  tooltipId?: string;
}

interface PopoverCoords {
  top: number;
  left: number;
  openUpward: boolean;
}

export function FieldLabel({
  htmlFor,
  label,
  labelMeta,
  hint,
  labelAction,
  required = false,
  size = 'md',
  tone = 'muted',
  className,
  tooltipId,
}: FieldLabelProps) {
  const generatedTooltipId = useId();
  const resolvedTooltipId = tooltipId ?? generatedTooltipId;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const parsed = parseFieldLabel(label, labelMeta);
  const hintPlacement = classifyFieldHint(hint, parsed.trailingMeta);
  const tooltipText = hintPlacement === 'tooltip' ? hint?.trim() ?? '' : '';
  const inlineMeta =
    parsed.trailingMeta ??
    (hintPlacement === 'inline' && hint ? normalizeInlineHint(hint) : null);

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vp = getVisualViewportMetrics();
    const popoverWidth = Math.min(280, vp.width - 24);
    const spaceAbove = rect.top - vp.top - 12;
    const openUpward = spaceAbove >= 84 || rect.bottom + 96 > vp.bottom;
    const rawLeft = rect.left + rect.width / 2 - popoverWidth / 2;
    const left = Math.max(
      vp.left + 12,
      Math.min(rawLeft, vp.right - popoverWidth - 12),
    );
    setCoords({
      top: openUpward ? rect.top - 8 : rect.bottom + 8,
      left,
      openUpward,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updateCoords();

    function handleViewportChange() {
      updateCoords();
    }
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setPinned(false);
      setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPinned(false);
        setOpen(false);
      }
    }

    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updateCoords]);

  const isCompact = size === 'sm';
  const hasRightSlot = Boolean(inlineMeta || labelAction);

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="inline-flex min-w-0 items-center gap-1.5">
        <label
          htmlFor={htmlFor}
          className={cn(
            'truncate',
            isCompact ? 'text-[11px]' : 'text-xs',
            tone === 'secondary'
              ? 'font-medium text-[var(--warna-teks-sekunder)]'
              : 'font-normal text-[var(--warna-teks-muted)]',
            className,
          )}
        >
          {parsed.title}
          {required && (
            <span
              className="ml-1 text-[var(--warna-aksen-emas)]"
              aria-hidden="true"
            >
              *
            </span>
          )}
        </label>

        {tooltipText && (
          <button
            ref={triggerRef}
            type="button"
            aria-label={`Informasi ${parsed.title}`}
            aria-expanded={open}
            aria-describedby={open ? resolvedTooltipId : undefined}
            data-testid="field-info-trigger"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setPinned((prev) => {
                const next = !prev;
                setOpen(next);
                return next;
              });
            }}
            onMouseEnter={() => {
              setOpen(true);
            }}
            onMouseLeave={() => {
              if (!pinned) setOpen(false);
            }}
            onFocus={() => {
              setOpen(true);
            }}
            onBlur={() => {
              if (!pinned) setOpen(false);
            }}
            className={cn(
              '-m-1.5 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--warna-aksen-emas)] sm:m-0 sm:h-4 sm:w-4',
              open
                ? 'text-[var(--warna-aksen-emas)]'
                : 'text-[var(--warna-teks-muted)] hover:text-[var(--warna-aksen-emas)]',
            )}
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {hasRightSlot && (
        <div className="flex shrink-0 items-center gap-2">
          {inlineMeta && (
            <span
              className={cn(
                'font-normal tabular-nums text-[var(--warna-teks-muted)]',
                isCompact ? 'text-[10px]' : 'text-[11px]',
              )}
              data-testid="field-label-meta"
            >
              {inlineMeta}
            </span>
          )}
          {labelAction}
        </div>
      )}

      {mounted &&
        open &&
        tooltipText &&
        coords &&
        createPortal(
          <div
            ref={popoverRef}
            id={resolvedTooltipId}
            role="tooltip"
            data-testid="field-info-popover"
            style={{
              position: 'fixed',
              top: coords.openUpward ? undefined : `${coords.top}px`,
              bottom: coords.openUpward
                ? `${window.innerHeight - coords.top}px`
                : undefined,
              left: `${coords.left}px`,
              maxWidth: '280px',
              zIndex: 1360,
            }}
            className="pointer-events-auto rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-elevated)] px-3 py-2 text-xs leading-relaxed text-[var(--warna-teks-sekunder)] shadow-[var(--bayangan-elevated)]"
          >
            {tooltipText}
          </div>,
          document.body,
        )}
    </div>
  );
}
