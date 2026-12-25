export const MAX_GDRIVE_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_GDRIVE_BULK_FILES = 20;
export const GDRIVE_FILE_ACCEPT =
  '.pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.xlsx,.csv,.txt,.pptx';

let pendingUploadFiles: File[] = [];

export function setPendingGdriveFiles(files: readonly File[]): void {
  pendingUploadFiles = [...files];
}

export function getPendingGdriveFiles(): File[] {
  return [...pendingUploadFiles];
}

export function clearPendingGdriveFiles(): void {
  pendingUploadFiles = [];
}

export function stripFileExtension(fileName: string): string {
  const cleaned = fileName.trim();
  if (!cleaned) return 'Dokumen Baru';
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot <= 0) return cleaned;
  const stem = cleaned.slice(0, lastDot).trim();
  return stem || cleaned;
}

export function formatUploadSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateGdriveUploadFile(
  file: Pick<File, 'name' | 'size'>,
): { ok: true } | { ok: false; message: string } {
  if (!file.name.trim()) {
    return { ok: false, message: 'Nama berkas tidak valid.' };
  }
  if (file.size <= 0) {
    return { ok: false, message: 'Berkas kosong dan tidak dapat diunggah.' };
  }
  if (file.size > MAX_GDRIVE_FILE_BYTES) {
    return { ok: false, message: 'Ukuran berkas melebihi batas 10 MB.' };
  }
  return { ok: true };
}
