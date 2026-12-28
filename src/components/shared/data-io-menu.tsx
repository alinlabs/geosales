import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  FileDown,
  FileJson,
  FilePlus2,
  FileSpreadsheet,
  Files,
  Image as ImageIcon,
  Printer,
  TableProperties,
  Upload,
} from 'lucide-react';
import { FLOATING_POPUP_OPEN_EVENT } from '@/components/layout/sidebar-notification-bell';
import { cn } from '@/lib/utilitas/cn';

export interface DataIoExtraItem {
  id: string;
  label: string;
  onSelect: () => void;
  kind?: 'xlsx' | 'csv' | 'template' | 'combined';
}

export interface DataIoMenuProps {
  mode: 'import' | 'export';
  kind?: 'data' | 'image';
  label?: string;
  tone?: 'onRed' | 'default';
  disabled?: boolean;
  showLabelOnDesktop?: boolean;
  testId?: string;
  onSelectExcel?: () => void;
  onSelectJson?: () => void;
  onSelectPdf?: () => void;
  onSelectImage?: () => void;
  onSelectCsv?: () => void;
  onSelectCsvSemicolon?: () => void;
  onSelectCombinedXlsx?: () => void;
  onSelectTemplateXlsx?: () => void;
  onSelectPrint?: () => void;
  extraItems?: readonly DataIoExtraItem[];
}

interface MenuCoords {
  top: number;
  right: number;
}

