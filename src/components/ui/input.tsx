import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utilitas/cn';
import {
  applyEmailDomainSuggestion,
  getEmailDomainSuggestions,
} from '@/lib/utilitas/email-input';
import {
  computePopoverPlacement,
  getVisualViewportMetrics,
  subscribeVisualViewport,
} from '@/lib/utilitas/visual-viewport';
import { FieldLabel } from './field-label';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  labelMeta?: string;
  hint?: string;
  labelAction?: ReactNode;
  error?: string;
  rightAdornment?: ReactNode;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function Input({
  label,
  labelMeta,
  hint,
  labelAction,
  error,
  id,
  type,
  required,
  rightAdornment,
  className,
  value,
  defaultValue,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
  autoComplete,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listboxId = `${inputId}-email-suggestions`;
  const errorId = error ? `${inputId}-error` : undefined;

  const isEmailInput = type === 'email';
  const isControlled = value !== undefined;

  const [internalValue, setInternalValue] = useState<string>(() =>
    defaultValue !== undefined && defaultValue !== null
      ? String(defaultValue)
      : '',
  );
  const [focused, setFocused] = useState(false);
  const [dismissedForValue, setDismissedForValue] = useState<string | null>(
    null,
  );
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [menuCoords, setMenuCoords] = useState<MenuCoords | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentText = isControlled
    ? value === null
      ? ''
      : String(value)
    : internalValue;

  const emailSuggestions = useMemo(() => {
    if (!isEmailInput) return [];
    return getEmailDomainSuggestions(currentText);
  }, [isEmailInput, currentText]);

  const showEmailSuggestions =
    isEmailInput &&
    focused &&
    !props.disabled &&
    !props.readOnly &&
    emailSuggestions.length > 0 &&
    dismissedForValue !== currentText;

  const updateMenuCoords = useCallback(() => {
    const el = inputRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vp = getVisualViewportMetrics();
    const placement = computePopoverPlacement({
      anchorTop: rect.top,
      anchorBottom: rect.bottom,
      viewportTop: vp.top,
      viewportBottom: vp.bottom,
      preferredMaxHeight: 220,
      minBelowSpace: 84,
      gap: 4,
      margin: 8,
    });
    const maxWidth = Math.max(160, vp.width - 16);
    const width = Math.min(rect.width, maxWidth);
    const left = Math.max(vp.left + 8, Math.min(rect.left, vp.right - width - 8));
    setMenuCoords({
      top: placement.top,
      left,
      width,
      maxHeight: placement.maxHeight,
    });
  }, []);

  useEffect(() => {
    if (!showEmailSuggestions) return;
    setHighlightIndex(0);
    updateMenuCoords();

    const handleReposition = () => updateMenuCoords();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    const unsubVv = subscribeVisualViewport(handleReposition);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      unsubVv();
    };
  }, [showEmailSuggestions, updateMenuCoords]);

  const applySuggestion = useCallback(
    (domain: string) => {
      const completed = applyEmailDomainSuggestion(currentText, domain);
      const inputEl = inputRef.current;
      if (inputEl) {
        // Use native setter so uncontrolled forms & browser DOM stay synchronized.
        const nativeSetter = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )?.set;
        if (nativeSetter) {
          nativeSetter.call(inputEl, completed);
        } else {
          inputEl.value = completed;
        }
        try {
          inputEl.setSelectionRange(completed.length, completed.length);
        } catch {
          // Ignore selection errors on email input types where browsers restrict caret positioning.
        }
      }

      if (!isControlled) {
        setInternalValue(completed);
      }
      setDismissedForValue(null);

      if (onChange && inputEl) {
        const syntheticEvent = {
          target: inputEl,
          currentTarget: inputEl,
          nativeEvent: new Event('input', { bubbles: true }),
          type: 'change',
        } as ChangeEvent<HTMLInputElement>;
        onChange(syntheticEvent);
      } else if (inputEl) {
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
    },
    [currentText, isControlled, onChange],
  );

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const nextVal = event.currentTarget.value;
    if (!isControlled) {
      setInternalValue(nextVal);
    }
    if (dismissedForValue !== null && dismissedForValue !== nextVal) {
      setDismissedForValue(null);
    }
    onChange?.(event);
  }

  function handleFocus(event: React.FocusEvent<HTMLInputElement>) {
    setFocused(true);
    onFocus?.(event);
  }

  function handleBlur(event: React.FocusEvent<HTMLInputElement>) {
    setFocused(false);
    onBlur?.(event);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (showEmailSuggestions) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setHighlightIndex((prev) => (prev + 1) % emailSuggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setHighlightIndex(
          (prev) =>
            (prev - 1 + emailSuggestions.length) % emailSuggestions.length,
        );
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        const chosen = emailSuggestions[highlightIndex] ?? emailSuggestions[0];
        if (chosen) {
          if (event.key === 'Enter') {
            event.preventDefault();
          }
          applySuggestion(chosen.domain);
          if (event.key === 'Enter') {
            return;
          }
        }
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setDismissedForValue(currentText);
        return;
      }
    }
    onKeyDown?.(event);
  }

  return (
    <div className="space-y-1.5">
      <FieldLabel
        htmlFor={inputId}
        label={label}
        labelMeta={labelMeta}
        hint={hint}
        labelAction={labelAction}
        required={required}
        tone="secondary"
      />
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type={type}
          required={required}
          value={value}
          defaultValue={defaultValue}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          autoComplete={autoComplete}
          role={isEmailInput ? 'combobox' : undefined}
          aria-expanded={isEmailInput ? showEmailSuggestions : undefined}
          aria-controls={showEmailSuggestions ? listboxId : undefined}
          aria-autocomplete={isEmailInput ? 'list' : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={cn(
            'min-h-11 w-full rounded-md border bg-[var(--warna-permukaan)] px-3.5 py-2 text-base text-[var(--warna-teks-utama)] transition-colors outline-none focus:outline-none focus-visible:outline-none sm:text-sm',
            'placeholder:text-[var(--warna-teks-muted)]/80',
            'disabled:cursor-not-allowed disabled:opacity-50',
            Boolean(rightAdornment) && 'pr-11',
            error
              ? 'border-[var(--warna-error)] focus:border-[var(--warna-error)]'
              : 'border-[var(--warna-border)] hover:border-[var(--warna-border-kuat)] focus:border-[var(--warna-aksen-emas)] focus:bg-[var(--warna-permukaan)]',
            className,
          )}
          {...props}
        />
        {rightAdornment && (
          <div className="absolute inset-y-0 right-1.5 flex items-center">
            {rightAdornment}
          </div>
        )}
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-[var(--warna-error)]"
        >
          {error}
        </p>
      )}

      {mounted &&
        showEmailSuggestions &&
        menuCoords &&
        createPortal(
          <ul
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={`Saran domain email untuk ${label}`}
            data-testid="email-suggestion-listbox"
            style={{
              position: 'fixed',
              top: `${menuCoords.top}px`,
              left: `${menuCoords.left}px`,
              width: `${menuCoords.width}px`,
              maxHeight: `${menuCoords.maxHeight}px`,
              zIndex: 1355,
            }}
            className="gmg-layout-scroll overflow-y-auto rounded-md border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-elevated)] p-1 shadow-[var(--bayangan-elevated)]"
          >
            {emailSuggestions.map((item, idx) => {
              const isHighlighted = idx === highlightIndex;
              return (
                <li
                  key={item.domain}
                  role="option"
                  aria-selected={isHighlighted}
                  data-testid="email-suggestion-option"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySuggestion(item.domain);
                  }}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  className={cn(
                    'flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded px-3 py-2.5 text-sm transition-colors sm:min-h-0 sm:py-2 sm:text-xs',
                    isHighlighted
                      ? 'bg-[var(--warna-aksen-emas-halus)] text-[var(--warna-teks-utama)]'
                      : 'text-[var(--warna-teks-sekunder)] hover:bg-[var(--warna-permukaan-sekunder)]',
                  )}
                >
                  <span className="truncate font-medium">
                    {item.localPart}
                    <span className="font-semibold text-[var(--warna-aksen-emas)]">
                      @{item.domain}
                    </span>
                  </span>
                  <span className="shrink-0 text-[10px] font-medium text-[var(--warna-teks-muted)]">
                    {item.domain}
                  </span>
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </div>
  );
}
