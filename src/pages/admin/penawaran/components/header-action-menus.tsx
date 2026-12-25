import { Settings } from 'lucide-react';
import { DataIoMenu } from '@/components/shared/data-io-menu';
import { cn } from '@/lib/utilitas/cn';

export interface DokumenPrintMenuProps {
  onPrint: () => void;
  onDownloadPdf: () => void;
  onDownloadImage: () => void;
}

/**
 * Menu ekspor khusus dokumen/pratinjau visual: hanya Gambar (.png) dan PDF (.pdf)
 * (+ cetak), tanpa JSON atau Excel.
 */
export function DokumenPrintMenu({
  onPrint,
  onDownloadPdf,
  onDownloadImage,
}: DokumenPrintMenuProps) {
  return (
    <DataIoMenu
      mode="export"
      kind="image"
      tone="onRed"
      label="Ekspor Dokumen"
      testId="dokumen-header-print-btn"
      onSelectPrint={onPrint}
      onSelectImage={onDownloadImage}
      onSelectPdf={onDownloadPdf}
    />
  );
}

export interface DokumenSettingsButtonProps {
  active?: boolean;
  onClick: () => void;
}

export function DokumenSettingsButton({
  active = false,
  onClick,
}: DokumenSettingsButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Pengaturan dokumen"
      title="Pengaturan dokumen"
      data-testid="dokumen-header-settings-btn"
      className={cn(
        'inline-flex h-9 w-9 min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md p-0 text-white/90 transition-colors hover:bg-white/15 hover:text-white cursor-pointer',
        active && 'bg-white/20 text-white',
      )}
    >
      <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>
  );
}
