import { useCallback, useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import {
  classifyFieldHint,
  normalizeInlineHint,
  parseFieldLabel,
} from '@/lib/utilitas/field-label';
import { getVisualViewportMetrics } from '@/lib/utilitas/visual-viewport';

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  labelMeta?: string;
  hint?: string;
  error?: string;
}

export function Checkbox({
  label,
  labelMeta,
  hint,
  error,
  id,
  required,
  className,
  ...props
}: CheckboxProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;
  const tooltipId = `${checkboxId}-tooltip`;
  const errorId = error ? `${checkboxId}-error` : undefined;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; openUpward: boolean } | null>(null);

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
    const openUpward = rect.top - vp.top > 96;
    const left = Math.max(
      vp.left + 12,
      Math.min(rect.left + rect.width / 2 - popoverWidth / 2, vp.right - popoverWidth - 12),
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
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setPinned(false);
      setOpen(false);
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false);
        setOpen(false);
      }
    };
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords, true);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, updateCoords]);

  return (
    <div className="space-y-1">
      <div className="flex min-h-10 items-start gap-3 py-1 sm:min-h-0 sm:py-0">
        <input
          id={checkboxId}
          type="checkbox"
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={cn(
            'mt-1 h-[18px] w-[18px] shrink-0 cursor-pointer rounded border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] accent-[var(--warna-aksen-emas-bg)] sm:h-4 sm:w-4',
            className,
          )}
          {...props}
        />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
          <label
            htmlFor={checkboxId}
            className="cursor-pointer select-none text-sm leading-relaxed text-[var(--warna-teks-sekunder)]"
          >
            {parsed.title}
            {required && (
              <span className="ml-1 text-[var(--warna-aksen-emas)]" aria-hidden="true">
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
              aria-describedby={open ? tooltipId : undefined}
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
              onMouseEnter={() => setOpen(true)}
              onMouseLeave={() => {
                if (!pinned) setOpen(false);
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => {
                if (!pinned) setOpen(false);
              }}
              className="-m-1.5 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--warna-teks-muted)] transition-colors hover:text-[var(--warna-aksen-emas)] sm:m-0 sm:h-4 sm:w-4"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {inlineMeta && (
            <span className="text-[11px] font-normal text-[var(--warna-teks-muted)]">
              {inlineMeta}
            </span>
          )}
        </div>
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="pl-7 text-xs font-medium text-[var(--warna-error)]"
        >
          {error}
        </p>
      )}
      {mounted &&
        open &&
        tooltipText &&
        coords &&
        createPortal(
          <div
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            data-testid="field-info-popover"
            style={{
              position: 'fixed',
              top: coords.openUpward ? undefined : `${coords.top}px`,
              bottom: coords.openUpward ? `${window.innerHeight - coords.top}px` : undefined,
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
