import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utilitas/cn';

export interface TabOption {
  id: string;
  label: string;
  prefix?: string;
}

export interface SegmentedTabsProps {
  ariaLabel: string;
  tabs: TabOption[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
  children: ReactNode;
}

export function SegmentedTabs({
  ariaLabel,
  tabs,
  activeId,
  onChange,
  className,
  children,
}: SegmentedTabsProps) {
  const baseId = useId();

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (tabs.length === 0) return;
    let nextIndex = index;

    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const target = tabs[nextIndex];
    if (target) {
      onChange(target.id);
      const nextBtn = document.getElementById(`${baseId}-tab-${target.id}`);
      nextBtn?.focus();
    }
  }

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] p-1 sm:flex-wrap"
      >
        {tabs.map((tab, idx) => {
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              id={`${baseId}-tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={active}
              aria-controls={`${baseId}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={cn(
                'inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 sm:min-h-9',
                active
                  ? 'bg-[var(--warna-permukaan)] text-[var(--warna-teks-utama)] shadow-[var(--bayangan-halus)]'
                  : 'text-[var(--warna-teks-sekunder)] hover:text-[var(--warna-teks-utama)]',
              )}
            >
              {tab.prefix && (
                <span
                  className={cn(
                    'tabular-nums text-[11px] font-semibold',
                    active
                      ? 'text-[var(--warna-aksen-emas)]'
                      : 'text-[var(--warna-teks-muted)]',
                  )}
                >
                  {tab.prefix}
                </span>
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeId}`}
        key={activeId}
        className="gmg-panel-reveal mt-4"
      >
        {children}
      </div>
    </div>
  );
}
