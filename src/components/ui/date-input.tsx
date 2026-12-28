import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import {
  getVisualViewportMetrics,
  subscribeVisualViewport,
} from '@/lib/utilitas/visual-viewport';
import { FieldLabel } from './field-label';
import {
  ID_MONTH_FULL,
  ID_WEEKDAY_SHORT,
  buildCalendarMonthGrid,
  formatDisplayDateId,
  getTodayIsoDate,
  parseFlexibleDateInput,
  parseIsoDate,
  shiftCalendarMonth,
} from '@/lib/utilitas/date-input';

export interface DateInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'defaultValue' | 'onChange' | 'size'
  > {
  label?: string;
  labelMeta?: string;
  hint?: string;
  error?: string;
  size?: 'sm' | 'md';
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  onValueChange?: (isoDate: string) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  labelClassName?: string;
  inputClassName?: string;
  wrapperClassName?: string;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
}

function isOutOfRange(iso: string, min?: string, max?: string): boolean {
  if (min && /^\d{4}-\d{2}-\d{2}$/.test(min) && iso < min) return true;
  if (max && /^\d{4}-\d{2}-\d{2}$/.test(max) && iso > max) return true;
  return false;
}

export function DateInput({
  label,
  labelMeta,
  hint,
  error,
  id,
  name,
  size = 'md',
  required,
  disabled,
  value,
  defaultValue = '',
  min,
  max,
  placeholder = '01 Jan 2026',
  onValueChange,
  onChange,
  onBlur,
  className,
  labelClassName,
  inputClassName,
  wrapperClassName,
  ...rest
}: DateInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = error ? `${inputId}-error` : undefined;

  const isControlled = value !== undefined;
  const [internalIso, setInternalIso] = useState(() =>
    parseIsoDate(defaultValue) ? defaultValue : '',
  );
  const currentIso = isControlled
    ? parseIsoDate(value)
      ? value
      : ''
    : internalIso;

  const [textValue, setTextValue] = useState(() =>
    formatDisplayDateId(currentIso),
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const initialView = useMemo(() => {
    const parsed = parseIsoDate(currentIso) ?? parseIsoDate(getTodayIsoDate());
    return parsed
      ? { year: parsed.year, month: parsed.month }
      : { year: 2026, month: 1 };
  }, [currentIso]);

  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const lastSyncedIsoRef = useRef(currentIso);

  // Sync displayed text only when the canonical ISO value changes from outside.
  useEffect(() => {
    if (lastSyncedIsoRef.current !== currentIso) {
      lastSyncedIsoRef.current = currentIso;
      setTextValue(formatDisplayDateId(currentIso));
      setLocalError(null);
    }
  }, [currentIso]);

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const gridCells = useMemo(
    () => buildCalendarMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const yearOptions = useMemo(() => {
    const baseYear = new Date().getFullYear();
    const minYear = Math.min(baseYear - 50, viewYear - 5);
    const maxYear = Math.max(baseYear + 25, viewYear + 5);
    const years: number[] = [];
    for (let y = minYear; y <= maxYear; y += 1) {
      years.push(y);
    }
    return years;
  }, [viewYear]);

  function emitIso(nextIso: string) {
    lastSyncedIsoRef.current = nextIso;
    if (!isControlled) {
      setInternalIso(nextIso);
    }
    setTextValue(formatDisplayDateId(nextIso));
    setLocalError(null);
    onValueChange?.(nextIso);
    if (onChange) {
      const target = {
        ...(inputRef.current ?? {}),
        value: nextIso,
        name: name ?? inputRef.current?.name ?? '',
      } as HTMLInputElement;
      onChange({
        target,
        currentTarget: target,
      } as ChangeEvent<HTMLInputElement>);
    }
  }

  function commitTextInput(raw: string): boolean {
    const trimmed = raw.trim();
    if (!trimmed) {
      emitIso('');
      return true;
    }

    const parsedIso = parseFlexibleDateInput(trimmed);
    if (!parsedIso) {
      setLocalError(
        'Format tanggal tidak valid. Contoh: 01012026, 01/01/2026, atau 1 Januari 2026.',
      );
      return false;
    }

    if (isOutOfRange(parsedIso, min, max)) {
      setLocalError('Tanggal berada di luar rentang yang diizinkan.');
      return false;
    }

    emitIso(parsedIso);
    const parsedParts = parseIsoDate(parsedIso);
    if (parsedParts) {
      setViewYear(parsedParts.year);
      setViewMonth(parsedParts.month);
    }
    return true;
  }

  function updatePopoverPosition() {
    const anchor = containerRef.current;
    if (!anchor || typeof window === 'undefined') return;

    const rect = anchor.getBoundingClientRect();
    const vp = getVisualViewportMetrics();
    const popoverWidth = Math.min(296, Math.max(260, vp.width - 24));
    const estimatedHeight = 356;
    const spaceBelow = vp.bottom - rect.bottom;
    const spaceAbove = rect.top - vp.top;
    const openAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const top = openAbove
      ? Math.max(vp.top + 8, rect.top - estimatedHeight - 6)
      : Math.max(vp.top + 8, Math.min(vp.bottom - estimatedHeight - 8, rect.bottom + 6));
    const left = Math.max(
      vp.left + 12,
      Math.min(rect.right - popoverWidth, vp.right - popoverWidth - 12),
    );

    setCoords({ top, left, width: popoverWidth });
  }

  function openCalendar() {
    if (disabled) return;
    // Try committing valid typed text before opening calendar so picker reflects it.
    if (textValue.trim()) {
      const candidate = parseFlexibleDateInput(textValue);
      if (candidate && !isOutOfRange(candidate, min, max)) {
        emitIso(candidate);
        const parts = parseIsoDate(candidate);
        if (parts) {
          setViewYear(parts.year);
          setViewMonth(parts.month);
        }
      }
    } else {
      const base =
        parseIsoDate(currentIso) ?? parseIsoDate(getTodayIsoDate());
      if (base) {
        setViewYear(base.year);
        setViewMonth(base.month);
      }
    }

    updatePopoverPosition();
    setIsOpen(true);
  }

  function toggleCalendar() {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    openCalendar();
  }

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    }

    function handleWindowEscape(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.focus();
      }
    }

    function handleViewportChange() {
      updatePopoverPosition();
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleWindowEscape);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    const unsubVv = subscribeVisualViewport(handleViewportChange);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleWindowEscape);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
      unsubVv();
    };
  }, [isOpen]);

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      const ok = commitTextInput(textValue);
      if (!ok) {
        event.preventDefault();
      } else {
        setIsOpen(false);
      }
    } else if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      openCalendar();
    }
  }

  function handlePickDay(iso: string) {
    if (isOutOfRange(iso, min, max)) return;
    emitIso(iso);
    setIsOpen(false);
    inputRef.current?.focus();
  }

  const activeError = error ?? localError ?? undefined;
  const describedBy = activeError ? errorId ?? `${inputId}-local-error` : undefined;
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
        ref={containerRef}
        className={cn(
          'flex w-full overflow-hidden rounded-md border bg-[var(--warna-permukaan)] transition-colors',
          isCompact ? 'h-10 sm:h-9' : 'min-h-11',
          disabled
            ? 'cursor-not-allowed opacity-50'
            : activeError
              ? 'border-[var(--warna-error)] focus-within:border-[var(--warna-error)]'
              : 'border-[var(--warna-border)] hover:border-[var(--warna-border-kuat)] focus-within:border-[var(--warna-aksen-emas)]',
          wrapperClassName,
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          autoComplete="off"
          required={required}
          disabled={disabled}
          value={textValue}
          onChange={(e) => {
            setTextValue(e.target.value);
            if (localError) setLocalError(null);
          }}
          onBlur={(e) => {
            commitTextInput(e.currentTarget.value);
            onBlur?.(e);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-invalid={activeError ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'w-full min-w-0 flex-1 bg-transparent tabular-nums text-[var(--warna-teks-utama)] outline-none focus:outline-none focus-visible:outline-none',
            'placeholder:text-[var(--warna-teks-muted)]/80',
            'disabled:cursor-not-allowed',
            isCompact ? 'px-3 text-base sm:px-2.5 sm:text-[13px]' : 'px-3.5 py-2 text-base sm:text-sm',
            inputClassName,
          )}
          {...rest}
        />

        <button
          type="button"
          onClick={toggleCalendar}
          disabled={disabled}
          aria-label={`Buka kalender ${label ?? 'tanggal'}`}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={cn(
            'flex shrink-0 cursor-pointer items-center justify-center border-l border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)] transition-colors',
            'hover:bg-[var(--warna-aksen-emas-halus)] hover:text-[var(--warna-aksen-emas)]',
            'disabled:cursor-not-allowed disabled:opacity-40',
            isCompact ? 'w-10 sm:w-9' : 'w-11',
          )}
        >
          <Calendar
            className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
            aria-hidden="true"
          />
        </button>
      </div>

      {name && <input type="hidden" name={name} value={currentIso} />}

      {activeError && (
        <p
          id={errorId ?? `${inputId}-local-error`}
          role="alert"
          className="text-xs font-medium text-[var(--warna-error)]"
        >
          {activeError}
        </p>
      )}

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Pilih ${label ?? 'tanggal'}`}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              zIndex: 1350,
            }}
            className="gmg-panel-reveal rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-elevated)] p-3 text-[var(--warna-teks-utama)] shadow-[var(--bayangan-elevated)]"
          >
            <div className="mb-2.5 flex items-center justify-between gap-1.5">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => {
                  const prev = shiftCalendarMonth(viewYear, viewMonth, -1);
                  setViewYear(prev.year);
                  setViewMonth(prev.month);
                }}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] text-[var(--warna-teks-sekunder)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] sm:h-8 sm:w-8"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <select
                  aria-label="Pilih bulan"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="h-9 min-w-0 flex-1 cursor-pointer rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-1.5 text-base font-medium text-[var(--warna-teks-utama)] outline-none focus:border-[var(--warna-aksen-emas)] sm:h-8 sm:text-xs"
                >
                  {ID_MONTH_FULL.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Pilih tahun"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="h-9 w-[5rem] shrink-0 cursor-pointer rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-1.5 text-base font-medium tabular-nums text-[var(--warna-teks-utama)] outline-none focus:border-[var(--warna-aksen-emas)] sm:h-8 sm:w-[4.5rem] sm:text-xs"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() => {
                  const next = shiftCalendarMonth(viewYear, viewMonth, 1);
                  setViewYear(next.year);
                  setViewMonth(next.month);
                }}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan)] text-[var(--warna-teks-sekunder)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] sm:h-8 sm:w-8"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-0.5 text-center">
              {ID_WEEKDAY_SHORT.map((dayName) => (
                <span
                  key={dayName}
                  className="py-1 text-[10px] font-medium text-[var(--warna-teks-muted)]"
                >
                  {dayName}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5">
              {gridCells.map((cell) => {
                const isSelected = cell.iso === currentIso;
                const isToday = cell.iso === todayIso;
                const isDisabledDay = isOutOfRange(cell.iso, min, max);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={isDisabledDay}
                    onClick={() => handlePickDay(cell.iso)}
                    aria-label={formatDisplayDateId(cell.iso)}
                    aria-pressed={isSelected}
                    className={cn(
                      'flex h-9 w-full items-center justify-center rounded-md text-[13px] tabular-nums transition-colors sm:h-8 sm:text-xs',
                      isDisabledDay
                        ? 'cursor-not-allowed opacity-25'
                        : 'cursor-pointer',
                      isSelected
                        ? 'bg-[var(--warna-aksen-emas-bg)] font-semibold text-[var(--warna-aksen-emas-teks-atas)]'
                        : isToday
                          ? 'border border-[var(--warna-aksen-emas)] font-medium text-[var(--warna-aksen-emas)] hover:bg-[var(--warna-aksen-emas-halus)]'
                          : cell.inCurrentMonth
                            ? 'text-[var(--warna-teks-utama)] hover:bg-[var(--warna-permukaan-sekunder)]'
                            : 'text-[var(--warna-teks-muted)]/60 hover:bg-[var(--warna-permukaan-sekunder)]',
                    )}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-[var(--warna-border)] pt-2">
              <button
                type="button"
                disabled={isOutOfRange(todayIso, min, max)}
                onClick={() => handlePickDay(todayIso)}
                className="min-h-9 cursor-pointer rounded px-2.5 py-1.5 text-xs font-medium text-[var(--warna-aksen-emas)] transition-colors hover:bg-[var(--warna-aksen-emas-halus)] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:px-2 sm:py-1"
              >
                Hari Ini
              </button>
              {!required && currentIso && (
                <button
                  type="button"
                  onClick={() => {
                    emitIso('');
                    setIsOpen(false);
                  }}
                  className="min-h-9 cursor-pointer rounded px-2.5 py-1.5 text-xs text-[var(--warna-teks-muted)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] sm:min-h-0 sm:px-2 sm:py-1"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
