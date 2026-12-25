import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';

export type AlertVariant = 'info' | 'sukses' | 'peringatan' | 'error';

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const variantClasses: Record<AlertVariant, string> = {
  info: 'border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-teks-utama)]',
  sukses:
    'border-[var(--warna-sukses-border)] bg-[var(--warna-sukses-bg)] text-[var(--warna-sukses)]',
  peringatan:
    'border-[var(--warna-peringatan-border)] bg-[var(--warna-peringatan-bg)] text-[var(--warna-peringatan)]',
  error:
    'border-[var(--warna-error-border)] bg-[var(--warna-error-bg)] text-[var(--warna-error)]',
};

function AlertIcon({ variant }: { variant: AlertVariant }) {
  if (variant === 'sukses') {
    return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (variant === 'error' || variant === 'peringatan') {
    return <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  return <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function Alert({
  variant = 'info',
  title,
  children,
  onDismiss,
  className,
}: AlertProps) {
  const role = variant === 'error' || variant === 'peringatan' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={cn(
        'flex items-start justify-between gap-3 rounded-md border p-3.5 text-sm',
        variantClasses[variant],
        className,
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertIcon variant={variant} />
        <div className="space-y-0.5 min-w-0">
          {title && <p className="font-semibold">{title}</p>}
          <div className="leading-relaxed">{children}</div>
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pemberitahuan"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded opacity-80 hover:opacity-100 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
