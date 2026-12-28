import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utilitas/cn';
import { FieldLabel } from './field-label';
import {
  clampNumericValue,
  computeCaretPositionFromDigitCount,
  formatGroupedNumber,
  sanitizeDigits,
} from '@/lib/utilitas/number-input';

export interface CurrencyInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'defaultValue' | 'onChange' | 'size' | 'prefix'
  > {
  label?: string;
  labelMeta?: string;
  hint?: string;
  error?: string;
  prefix?: string;
  suffix?: string;
  size?: 'sm' | 'md';
  value?: string | number;
  defaultValue?: string | number;
  onValueChange?: (rawDigits: string, numericValue: number) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  min?: number;
  max?: number;
  separator?: string;
  labelClassName?: string;
  inputClassName?: string;
  wrapperClassName?: string;
}

function normalizeIncomingValue(
  incoming: string | number | undefined,
): string {
  if (incoming === undefined || incoming === null || incoming === '') return '';
  if (typeof incoming === 'number') {
    if (!Number.isFinite(incoming)) return '';
    return String(Math.max(0, Math.round(incoming)));
  }
  return sanitizeDigits(incoming);
}

export function CurrencyInput({
  label,
  labelMeta,
  hint,
  error,
  id,
  name,
  prefix = 'Rp',
  suffix,
  size = 'md',
  required,
  disabled,
  value,
  defaultValue,
  onValueChange,
  onChange,
  min,
  max,
  separator = '.',
  placeholder = '0',
  className,
  labelClassName,
  inputClassName,
  wrapperClassName,
  onBlur,
  ...rest
}: CurrencyInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = errorId;

  const isControlled = value !== undefined;
  const [internalRaw, setInternalRaw] = useState(() =>
    normalizeIncomingValue(defaultValue),
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const rawDigits = isControlled
    ? normalizeIncomingValue(value)
    : internalRaw;
  const displayValue = formatGroupedNumber(rawDigits, separator);

  function emitValue(nextRaw: string, targetEl?: HTMLInputElement) {
    if (!isControlled) {
      setInternalRaw(nextRaw);
    }
    const numericVal = nextRaw ? Number(nextRaw) : 0;
    onValueChange?.(nextRaw, numericVal);
    if (onChange && targetEl) {
      const syntheticEvent = {
        target: {
          ...targetEl,
          value: nextRaw,
          name: name ?? targetEl.name,
        },
        currentTarget: {
          ...targetEl,
          value: nextRaw,
          name: name ?? targetEl.name,
        },
      } as ChangeEvent<HTMLInputElement>;
      onChange(syntheticEvent);
    }
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const el = event.currentTarget;
    const rawText = el.value;
    const selectionStart = el.selectionStart ?? rawText.length;
    const digitsBeforeCaret = rawText
      .slice(0, selectionStart)
      .replace(/\D+/g, '').length;

    let nextRaw = sanitizeDigits(rawText);
    if (nextRaw && typeof max === 'number' && Number.isFinite(max)) {
      const parsed = Number(nextRaw);
      if (parsed > max) {
        nextRaw = String(Math.floor(max));
      }
    }

    const nextFormatted = formatGroupedNumber(nextRaw, separator);
    emitValue(nextRaw, el);

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const node = inputRef.current;
        if (!node || document.activeElement !== node) return;
        const caret = computeCaretPositionFromDigitCount(
          nextFormatted,
          Math.min(digitsBeforeCaret, nextRaw.length),
        );
        try {
          node.setSelectionRange(caret, caret);
        } catch {
          // Ignore selection errors in unsupported environments.
        }
      });
    }
  }

  function handleBlur(event: React.FocusEvent<HTMLInputElement>) {
    if (
      rawDigits !== '' &&
      (typeof min === 'number' || typeof max === 'number')
    ) {
      const clamped = clampNumericValue(Number(rawDigits), min, max);
      const nextRaw = String(Math.round(clamped));
      if (nextRaw !== rawDigits) {
        emitValue(nextRaw, event.currentTarget);
      }
    }
    onBlur?.(event);
  }

  const isCompact = size === 'sm';

  return (
    <div className={cn(label ? 'space-y-1.5' : undefined, className)}>
      {label && (
        <FieldLabel
          htmlFor={inputId}
          label={label}
          labelMeta={labelMeta}
          hint={hint}
          required={required}
          size={size}
          className={labelClassName}
        />
      )}

      <div
        className={cn(
          'flex w-full overflow-hidden rounded-md border bg-[var(--warna-permukaan)] transition-colors',
          isCompact ? 'h-10 sm:h-9' : 'min-h-11',
          disabled
            ? 'cursor-not-allowed opacity-50'
            : error
              ? 'border-[var(--warna-error)] focus-within:border-[var(--warna-error)]'
              : 'border-[var(--warna-border)] hover:border-[var(--warna-border-kuat)] focus-within:border-[var(--warna-aksen-emas)]',
          wrapperClassName,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex shrink-0 select-none items-center justify-center border-r border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] font-semibold tracking-wide text-[var(--warna-teks-sekunder)]',
            isCompact ? 'px-2.5 text-[11px]' : 'px-3 text-xs',
          )}
        >
          {prefix}
        </span>

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required={required}
          disabled={disabled}
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'w-full min-w-0 flex-1 bg-transparent text-right tabular-nums text-[var(--warna-teks-utama)] outline-none focus:outline-none focus-visible:outline-none',
            'placeholder:text-[var(--warna-teks-muted)]/80',
            'disabled:cursor-not-allowed',
            isCompact ? 'px-3 text-base sm:px-2.5 sm:text-[13px]' : 'px-3.5 py-2 text-base sm:text-sm',
            inputClassName,
          )}
          {...rest}
        />

        {suffix && (
          <span
            aria-hidden="true"
            className={cn(
              'flex shrink-0 select-none items-center justify-center border-l border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] font-semibold text-[var(--warna-teks-sekunder)]',
              isCompact ? 'px-2.5 text-[11px]' : 'px-3 text-xs',
            )}
          >
            {suffix}
          </span>
        )}
      </div>

      {name && <input type="hidden" name={name} value={rawDigits} />}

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
