import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  FolderOpen,
  LayoutGrid,
  Layers,
  List,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import type {
  GdriveLayoutMode,
  GdriveOrganizationMode,
  GdriveViewPrefs,
} from '@/lib/utilitas/dokumen-view';

interface MenuPosition {
  top: number;
  right: number;
}

export interface DokumenViewMenuProps {
  prefs: GdriveViewPrefs;
  onChange: (next: GdriveViewPrefs) => void;
}

export function DokumenViewMenu({ prefs, onChange }: DokumenViewMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function computePosition(): MenuPosition | null {
    const trigger = triggerRef.current;
    if (!trigger) return null;
    const rect = trigger.getBoundingClientRect();
    const measuredWidth = menuRef.current?.offsetWidth ?? 210;
    const margin = 8;
    let right = window.innerWidth - rect.right;
    if (right < margin) right = margin;
    if (right + measuredWidth > window.innerWidth - margin) {
      right = Math.max(margin, window.innerWidth - measuredWidth - margin);
    }
    return {
      top: rect.bottom + 6,
      right,
    };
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

  function handleSelectMode(mode: GdriveOrganizationMode) {
    onChange({ ...prefs, mode });
    setOpen(false);
  }

  function handleSelectLayout(layout: GdriveLayoutMode) {
    onChange({ ...prefs, layout });
    setOpen(false);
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

  const itemClass = (active: boolean) =>
    cn(
      'flex w-full items-center justify-between gap-4 whitespace-nowrap px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--warna-permukaan-sekunder)] focus-visible:bg-[var(--warna-permukaan-sekunder)] focus-visible:outline-none cursor-pointer',
      active
        ? 'font-semibold text-[var(--warna-aksen-emas)]'
        : 'text-[var(--warna-teks-utama)]',
    );

  const menuPortal =
    open && position && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Pengaturan tampilan G-Drive"
            data-floating-popup="true"
            data-testid="menu-gdrive-view-settings"
            style={{
              position: 'fixed',
              top: `${position.top}px`,
              right: `${position.right}px`,
              zIndex: 1100,
            }}
            className="w-max max-w-[calc(100vw-16px)] overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-elevated)] py-1.5 shadow-[var(--bayangan-elevated)]"
          >
            <p className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--warna-teks-muted)]">
              Mode Tampilan
            </p>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={prefs.mode === 'semua'}
              data-testid="gdrive-mode-semua"
              onClick={() => handleSelectMode('semua')}
              className={itemClass(prefs.mode === 'semua')}
            >
              <span className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Semua File
              </span>
              {prefs.mode === 'semua' && (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={prefs.mode === 'folder'}
              data-testid="gdrive-mode-folder"
              onClick={() => handleSelectMode('folder')}
              className={itemClass(prefs.mode === 'folder')}
            >
              <span className="flex items-center gap-2">
                <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Folder
              </span>
              {prefs.mode === 'folder' && (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>

            <div
              role="separator"
              className="my-1.5 border-t border-[var(--warna-border)]"
            />

            <p className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--warna-teks-muted)]">
              Tata Letak
            </p>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={prefs.layout === 'grid'}
              data-testid="gdrive-layout-grid"
              onClick={() => handleSelectLayout('grid')}
              className={itemClass(prefs.layout === 'grid')}
            >
              <span className="flex items-center gap-2">
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Card Grid
              </span>
              {prefs.layout === 'grid' && (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={prefs.layout === 'list'}
              data-testid="gdrive-layout-list"
              onClick={() => handleSelectLayout('list')}
              className={itemClass(prefs.layout === 'list')}
            >
              <span className="flex items-center gap-2">
                <List className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                List
              </span>
              {prefs.layout === 'list' && (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-label="Pengaturan tampilan G-Drive"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Pengaturan tampilan"
        data-testid="btn-gdrive-view-settings"
        className={cn(
          'inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md p-0 transition-colors cursor-pointer',
          open
            ? 'bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-aksen-emas)]'
            : 'text-[var(--warna-teks-sekunder)] hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-teks-utama)]',
        )}
      >
        <Settings className="h-4 w-4" aria-hidden="true" />
      </button>
      {menuPortal}
    </>
  );
}
