export const IMAGEKIT_FILE_ID_RE = /^[a-zA-Z0-9_-]{6,120}$/;

export interface ImageKitAssetRef {
  fileId?: string | null;
  url?: string | null;
}

export interface NormalizedImageKitDeleteTarget {
  fileId?: string;
  url?: string;
}

/**
 * Checks whether a URL points to ImageKit.io (either default ik.imagekit.io
 * / *.imagekit.io or an optional configured custom URL endpoint origin).
 */
export function isImageKitUrl(
  rawUrl?: string | null,
  configuredEndpoint?: string | null,
): boolean {
  const value = rawUrl?.trim() ?? '';
  if (!value) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'ik.imagekit.io' || host.endsWith('.imagekit.io')) {
      return true;
    }
    const endpoint = configuredEndpoint?.trim();
    if (endpoint) {
      const endpointUrl = new URL(endpoint);
      if (parsed.origin.toLowerCase() === endpointUrl.origin.toLowerCase()) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Extracts folder path and filename from an ImageKit URL, stripping query
 * parameters and inline transform segments ("/tr:...").
 */
export function extractImageKitFolderAndName(
  rawUrl: string,
  configuredEndpoint?: string | null,
): { folder: string; fileName: string } | null {
  if (!isImageKitUrl(rawUrl, configuredEndpoint)) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    let pathName = decodeURIComponent(parsed.pathname);

    // Strip configured endpoint base path if available.
    if (configuredEndpoint?.trim()) {
      try {
        const ep = new URL(configuredEndpoint.trim());
        const epPath = ep.pathname.replace(/\/+$/, '');
        if (epPath && pathName.startsWith(`${epPath}/`)) {
          pathName = pathName.slice(epPath.length);
        }
      } catch {
        // Ignore invalid endpoint override.
      }
    }

    const segments = pathName
      .split('/')
      .filter((seg) => seg.length > 0 && !seg.startsWith('tr:'));

    // For default ik.imagekit.io/<urlEndpointId>/..., drop the account ID segment.
    if (
      parsed.hostname.toLowerCase() === 'ik.imagekit.io' &&
      !configuredEndpoint?.trim() &&
      segments.length >= 2
    ) {
      segments.shift();
    }

    if (segments.length === 0) return null;
    const fileName = segments[segments.length - 1] ?? '';
    if (!fileName) return null;
    const folderSegments = segments.slice(0, -1);
    const folder = folderSegments.length > 0 ? `/${folderSegments.join('/')}` : '/';
    return { folder, fileName };
  } catch {
    return null;
  }
}

function escapeImageKitQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Builds a safe ImageKit searchQuery expression matching filename (and folder when known).
 */
export function buildImageKitSearchQuery(
  fileName: string,
  folder?: string | null,
): string {
  const safeName = escapeImageKitQueryValue(fileName.trim());
  const cleanFolder = folder?.trim();
  if (cleanFolder && cleanFolder !== '/') {
    const normalizedFolder = cleanFolder.startsWith('/')
      ? cleanFolder.replace(/\/+$/, '')
      : `/${cleanFolder.replace(/\/+$/, '')}`;
    return `name = "${safeName}" AND path = "${escapeImageKitQueryValue(normalizedFolder)}"`;
  }
  return `name = "${safeName}"`;
}

/**
 * Normalizes a delete target so callers can delete by fileId and/or ImageKit URL.
 */
export function normalizeImageKitDeleteTarget(
  input: ImageKitAssetRef,
  configuredEndpoint?: string | null,
): NormalizedImageKitDeleteTarget | null {
  const cleanFileId = input.fileId?.trim() ?? '';
  const cleanUrl = input.url?.trim() ?? '';

  const hasValidFileId = IMAGEKIT_FILE_ID_RE.test(cleanFileId);
  const hasImageKitUrl = isImageKitUrl(cleanUrl, configuredEndpoint);

  if (!hasValidFileId && !hasImageKitUrl) return null;

  return {
    ...(hasValidFileId ? { fileId: cleanFileId } : {}),
    ...(hasImageKitUrl ? { url: cleanUrl } : {}),
  };
}

