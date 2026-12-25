import type { CatatanUmumGambar } from '@/types/blueprint';

export const CATATAN_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CATATAN_IMAGE_MAX_COUNT = 10;

export const CATATAN_ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export function hasValidImageMagicBytes(
  bytes: Uint8Array,
  mimeType: string,
): boolean {
  if (bytes.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === 'image/gif') {
    return (
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38
    );
  }
  if (mimeType === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export function inferMimeTypeFromFileName(fileName: string): string {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return '';
}

export function sanitizeImageFileName(
  rawName: string,
  mimeType: string,
): string {
  const ext =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
        ? 'webp'
        : mimeType === 'image/gif'
          ? 'gif'
          : 'jpg';
  const rawFile = rawName.split(/[\\/]/).pop() ?? '';
  const withoutExt = rawFile.replace(/^\.+/, '').replace(/\.[a-zA-Z0-9]+$/, '');
  const slug = withoutExt
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 72)
    .replace(/-+$/g, '');
  if (slug && slug.length >= 2) return `${slug}.${ext}`;
  return `lampiran-catatan-${Date.now()}.${ext}`;
}

export function validateNoteImageFileMeta(file: {
  name: string;
  type: string;
  size: number;
}): { ok: true; mimeType: string; safeName: string } | { ok: false; message: string } {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      message: 'Berkas gambar kosong atau tidak valid.',
    };
  }
  if (file.size > CATATAN_IMAGE_MAX_BYTES) {
    return {
      ok: false,
      message: 'Ukuran setiap gambar catatan maksimal 5 MB.',
    };
  }

  const normalizedType = (file.type || '').trim().toLowerCase();
  const mimeType = CATATAN_ALLOWED_IMAGE_MIME_TYPES.has(normalizedType)
    ? normalizedType
    : inferMimeTypeFromFileName(file.name);

  if (!CATATAN_ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return {
      ok: false,
      message: 'Format gambar harus JPG, PNG, WebP, atau GIF.',
    };
  }

  return {
    ok: true,
    mimeType,
    safeName: sanitizeImageFileName(file.name, mimeType),
  };
}

export function formatFileSizeCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

export function normalizeNoteImages(raw: unknown): CatatanUmumGambar[] {
  if (!Array.isArray(raw)) return [];
  const normalized: CatatanUmumGambar[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<CatatanUmumGambar>;
    if (typeof item.id !== 'string' || !item.id.trim()) continue;
    const hasMediaId = typeof item.mediaId === 'string' && item.mediaId.trim().length > 0;
    const hasUrl = typeof item.url === 'string' && item.url.trim().length > 0;
    if (!hasMediaId && !hasUrl) continue;

    normalized.push({
      id: item.id.trim(),
      fileName:
        typeof item.fileName === 'string' && item.fileName.trim()
          ? item.fileName.trim()
          : 'Lampiran gambar',
      mimeType:
        typeof item.mimeType === 'string' && item.mimeType.trim()
          ? item.mimeType.trim().toLowerCase()
          : 'image/png',
      sizeBytes:
        typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes)
          ? Math.max(0, Math.round(item.sizeBytes))
          : 0,
      ...(hasMediaId ? { mediaId: item.mediaId!.trim() } : {}),
      ...(hasUrl ? { url: item.url!.trim() } : {}),
      ...(typeof item.fileId === 'string' && item.fileId.trim()
        ? { fileId: item.fileId.trim() }
        : {}),
      uploadedAtIso:
        typeof item.uploadedAtIso === 'string' && item.uploadedAtIso.trim()
          ? item.uploadedAtIso
          : new Date().toISOString(),
    });
  }
  return normalized.slice(0, CATATAN_IMAGE_MAX_COUNT);
}

export function getNoteImageCount(note: {
  gambar?: readonly CatatanUmumGambar[];
}): number {
  return Array.isArray(note.gambar) ? note.gambar.length : 0;
}
