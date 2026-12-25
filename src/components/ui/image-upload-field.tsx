import type { ReactNode } from 'react';
import { ImagePlus } from 'lucide-react';

export interface ImageUploadFieldProps {
  title: string;
  hasImages: boolean;
  onTriggerUpload: () => void;
  isUploading?: boolean;
  disabled?: boolean;
  triggerTestId?: string;
  emptyCardTestId?: string;
  children?: ReactNode;
}

export function ImageUploadField({
  title,
  hasImages,
  onTriggerUpload,
  isUploading = false,
  disabled = false,
  triggerTestId,
  emptyCardTestId,
  children,
}: ImageUploadFieldProps) {
  const isBlocked = isUploading || disabled;

  if (!hasImages) {
    return (
      <button
        type="button"
        disabled={isBlocked}
        onClick={onTriggerUpload}
        data-testid={emptyCardTestId ?? triggerTestId}
        className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--warna-border-kuat)] bg-[var(--warna-latar)] px-4 py-6 text-center transition-colors hover:border-[var(--warna-aksen-emas)] hover:bg-[var(--warna-permukaan-sekunder)]/50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <ImagePlus
          className="h-5 w-5 text-[var(--warna-aksen-emas)]"
          aria-hidden="true"
        />
        <span className="text-xs font-medium text-[var(--warna-teks-sekunder)]">
          {isUploading ? 'Mengunggah gambar...' : 'Klik untuk memilih gambar'}
        </span>
        <span className="text-[11px] font-light text-[var(--warna-teks-muted)]">
          Unggah Gambar PNG/JPG/WEBP
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-normal text-[var(--warna-teks-muted)]">
          {title}
        </p>
        <button
          type="button"
          disabled={isBlocked}
          onClick={onTriggerUpload}
          data-testid={triggerTestId}
          className="shrink-0 text-xs font-semibold text-[var(--warna-aksen-emas)] transition-opacity hover:underline disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {isUploading ? 'Mengunggah...' : 'Unggah Gambar'}
        </button>
      </div>
      {children}
    </div>
  );
}
