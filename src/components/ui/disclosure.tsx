import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import { extractConcisePreview } from '@/lib/utilitas/ringkasan';

export interface ExpandableTextProps {
  text: string;
  /** Ringkasan eksplisit saat tertutup. Jika kosong, dihitung otomatis dari `text`. */
  summary?: string;
  maxChars?: number;
  defaultExpanded?: boolean;
  expandLabel?: string;
  collapseLabel?: string;
  className?: string;
  textClassName?: string;
  buttonClassName?: string;
}

export function ExpandableText({
  text,
  summary,
  maxChars = 135,
  defaultExpanded = false,
  expandLabel = 'Lihat selengkapnya',
  collapseLabel = 'Ringkas',
  className,
  textClassName,
  buttonClassName,
}: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const contentId = useId();

  const computed = summary
    ? {
        preview: summary.trim(),
        hasMore: summary.trim() !== text.trim(),
      }
    : extractConcisePreview(text, maxChars);

  if (!computed.hasMore) {
    return <p className={cn(textClassName, className)}>{text}</p>;
  }

  return (
    <div className={className}>
      <p id={contentId} className={textClassName}>
        {expanded ? text : computed.preview}
      </p>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => setExpanded((prev) => !prev)}
        className={cn(
          'mt-2 inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-[var(--warna-aksen-emas)] hover:underline cursor-pointer',
          buttonClassName,
        )}
      >
        <span>{expanded ? collapseLabel : expandLabel}</span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 transition-transform duration-150',
            expanded && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

export interface DisclosurePanelProps {
  expandLabel?: string;
  collapseLabel?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
  panelClassName?: string;
  triggerClassName?: string;
  hint?: string;
}

export function DisclosurePanel({
  expandLabel = 'Lihat selengkapnya',
  collapseLabel = 'Tutup rincian',
  defaultOpen = false,
  children,
  className,
  panelClassName,
  triggerClassName,
  hint,
}: DisclosurePanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            'inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] px-3 py-1.5 text-left text-xs font-semibold text-[var(--warna-teks-utama)] transition-colors hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)] cursor-pointer whitespace-normal sm:whitespace-nowrap',
            triggerClassName,
          )}
        >
          <span>{open ? collapseLabel : expandLabel}</span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)] transition-transform duration-150',
              open && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>
        {!open && hint && (
          <span className="text-xs text-[var(--warna-teks-muted)]">{hint}</span>
        )}
      </div>

      {open && (
        <div
          id={panelId}
          className={cn('gmg-panel-reveal mt-4', panelClassName)}
        >
          {children}
        </div>
      )}
    </div>
  );
}
