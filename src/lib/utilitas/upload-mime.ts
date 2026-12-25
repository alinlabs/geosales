export const ALLOWED_GDRIVE_UPLOAD_MIME_RE =
  /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|text\/(plain|csv)|image\/(png|jpeg|webp|gif))$/i;

export const ALLOWED_IMAGE_UPLOAD_MIME_RE =
  /^image\/(jpeg|png|webp|gif)$/i;

const EXTENSION_TO_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  md: 'text/plain',
  log: 'text/plain',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'application/x-pdf': 'application/pdf',
  'text/x-csv': 'text/csv',
  'application/csv': 'text/csv',
};

function getFileExtension(fileName: string | undefined | null): string {
  const clean = String(fileName ?? '').trim().toLowerCase();
  const dot = clean.lastIndexOf('.');
  if (dot < 0 || dot === clean.length - 1) return '';
  return clean.slice(dot + 1);
}

/**
 * Normalizes and infers MIME type from browser-reported type and file extension.
 * Handles Windows/browser quirks such as empty type, application/octet-stream,
 * image/jpg, or application/vnd.ms-excel for CSV files.
 */
export function normalizeUploadMimeType(
  rawMime: string | undefined | null,
  fileName: string | undefined | null,
): string {
  const lower = String(rawMime ?? '').trim().toLowerCase();
  const base = lower.split(';')[0]?.trim() ?? '';
  const ext = getFileExtension(fileName);
  const extMime = ext ? EXTENSION_TO_MIME[ext] : undefined;

  if (base && MIME_ALIASES[base]) {
    return MIME_ALIASES[base]!;
  }
  if (ext === 'csv' && base === 'application/vnd.ms-excel') {
    return 'text/csv';
  }
  if (
    !base ||
    base === 'application/octet-stream' ||
    base === 'binary/octet-stream'
  ) {
    return extMime ?? (base || 'application/octet-stream');
  }
  if (
    !ALLOWED_GDRIVE_UPLOAD_MIME_RE.test(base) &&
    extMime &&
    ALLOWED_GDRIVE_UPLOAD_MIME_RE.test(extMime)
  ) {
    return extMime;
  }
  return base;
}

export function resolveSafeGDriveUploadMime(
  rawMime: string | undefined | null,
  fileName: string | undefined | null,
): { mimeType: string; allowed: boolean } {
  const mimeType = normalizeUploadMimeType(rawMime, fileName);
  return {
    mimeType,
    allowed: ALLOWED_GDRIVE_UPLOAD_MIME_RE.test(mimeType),
  };
}

export function resolveSafeImageUploadMime(
  rawMime: string | undefined | null,
  fileName: string | undefined | null,
): { mimeType: string; allowed: boolean } {
  const mimeType = normalizeUploadMimeType(rawMime, fileName);
  return {
    mimeType,
    allowed: ALLOWED_IMAGE_UPLOAD_MIME_RE.test(mimeType),
  };
}