export function normalizeImageKitDeleteBatch(
  items: readonly ImageKitAssetRef[],
  configuredEndpoint?: string | null,
): NormalizedImageKitDeleteTarget[] {
  const seen = new Set<string>();
  const out: NormalizedImageKitDeleteTarget[] = [];

  for (const item of items) {
    const normalized = normalizeImageKitDeleteTarget(item, configuredEndpoint);
    if (!normalized) continue;
    const key = `${normalized.fileId ?? ''}|${normalized.url ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
  }
  return out;
}

/**
 * Extracts normalized pathname from an ImageKit URL for exact file matching
 * during URL-based fileId lookup (ignoring query string / transform params).
 */
export function extractCanonicalImageKitPath(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const segments = decodeURIComponent(parsed.pathname)
      .split('/')
      .filter((seg) => seg.length > 0 && !seg.startsWith('tr:'));
    return `/${segments.join('/')}`.toLowerCase();
  } catch {
    return '';
  }
}

export type ImageKitUploadScope = 'keuangan' | 'catatan' | 'media' | 'presensi';

const IMAGEKIT_SCOPE_PREFIX_MAP: Record<ImageKitUploadScope, string> = {
  keuangan: 'bukti-keuangan',
  catatan: 'lampiran-catatan',
  media: 'gambar-media',
  presensi: 'presensi-sales',
};

const IMAGEKIT_ALLOWED_EXT_SET = new Set(['jpg', 'png', 'webp', 'gif']);

/**
 * Converts arbitrary text into a strict lowercase hyphen-separated slug
 * (never uses underscores or uppercase letters).
 */
export function slugifyImageKitSegment(
  raw?: string | null,
  maxLength = 44,
): string {
  const safeMax = Math.max(4, Math.floor(maxLength));
  const normalized = String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  if (normalized.length <= safeMax) return normalized;
  return normalized.slice(0, safeMax).replace(/-+$/g, '');
}

/**
 * Resolves a safe lowercase image extension for ImageKit uploads.
 */
export function getImageKitExtension(
  mimeType: string,
  rawName?: string | null,
): 'jpg' | 'png' | 'webp' | 'gif' {
  const normalizedMime = String(mimeType ?? '').trim().toLowerCase();
  if (normalizedMime === 'image/webp') return 'webp';
  if (normalizedMime === 'image/png') return 'png';
  if (normalizedMime === 'image/gif') return 'gif';
  if (normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg') {
    return 'jpg';
  }
  const lowerName = String(rawName ?? '').trim().toLowerCase();
  const ext = lowerName.includes('.') ? lowerName.split('.').pop() ?? '' : '';
  if (ext === 'jpeg') return 'jpg';
  if (IMAGEKIT_ALLOWED_EXT_SET.has(ext)) {
    return ext as 'jpg' | 'png' | 'webp' | 'gif';
  }
  return 'jpg';
}

function buildCompactDateStamp(date: Date): string {
  const y = String(date.getUTCFullYear());
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function buildRandomLowerToken(length = 6): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const buf = new Uint8Array(length);
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < length; i += 1) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[buf[i]! % alphabet.length];
  }
  return out;
}

/**
 * Generates a standardized lowercase hyphen-only filename for ImageKit uploads.
 * Examples:
 *  - keuangan + no context -> "bukti-keuangan-20261220-a1b2c3.webp"
 *  - keuangan + "DP Interior Studio" -> "bukti-keuangan-dp-interior-studio-20261220-a1b2c3.webp"
 *  - catatan + "Rapat Koordinasi Q1" -> "lampiran-catatan-rapat-koordinasi-q1-20261220-a1b2c3.webp"
 *
 * Strictly for ImageKit uploads only (not Google Drive).
 */
export function buildImageKitFileName(options: {
  ruang: ImageKitUploadScope | string;
  contextText?: string | null;
  originalName?: string | null;
  mimeType: string;
  now?: Date;
  uniqueSuffix?: string;
}): string {
  const scopeKey = String(options.ruang ?? '').trim().toLowerCase();
  const basePrefix =
    scopeKey in IMAGEKIT_SCOPE_PREFIX_MAP
      ? IMAGEKIT_SCOPE_PREFIX_MAP[scopeKey as ImageKitUploadScope]
      : slugifyImageKitSegment(scopeKey, 24) || 'gambar-media';

  const contextSlug = slugifyImageKitSegment(options.contextText, 40);
  let stem = basePrefix;
  if (contextSlug) {
    if (
      contextSlug === basePrefix ||
      contextSlug.startsWith(`${basePrefix}-`)
    ) {
      stem = contextSlug;
    } else {
      stem = `${basePrefix}-${contextSlug}`;
    }
  }

  stem = slugifyImageKitSegment(stem, 60) || basePrefix;

  const dateStamp = buildCompactDateStamp(options.now ?? new Date());
  const rawSuffix =
    options.uniqueSuffix !== undefined
      ? slugifyImageKitSegment(options.uniqueSuffix, 16)
      : buildRandomLowerToken(6);
  const ext = getImageKitExtension(options.mimeType, options.originalName);

  const parts = [stem, dateStamp, rawSuffix].filter(Boolean);
  return `${parts.join('-')}.${ext}`;
}

