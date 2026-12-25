import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import {
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Plus,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utilitas/cn';
import {
  GDRIVE_FILE_ACCEPT,
  MAX_GDRIVE_BULK_FILES,
  setPendingGdriveFiles,
} from '../lib/pending-upload-files';

interface MenuPosition {
  top: number;
  right: number;
}

export function DokumenTambahMenu({
  folderScope = 'management',
}: {
  folderScope?: 'management' | 'sales';
} = {}) {
  const navigate = useNavigate();
  const scopeQuery = folderScope === 'sales' ? 'scope=sales' : '';
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function computePosition(): MenuPosition | null {
    const trigger = triggerRef.current;
    if (!trigger) return null;
    const rect = trigger.getBoundingClientRect();
    const measuredWidth = menuRef.current?.offsetWidth ?? 200;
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

  function handleTriggerUpload() {
    setOpen(false);
    // Buka file picker secara sinkron di dalam event klik agar tidak diblokir browser
    fileInputRef.current?.click();
  }

  function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (selected.length === 0) return;

    setPendingGdriveFiles(selected.slice(0, MAX_GDRIVE_BULK_FILES));
    navigate(scopeQuery ? `/admin/dokumen/tambah?${scopeQuery}` : '/admin/dokumen/tambah');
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

  const itemClass =
    'flex w-full items-start gap-2.5 whitespace-nowrap px-3 py-2 text-left transition-colors hover:bg-[var(--warna-permukaan-sekunder)] focus-visible:bg-[var(--warna-permukaan-sekunder)] focus-visible:outline-none cursor-pointer';

  const menuPortal =
    open && position && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Pilih jenis dokumen baru"
            data-floating-popup="true"
            data-testid="menu-tambah-dokumen"
            style={{
              position: 'fixed',
              top: `${position.top}px`,
              right: `${position.right}px`,
              zIndex: 1100,
            }}
            className="w-max max-w-[calc(100vw-16px)] overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-elevated)] py-1 shadow-[var(--bayangan-elevated)]"
          >
            <button
              type="button"
              role="menuitem"
              data-testid="menu-item-upload-file"
              onClick={handleTriggerUpload}
              className={itemClass}
            >
              <Upload
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warna-aksen-emas)]"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Upload File
                </span>
                <span className="block text-[11px] text-[var(--warna-teks-muted)]">
                  Pilih 1 atau banyak file sekaligus
                </span>
              </span>
            </button>

            <div
              role="separator"
              className="my-1 border-t border-[var(--warna-border)]"
            />

            <button
              type="button"
              role="menuitem"
              data-testid="menu-item-buat-spreadsheet"
              onClick={() => {
                setOpen(false);
                navigate(
                  scopeQuery
                    ? `/admin/dokumen/tambah?tipe=sheets&${scopeQuery}`
                    : '/admin/dokumen/tambah?tipe=sheets',
                );
              }}
              className={itemClass}
            >
              <FileSpreadsheet
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Buat Spreadsheet
                </span>
                <span className="block text-[11px] text-[var(--warna-teks-muted)]">
                  Buka lembar kerja Google Sheets
                </span>
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="menu-item-buat-docs"
              onClick={() => {
                setOpen(false);
                navigate(
                  scopeQuery
                    ? `/admin/dokumen/tambah?tipe=docs&${scopeQuery}`
                    : '/admin/dokumen/tambah?tipe=docs',
                );
              }}
              className={itemClass}
            >
              <FileText
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-400"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-[var(--warna-teks-utama)]">
                  Buat Docs
                </span>
                <span className="block text-[11px] text-[var(--warna-teks-muted)]">
                  Buka editor dokumen Google Docs
                </span>
              </span>
            </button>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={GDRIVE_FILE_ACCEPT}
        onChange={handleFilesSelected}
        data-testid="gdrive-menu-file-input"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      <button
        ref={triggerRef}
        type="button"
        data-testid="btn-tambah-dokumen"
        aria-label="Tambah dokumen atau folder"
        title="Tambah dokumen atau folder"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleToggle}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--warna-aksen-emas-bg)] bg-[var(--warna-aksen-emas-bg)] text-xs font-semibold text-[var(--warna-aksen-emas-teks-atas)] whitespace-nowrap cursor-pointer transition-colors duration-150 hover:border-[var(--warna-aksen-emas-hover)] hover:bg-[var(--warna-aksen-emas-hover)] sm:h-9 sm:w-auto sm:gap-1.5 sm:px-3"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Tambah</span>
        <ChevronDown
          className={cn(
            'hidden h-3.5 w-3.5 transition-transform duration-150 sm:inline-block',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      {menuPortal}
    </>
  );
}
