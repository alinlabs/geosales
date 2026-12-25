import type { ReactNode } from 'react';
import { cn } from '@/lib/utilitas/cn';

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-6 py-10 text-center',
        className,
      )}
    >
      <h3 className="text-base font-semibold text-[var(--warna-teks-utama)]">
        {title}
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--warna-teks-sekunder)]">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
