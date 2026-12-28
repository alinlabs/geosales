import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utilitas/cn';

export type BadgeVariant =
  | 'default'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'outline';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
}

const variantClasses: Record<BadgeVariant, string> = {
  default:
    'bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-sekunder)] border border-[var(--warna-border)]',
  accent:
    'bg-[var(--warna-aksen-emas-halus)] text-[var(--warna-aksen-emas)] border border-[var(--warna-aksen-emas)]/30',
  success:
    'bg-[var(--warna-sukses-bg)] text-[var(--warna-sukses)] border border-[var(--warna-sukses-border)]',
  warning:
    'bg-[var(--warna-peringatan-bg)] text-[var(--warna-peringatan)] border border-[var(--warna-peringatan-border)]',
  danger:
    'bg-[var(--warna-error-bg)] text-[var(--warna-error)] border border-[var(--warna-error-border)]',
  outline:
    'bg-transparent text-[var(--warna-teks-sekunder)] border border-[var(--warna-border-kuat)]',
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[11px]',
  md: 'px-2.5 py-1 text-xs',
};

export function Badge({
  variant = 'default',
  size = 'sm',
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded font-semibold leading-none whitespace-nowrap',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
