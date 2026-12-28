import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { MoreVertical } from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import { getVisualViewportMetrics } from '@/lib/utilitas/visual-viewport';

export interface ActionMenuItem {
  label: string;
  onClick?: () => void;
  href?: string;
  state?: unknown;
  external?: boolean;
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  variant?: 'default' | 'danger';
  disabled?: boolean;
}

export interface ActionMenuProps {
  ariaLabel: string;
  items: ActionMenuItem[];
  className?: string;
}

interface MenuPosition {
  top: number;
  right: number;
  placement: 'bottom' | 'top';
}

export function ActionMenu({ ariaLabel, items, className }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const visibleItems = items.filter(Boolean);

  function computePosition(): MenuPosition | null {
    const trigger = triggerRef.current;
    if (!trigger) return null;
    const rect = trigger.getBoundingClientRect();
    const vp = getVisualViewportMetrics();
    const measuredHeight = menuRef.current?.offsetHeight ?? visibleItems.length * 40 + 10;
    const measuredWidth = menuRef.current?.offsetWidth ?? 140;
    const margin = 8;

    const spaceBelow = vp.bottom - rect.bottom;
    const spaceAbove = rect.top - vp.top;
    const placement: 'bottom' | 'top' =
      spaceBelow < measuredHeight + margin && spaceAbove > measuredHeight + margin
        ? 'top'
        : 'bottom';

    const top =
      placement === 'bottom'
        ? rect.bottom + 4
        : Math.max(vp.top + margin, rect.top - measuredHeight - 4);

    let right = window.innerWidth - rect.right;
    if (right < margin) right = margin;
    if (right + measuredWidth > vp.width - margin) {
      right = Math.max(margin, vp.width - measuredWidth - margin);
    }

    return { top, right, placement };
  }

  function handleToggle(event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }
    setPosition(computePosition());
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    setPosition(computePosition());

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node | null;
      if (
        menuRef.current &&
        target &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleScrollOrResize() {
      setOpen(false);
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open]);

  if (visibleItems.length === 0) return null;

  const menuPortal =
    open && position && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: `${position.top}px`,
              right: `${position.right}px`,
              zIndex: 1340,
            }}
            className={cn(
              'w-max max-w-[calc(100vw-16px)] overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-elevated)] py-1 shadow-[var(--bayangan-elevated)]',
            )}
          >
            {visibleItems.map((item, idx) => {
              const Icon = item.icon;
              const isDanger = item.variant === 'danger';
              const prevIsDefault =
                idx > 0 && visibleItems[idx - 1]?.variant !== 'danger';

              const itemClass = cn(
                'flex min-h-10 w-full cursor-pointer items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:px-3 sm:py-2 sm:text-xs',
                isDanger
                  ? 'text-[var(--warna-error)] hover:bg-[var(--warna-error-bg)]'
                  : 'text-[var(--warna-teks-utama)] hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)]',
              );

              const content = (
                <>
                  {Icon && (
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  )}
                  <span className="whitespace-nowrap">{item.label}</span>
                </>
              );

              return (
                <div key={item.label}>
                  {isDanger && prevIsDefault && (
                    <div
                      role="separator"
                      className="my-1 border-t border-[var(--warna-border)]"
                    />
                  )}
                  {item.href ? (
                    item.external ? (
                      <a
                        role="menuitem"
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpen(false)}
                        className={itemClass}
                      >
                        {content}
                      </a>
                    ) : (
                      <Link
                        role="menuitem"
                        to={item.href}
                        state={item.state}
                        onClick={() => setOpen(false)}
                        className={itemClass}
                      >
                        {content}
                      </Link>
                    )
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen(false);
                        item.onClick?.();
                      }}
                      className={itemClass}
                    >
                      {content}
                    </button>
                  )}
                </div>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleToggle}
        className={cn(
          'inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-md p-0 text-[var(--warna-teks-sekunder)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warna-focus-ring)]',
          open &&
            'bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-aksen-emas)]',
          className,
        )}
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>
      {menuPortal}
    </>
  );
}
