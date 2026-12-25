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
  computeCaretPositionFromDigitCount,
  extractIndonesiaNationalDigits,
  formatIndonesiaPhoneDisplay,
  normalizeIndonesiaPhoneForStorage,
} from '@/lib/utilitas/number-input';

export interface PhoneInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'defaultValue' | 'onChange' | 'size' | 'prefix'
  > {
  label?: string;
  labelMeta?: string;
  hint?: string;
  error?: string;
  prefix?: string;
  size?: 'sm' | 'md';
  /** Maksimal digit nasional (tanpa awalan 62). Default: 20 digit. */
  maxDigits?: number;
  value?: string;
  defaultValue?: string;
  /**
   * Callback saat nilai berubah:
   * - storedDigits: digit murni diawali "62" tanpa simbol/strip (contoh: "6281234567890"), atau "" bila kosong.
   * - formattedDisplay: format tampilan lokal (contoh: "812-3456-7890").
   */
  onValueChange?: (storedDigits: string, formattedDisplay: string) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  labelClassName?: string;
  inputClassName?: string;
  wrapperClassName?: string;
}

function normalizeIncoming(raw: string | undefined, maxDigits: number): string {
  if (!raw) return '';
  const national = extractIndonesiaNationalDigits(raw).slice(0, maxDigits);
  return national ? `62${national}` : '';
}

export function PhoneInput({
  label,
  labelMeta,
  hint,
  error,
  id,
  name,
  prefix = '+62',
  size = 'md',
  maxDigits = 20,
  required,
  disabled,
  value,
  defaultValue,
  onValueChange,
  onChange,
  placeholder = '8xx-xxxx-xxxx',
  autoComplete = 'tel-national',
  className,
  labelClassName,
  inputClassName,
  wrapperClassName,
  maxLength: _ignoredMaxLength,
  ...rest
}: PhoneInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = errorId;

  const isControlled = value !== undefined;
  const [internalStored, setInternalStored] = useState(() =>
    normalizeIncoming(defaultValue, maxDigits),
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const storedDigits = isControlled
    ? normalizeIncoming(value, maxDigits)
    : internalStored;
  const displayValue = formatIndonesiaPhoneDisplay(storedDigits);

  function emitValue(nextStored: string, targetEl?: HTMLInputElement) {
    if (!isControlled) {
      setInternalStored(nextStored);
    }
    const nextFormatted = formatIndonesiaPhoneDisplay(nextStored);
    onValueChange?.(nextStored, nextFormatted);
    if (onChange && targetEl) {
      const syntheticEvent = {
        target: {
          ...targetEl,
          value: nextStored,
          name: name ?? targetEl.name,
        },
        currentTarget: {
          ...targetEl,
          value: nextStored,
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

    const rawBeforeCaret = rawText.slice(0, selectionStart);
    const nationalBeforeCaret = extractIndonesiaNationalDigits(rawBeforeCaret);
    const digitsBeforeCaret = Math.min(nationalBeforeCaret.length, maxDigits);

    const national = extractIndonesiaNationalDigits(rawText).slice(0, maxDigits);
    const nextStored = national
      ? normalizeIndonesiaPhoneForStorage(national)
      : '';
    const nextFormatted = formatIndonesiaPhoneDisplay(nextStored);

    emitValue(nextStored, el);

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const node = inputRef.current;
        if (!node || document.activeElement !== node) return;
        const caret = computeCaretPositionFromDigitCount(
          nextFormatted,
          Math.min(digitsBeforeCaret, national.length),
        );
        try {
          node.setSelectionRange(caret, caret);
        } catch {
          // Ignore selection errors in unsupported environments.
        }
      });
    }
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
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          value={displayValue}
          onChange={handleChange}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'w-full min-w-0 flex-1 bg-transparent text-left tabular-nums text-[var(--warna-teks-utama)] outline-none focus:outline-none focus-visible:outline-none',
            'placeholder:text-[var(--warna-teks-muted)]/80',
            'disabled:cursor-not-allowed',
            isCompact ? 'px-3 text-base sm:px-2.5 sm:text-[13px]' : 'px-3.5 py-2 text-base sm:text-sm',
            inputClassName,
          )}
          {...rest}
        />
      </div>

      {name && <input type="hidden" name={name} value={storedDigits} />}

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
