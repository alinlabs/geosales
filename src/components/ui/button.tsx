import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utilitas/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

const SOFT_OUTLINE_CLASSES =
  'bg-transparent text-[var(--warna-teks-utama)] border border-[var(--warna-border-kuat)]';

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--warna-aksen-emas-bg)] text-[var(--warna-aksen-emas-teks-atas)] border border-[var(--warna-aksen-emas-bg)] hover:bg-[var(--warna-aksen-emas-hover)] hover:border-[var(--warna-aksen-emas-hover)]',
  secondary: SOFT_OUTLINE_CLASSES,
  outline: SOFT_OUTLINE_CLASSES,
  ghost:
    'bg-transparent text-[var(--warna-teks-sekunder)] border border-transparent hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)]',
  danger:
    'bg-[var(--warna-danger-bg)] text-[var(--warna-danger-teks-atas)] border border-[var(--warna-danger-bg)] hover:bg-[var(--warna-danger-hover)] hover:border-[var(--warna-danger-hover)]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3.5 py-1.5 text-xs sm:min-h-9 sm:px-3',
  md: 'min-h-11 px-5 py-2.5 text-sm',
  lg: 'min-h-12 px-6 py-3 text-base',
  icon: 'h-9 w-9 min-h-9 min-w-9 p-0',
};

export function buttonVariants({
  variant = 'primary',
  size = 'md',
  className,
}: ButtonStyleOptions = {}): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150',
    'disabled:pointer-events-none disabled:opacity-50',
    variantClasses[variant],
    sizeClasses[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={buttonVariants({ variant, size, className })}
      {...props}
    >
      {isLoading && (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}