export function DataIoMenu({
  mode,
  kind = 'data',
  label,
  tone = 'onRed',
  disabled = false,
  showLabelOnDesktop = false,
  testId,
  onSelectExcel,
  onSelectJson,
  onSelectPdf,
  onSelectImage,
  onSelectCsv,
  onSelectCsvSemicolon,
  onSelectCombinedXlsx,
  onSelectTemplateXlsx,
  onSelectPrint,
  extraItems,
}: DataIoMenuProps) {
  const popupId = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    setCoords({
      top: Math.round(rect.bottom + 8),
      right: Math.max(8, Math.round(window.innerWidth - rect.right)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;

    window.dispatchEvent(
      new CustomEvent(FLOATING_POPUP_OPEN_EVENT, {
        detail: { sourceId: popupId },
      }),
    );

    function handleOtherPopup(event: Event) {
      const detail = (event as CustomEvent<{ sourceId?: string }>).detail;
      if (detail?.sourceId !== popupId) {
        setOpen(false);
      }
    }

    function handleOutside(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleScrollOrResize() {
      setOpen(false);
    }

    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener(FLOATING_POPUP_OPEN_EVENT, handleOtherPopup);

    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener(FLOATING_POPUP_OPEN_EVENT, handleOtherPopup);
    };
  }, [open, popupId]);

  const Icon = mode === 'import' ? Upload : Download;
  const resolvedLabel =
    label ?? (mode === 'import' ? 'Impor' : 'Ekspor');
  const resolvedAriaLabel =
    mode === 'import'
      ? `${resolvedLabel} (Excel, CSV, JSON)`
      : kind === 'image'
        ? `${resolvedLabel} (Gambar, PDF)`
        : `${resolvedLabel} (Excel, JSON, PDF)`;

  const menuItemClass =
    'flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-xs font-medium text-[var(--warna-teks-utama)] transition-colors hover:bg-[var(--warna-permukaan-sekunder)] hover:text-[var(--warna-aksen-emas)] cursor-pointer';

  const hasExtras = Boolean(
    (mode === 'export' &&
      kind === 'data' &&
      (onSelectCombinedXlsx ||
        onSelectTemplateXlsx ||
        onSelectCsv ||
        onSelectCsvSemicolon)) ||
      (extraItems && extraItems.length > 0),
  );

  const menuPortal =
    open && coords && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={resolvedAriaLabel}
            data-floating-popup="true"
            data-testid={testId ? `${testId}-menu` : undefined}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              right: `${coords.right}px`,
              zIndex: 1100,
            }}
            className="w-max min-w-[188px] max-w-[calc(100vw-16px)] overflow-hidden rounded-lg border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] p-1 shadow-[var(--bayangan-elevated)]"
          >
            {mode === 'import' && (
              <>
                {onSelectExcel && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-xlsx` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectExcel();
                    }}
                    className={menuItemClass}
                  >
                    <TableProperties
                      className="h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <span>Impor Excel (.xlsx)</span>
                  </button>
                )}
                {onSelectCsv && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-csv` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectCsv();
                    }}
                    className={menuItemClass}
                  >
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Impor CSV (.csv)</span>
                  </button>
                )}
                {onSelectJson && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-json` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectJson();
                    }}
                    className={menuItemClass}
                  >
                    <FileJson
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Impor JSON (.json)</span>
                  </button>
                )}
              </>
            )}

            {mode === 'export' && kind === 'image' && (
              <>
                {onSelectPrint && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-print` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectPrint();
                    }}
                    className={menuItemClass}
                  >
                    <Printer
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Cetak (Print)</span>
                  </button>
                )}
                {onSelectImage && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-image` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectImage();
                    }}
                    className={menuItemClass}
                  >
                    <ImageIcon
                      className="h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <span>Ekspor Gambar (.png)</span>
                  </button>
                )}
                {onSelectPdf && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-pdf` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectPdf();
                    }}
                    className={menuItemClass}
                  >
                    <FileDown
                      className="h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <span>Ekspor PDF (.pdf)</span>
                  </button>
                )}
              </>
            )}

            {mode === 'export' && kind === 'data' && (
              <>
                {onSelectExcel && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-xlsx` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectExcel();
                    }}
                    className={menuItemClass}
                  >
                    <TableProperties
                      className="h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <span>Ekspor Excel (.xlsx)</span>
                  </button>
                )}
                {onSelectJson && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-json` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectJson();
                    }}
                    className={menuItemClass}
                  >
                    <FileJson
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Ekspor JSON (.json)</span>
                  </button>
                )}
                {onSelectPdf && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-pdf` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectPdf();
                    }}
                    className={menuItemClass}
                  >
                    <FileDown
                      className="h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <span>Ekspor PDF (.pdf)</span>
                  </button>
                )}

                {hasExtras && (
                  <div
                    className="my-1 border-t border-[var(--warna-border)]"
                    role="separator"
                  />
                )}

                {onSelectCombinedXlsx && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-xlsx-combined` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectCombinedXlsx();
                    }}
                    className={menuItemClass}
                  >
                    <Files
                      className="h-3.5 w-3.5 shrink-0 text-[var(--warna-aksen-emas)]"
                      aria-hidden="true"
                    />
                    <span>Excel Gabungan (.xlsx)</span>
                  </button>
                )}

                {onSelectTemplateXlsx && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-xlsx-template` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectTemplateXlsx();
                    }}
                    className={menuItemClass}
                  >
                    <FilePlus2
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Template Excel (.xlsx)</span>
                  </button>
                )}

                {onSelectCsv && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-csv` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectCsv();
                    }}
                    className={menuItemClass}
                  >
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Ekspor CSV (,)</span>
                  </button>
                )}

                {onSelectCsvSemicolon && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-csv-semi` : undefined}
                    onClick={() => {
                      setOpen(false);
                      onSelectCsvSemicolon();
                    }}
                    className={menuItemClass}
                  >
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Ekspor CSV Excel ID (;)</span>
                  </button>
                )}

                {extraItems?.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    data-testid={testId ? `${testId}-${item.id}` : undefined}
                    onClick={() => {
                      setOpen(false);
                      item.onSelect();
                    }}
                    className={menuItemClass}
                  >
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </button>
                ))}
              </>
            )}
          </div>,
          document.body,
        )
      : null;

  const triggerClass =
    tone === 'onRed'
      ? open
        ? 'bg-white/20 text-white'
        : 'text-white/90 hover:bg-white/15 hover:text-white'
      : open
        ? 'border border-[var(--warna-aksen-emas)]/40 bg-[var(--warna-permukaan-sekunder)] text-[var(--warna-aksen-emas)]'
        : 'border border-[var(--warna-border-kuat)] bg-[var(--warna-permukaan)] text-[var(--warna-teks-utama)] hover:border-[var(--warna-aksen-emas)] hover:text-[var(--warna-aksen-emas)]';

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={resolvedAriaLabel}
        title={resolvedAriaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId}
        className={cn(
          'inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md p-0 text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer',
          showLabelOnDesktop ? 'sm:w-auto sm:gap-1.5 sm:px-3' : 'sm:w-9',
          triggerClass,
        )}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {showLabelOnDesktop && (
          <span className="hidden sm:inline">{resolvedLabel}</span>
        )}
      </button>
      {menuPortal}
    </div>
  );
}
