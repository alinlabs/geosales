import crypto from 'node:crypto';
import type { PeranAdmin } from '@/types/domain';

export type BucketScope = 'public' | 'private';

export interface MediaObjectRecord {
  id: string;
  bucketScope: BucketScope;
  objectKey: string;
  originalName: string;
  mimeType: string;
  byteSize: number;
  altText: string;
  uploadedBy: string;
  createdAtIso: string;
  storageBackend: 'cloudflare_r2' | 'development_memory';
  publicUrl: string | null;
}

export const R2_LIMITS = {
  maxPublicBytes: 5 * 1024 * 1024, // 5 MB
  maxPrivateBytes: 10 * 1024 * 1024, // 10 MB
} as const;

const ALLOWED_PUBLIC_MIME = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

const ALLOWED_PRIVATE_MIME = new Map<string, string>([
  ['application/pdf', 'pdf'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export interface R2EnvConfig {
  accountId: string;
  publicBucket: string;
  privateBucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string | null;
}

export function readR2ConfigFromEnv(): R2EnvConfig | null {
  if (typeof process === 'undefined' || !process.env) return null;
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const publicBucket = process.env.CLOUDFLARE_R2_PUBLIC_BUCKET?.trim();
  const privateBucket = process.env.CLOUDFLARE_R2_PRIVATE_BUCKET?.trim();
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim();
  const publicBaseUrl = process.env.CLOUDFLARE_R2_PUBLIC_BASE_URL?.trim() || null;

  if (
    !accountId ||
    !publicBucket ||
    !privateBucket ||
    !accessKeyId ||
    !secretAccessKey
  ) {
    return null;
  }

  return {
    accountId,
    publicBucket,
    privateBucket,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl: publicBaseUrl ? publicBaseUrl.replace(/\/+$/, '') : null,
  };
}

export function detectBinaryMimeFromSignature(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }

  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

export interface ValidatedUploadFile {
  ok: boolean;
  error?: string;
  mimeType?: string;
  extension?: string;
}

export function validateR2UploadCandidate(params: {
  scope: BucketScope;
  declaredMime: string;
  bytes: Uint8Array;
}): ValidatedUploadFile {
  const { scope, declaredMime, bytes } = params;

  if (bytes.byteLength === 0) {
    return { ok: false, error: 'Berkas unggahan kosong.' };
  }

  const maxBytes =
    scope === 'public' ? R2_LIMITS.maxPublicBytes : R2_LIMITS.maxPrivateBytes;
  if (bytes.byteLength > maxBytes) {
    return {
      ok: false,
      error: `Ukuran berkas melebihi batas ${Math.round(maxBytes / (1024 * 1024))} MB untuk bucket ${scope}.`,
    };
  }

  const normalizedMime = declaredMime.trim().toLowerCase();
  if (normalizedMime === 'image/svg+xml' || normalizedMime === 'text/html') {
    return {
      ok: false,
      error: 'Format SVG/HTML aktif tidak diperbolehkan demi mencegah eksekusi skrip.',
    };
  }

  const allowedMap =
    scope === 'public' ? ALLOWED_PUBLIC_MIME : ALLOWED_PRIVATE_MIME;
  const ext = allowedMap.get(normalizedMime);
  if (!ext) {
    return {
      ok: false,
      error:
        scope === 'public'
          ? 'Bucket media publik hanya menerima berkas JPEG, PNG, atau WebP.'
          : 'Bucket dokumen privat hanya menerima berkas PDF, JPEG, PNG, atau WebP.',
    };
  }

  const detectedMime = detectBinaryMimeFromSignature(bytes);
  if (!detectedMime || detectedMime !== normalizedMime) {
    return {
      ok: false,
      error:
        'Signature isi berkas tidak cocok dengan tipe MIME yang dideklarasikan.',
    };
  }

  return { ok: true, mimeType: detectedMime, extension: ext };
}

export function generateRandomR2ObjectKey(
  scope: BucketScope,
  extension: string,
  now = new Date(),
): string {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const randomId = crypto.randomUUID();
  const safeExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  return `${scope === 'public' ? 'media' : 'dokumen'}/${year}/${month}/${randomId}.${safeExt}`;
}

function hmacSha256(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function sha256Hex(data: string | Uint8Array): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Menghasilkan presigned GET URL S3-compatible berumur pendek untuk objek Cloudflare R2 privat.
 */
export function buildR2PresignedGetUrl(params: {
  config: R2EnvConfig;
  bucketName: string;
  objectKey: string;
  expiresInSeconds?: number;
  now?: Date;
}): string {
  const { config, bucketName, objectKey, expiresInSeconds = 120 } = params;
  const now = params.now ?? new Date();
  const amzDate = now
    .toISOString()
    .replace(/[:-]|\.\d{3}/g, '')
    .slice(0, 15) + 'Z';
  const dateStamp = amzDate.slice(0, 8);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const cleanKey = objectKey.replace(/^\/+/, '');
  const canonicalUri = `/${encodeURIComponent(bucketName)}/${cleanKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')}`;
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const queryParams = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(Math.min(Math.max(expiresInSeconds, 30), 600)),
    'X-Amz-SignedHeaders': 'host',
  });
  const sortedEntries = [...queryParams.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  );
  const canonicalQuery = sortedEntries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuery,
    `host:${host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, 'auto');
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign)
    .digest('hex');

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export function canRoleAccessR2Scope(
  role: PeranAdmin | null | undefined,
  scope: BucketScope,
  operation: 'read' | 'write' | 'delete',
): boolean {
  if (!role) return false;
  if (scope === 'public') {
    if (operation === 'read') return true;
    return (
      role === 'editor' ||
      role === 'admin' ||
      role === 'super_admin' ||
      role === 'developer'
    );
  }
  // Private documents: default deny for viewer and editor!
  return role === 'admin' || role === 'super_admin' || role === 'developer';
}
