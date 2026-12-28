import { cn } from '@/lib/utilitas/cn';

export interface SettingsSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  testId?: string;
  size?: 'sm' | 'md';
}

export function SettingsSwitch({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled = false,
  testId,
  size = 'md',
}: SettingsSwitchProps) {
  const isSm = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      data-testid={testId}
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warna-aksen-emas)] disabled:cursor-not-allowed disabled:opacity-50',
        isSm ? 'h-5 w-9' : 'h-6 w-11',
        checked
          ? 'border-[var(--warna-aksen-emas)] bg-[var(--warna-aksen-emas)]'
          : 'border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan-sekunder)]',
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block rounded-full transition-transform',
          isSm ? 'h-3.5 w-3.5' : 'h-4 w-4',
          checked
            ? isSm
              ? 'translate-x-4.5 bg-[#111316]'
              : 'translate-x-5.5 bg-[#111316]'
            : isSm
              ? 'translate-x-0.5 bg-[var(--warna-teks-muted)]'
              : 'translate-x-1 bg-[var(--warna-teks-muted)]',
        )}
      />
    </button>
  );
}

export interface SettingsRowProps {
  title: string;
  description?: string;
  control: React.ReactNode;
  className?: string;
}

export function SettingsRow({
  title,
  description,
  control,
  className,
}: SettingsRowProps) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-4 border-b border-[var(--warna-border)] py-3.5 last:border-b-0 first:pt-0 last:pb-0',
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-[var(--warna-teks-utama)]">
          {title}
        </p>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--warna-teks-muted)]">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0 pt-0.5">{control}</div>
    </div>
  );
}
