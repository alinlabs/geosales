import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type InputEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utilitas/cn';
import { computeTextareaAutoHeight } from '@/lib/utilitas/textarea-height';
import { FieldLabel } from './field-label';

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  labelMeta?: string;
  labelAction?: ReactNode;
  hint?: string;
  error?: string;
  size?: 'sm' | 'md';
  maxRows?: number;
}

export function Textarea({
  label,
  labelMeta,
  labelAction,
  hint,
  error,
  id,
  required,
  size = 'md',
  maxRows = 3,
  rows,
  className,
  value,
  defaultValue,
  onInput,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const errorId = error ? `${textareaId}-error` : undefined;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Keep rows visually starting at 1 line regardless of legacy rows={3/4} callers.
  void rows;

  const isCompact = size === 'sm';
  const lineHeightFallback = isCompact ? 18 : 20;

  const syncHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el || typeof window === 'undefined') return;

    const styles = window.getComputedStyle(el);
    const parsedLineHeight = Number.parseFloat(styles.lineHeight);
    const lineHeight =
      Number.isFinite(parsedLineHeight) && parsedLineHeight > 0
        ? parsedLineHeight
        : lineHeightFallback;
    const paddingTop = Number.parseFloat(styles.paddingTop) || 0;
    const paddingBottom = Number.parseFloat(styles.paddingBottom) || 0;
    const borderTop = Number.parseFloat(styles.borderTopWidth) || 0;
    const borderBottom = Number.parseFloat(styles.borderBottomWidth) || 0;

    // Always keep empty textareas strictly at 1-line height even with long placeholders.
    const isEmpty = el.value.length === 0;
    const borderY = borderTop + borderBottom;
    const paddingY = paddingTop + paddingBottom;
    const minHeightPx = Math.ceil(lineHeight + paddingY + borderY);

    if (isEmpty) {
      el.style.height = `${minHeightPx}px`;
      el.style.overflowY = 'hidden';
      el.style.whiteSpace = 'nowrap';
      el.style.textOverflow = 'ellipsis';
      return;
    }

    el.style.whiteSpace = '';
    el.style.textOverflow = '';

    // Temporarily collapse height so shrinking content recalculates scrollHeight accurately.
    el.style.height = 'auto';
    el.style.overflowY = 'hidden';

    const result = computeTextareaAutoHeight({
      scrollHeight: el.scrollHeight,
      lineHeight,
      paddingY,
      borderY,
      minLines: 1,
      maxLines: maxRows,
    });

    el.style.height = `${result.heightPx}px`;
    el.style.overflowY = result.scrollable ? 'auto' : 'hidden';
  }, [lineHeightFallback, maxRows]);

  useEffect(() => {
    syncHeight();
  }, [syncHeight, value, defaultValue]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof window === 'undefined') return;

    let rafId: number | null = null;
    const scheduleSync = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncHeight();
      });
    };

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(scheduleSync)
        : null;
    observer?.observe(el);
    window.addEventListener('resize', scheduleSync);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', scheduleSync);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [syncHeight]);

  function handleInput(event: InputEvent<HTMLTextAreaElement>) {
    syncHeight();
    onInput?.(event);
  }

  return (
    <div className={cn(label || labelAction ? 'space-y-1.5' : undefined)}>
      {label ? (
        <FieldLabel
          htmlFor={textareaId}
          label={label}
          labelMeta={labelMeta}
          hint={hint}
          labelAction={labelAction}
          required={required}
          size={size}
        />
      ) : (
        labelAction && <div className="flex justify-end">{labelAction}</div>
      )}
      <textarea
        ref={textareaRef}
        id={textareaId}
        rows={1}
        required={required}
        value={value}
        defaultValue={defaultValue}
        onInput={handleInput}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn(
          'gmg-layout-scroll w-full resize-none rounded-md border bg-[var(--warna-permukaan)] text-[var(--warna-teks-utama)] transition-colors outline-none focus:outline-none focus-visible:outline-none',
          isCompact
            ? 'min-h-10 px-3 py-2 text-base leading-6 sm:min-h-9 sm:px-2.5 sm:text-[13px] sm:leading-[18px]'
            : 'min-h-11 px-3.5 py-2.5 text-base leading-6 sm:text-sm sm:leading-5',
          'overflow-y-hidden',
          'placeholder:text-[var(--warna-teks-muted)]/80',
          'disabled:cursor-not-allowed disabled:opacity-50',
          error
            ? 'border-[var(--warna-error)] focus:border-[var(--warna-error)]'
            : 'border-[var(--warna-border)] hover:border-[var(--warna-border-kuat)] focus:border-[var(--warna-aksen-emas)] focus:bg-[var(--warna-permukaan)]',
          className,
        )}
        {...props}
      />
      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-[var(--warna-error)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
