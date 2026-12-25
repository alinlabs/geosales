import {
  useId,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import { FieldLabel } from './field-label';
import {
  clampNumericValue,
  sanitizeDigits,
  stepNumericValue,
} from '@/lib/utilitas/number-input';

export interface StepperInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'defaultValue' | 'onChange' | 'size' | 'min' | 'max' | 'step'
  > {
  label?: string;
  labelMeta?: string;
  hint?: string;
  error?: string;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  size?: 'sm' | 'md';
  value?: number | string;
  defaultValue?: number | string;
  onValueChange?: (nextValue: number, rawText: string) => void;
  labelClassName?: string;
  inputClassName?: string;
  wrapperClassName?: string;
}

function toTextValue(incoming: number | string | undefined): string {
  if (incoming === undefined || incoming === null || incoming === '') return '0';
  if (typeof incoming === 'number') {
    return Number.isFinite(incoming) ? String(incoming) : '0';
  }
  const cleaned = sanitizeDigits(incoming);
  return cleaned === '' ? '' : cleaned;
}

export function StepperInput({
  label,
  labelMeta,
  hint,
  error,
  id,
  name,
  min = 0,
  max = 100,
  step = 1,
  suffix,
  size = 'sm',
  required,
  disabled,
  value,
  defaultValue,
  onValueChange,
  className,
  labelClassName,
  inputClassName,
  wrapperClassName,
  onKeyDown,
  onBlur,
  'aria-label': ariaLabel,
  ...rest
}: StepperInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = errorId;

  const isControlled = value !== undefined;
  const [internalText, setInternalText] = useState(() =>
    toTextValue(defaultValue ?? min),
  );

  const currentText = isControlled ? toTextValue(value) : internalText;
  const parsedCurrent =
    currentText === '' ? min : clampNumericValue(Number(currentText), min, max);
  const canDecrement = !disabled && parsedCurrent > min;
  const canIncrement = !disabled && parsedCurrent < max;

  function applyNextNumber(nextNumber: number) {
    const clamped = clampNumericValue(nextNumber, min, max);
    const nextText = String(clamped);
    if (!isControlled) {
      setInternalText(nextText);
    }
    onValueChange?.(clamped, nextText);
  }

  function handleStep(direction: 1 | -1, multiplier = 1) {
    if (disabled) return;
    const base =
      currentText === ''
        ? min
        : Number.isFinite(Number(currentText))
          ? Number(currentText)
          : min;
    const next = stepNumericValue(base, direction, {
      step: step * multiplier,
      min,
      max,
    });
    applyNextNumber(next);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const cleaned = sanitizeDigits(event.currentTarget.value);
    if (cleaned === '') {
      if (!isControlled) {
        setInternalText('');
      }
      onValueChange?.(min, '');
      return;
    }

    const clamped = clampNumericValue(Number(cleaned), min, max);
    const nextText = String(clamped);
    if (!isControlled) {
      setInternalText(nextText);
    }
    onValueChange?.(clamped, nextText);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      handleStep(1, event.shiftKey ? 10 : 1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      handleStep(-1, event.shiftKey ? 10 : 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      applyNextNumber(min);
    } else if (event.key === 'End') {
      event.preventDefault();
      applyNextNumber(max);
    }
    onKeyDown?.(event);
  }

  function handleBlur(event: React.FocusEvent<HTMLInputElement>) {
    if (currentText === '') {
      applyNextNumber(min);
    } else {
      const clamped = clampNumericValue(Number(currentText), min, max);
      if (String(clamped) !== currentText) {
        applyNextNumber(clamped);
      }
    }
    onBlur?.(event);
  }

  const isCompact = size === 'sm';
  const controlName = label ?? ariaLabel ?? 'nilai';

  return (
    <div className={cn(label ? 'space-y-1' : undefined, className)}>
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
        <button
          type="button"
          onClick={() => handleStep(-1)}
          disabled={!canDecrement}
          aria-label={`Kurangi ${controlName}`}
          className={cn(
            'flex shrink-0 cursor-pointer items-center justify-center border-r border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)] transition-colors',
            'hover:bg-[var(--warna-aksen-emas-halus)] hover:text-[var(--warna-aksen-emas)]',
            'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[var(--warna-permukaan-sekunder)] disabled:hover:text-[var(--warna-teks-sekunder)]',
            isCompact ? 'w-10 sm:w-8' : 'w-11 sm:w-10',
          )}
        >
          <Minus className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
        </button>

        <div className="flex min-w-0 flex-1 items-center justify-center gap-0.5 px-1.5">
          <input
            id={inputId}
            type="text"
            inputMode="numeric"
            role="spinbutton"
            autoComplete="off"
            required={required}
            disabled={disabled}
            value={currentText}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            aria-label={label ? undefined : ariaLabel}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={parsedCurrent}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              'min-w-0 bg-transparent text-center tabular-nums text-[var(--warna-teks-utama)] outline-none focus:outline-none focus-visible:outline-none',
              'disabled:cursor-not-allowed',
              suffix ? 'w-[3.5ch]' : 'w-full',
              isCompact ? 'text-base font-medium sm:text-[13px]' : 'text-base font-medium sm:text-sm',
              inputClassName,
            )}
            {...rest}
          />
          {suffix && (
            <span
              aria-hidden="true"
              className={cn(
                'shrink-0 select-none font-medium text-[var(--warna-teks-muted)]',
                isCompact ? 'text-[11px]' : 'text-xs',
              )}
            >
              {suffix}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleStep(1)}
          disabled={!canIncrement}
          aria-label={`Tambah ${controlName}`}
          className={cn(
            'flex shrink-0 cursor-pointer items-center justify-center border-l border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)] transition-colors',
            'hover:bg-[var(--warna-aksen-emas-halus)] hover:text-[var(--warna-aksen-emas)]',
            'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[var(--warna-permukaan-sekunder)] disabled:hover:text-[var(--warna-teks-sekunder)]',
            isCompact ? 'w-10 sm:w-8' : 'w-11 sm:w-10',
          )}
        >
          <Plus className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
        </button>
      </div>

      {name && <input type="hidden" name={name} value={String(parsedCurrent)} />}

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
