import { fetchWithTimeout, isAbortOrTimeoutError } from '@/lib/utilitas/fetch-timeout';
import {
  IMAGEKIT_FILE_ID_RE,
  buildImageKitSearchQuery,
  extractCanonicalImageKitPath,
  extractImageKitFolderAndName,
  isImageKitUrl,
  type NormalizedImageKitDeleteTarget,
} from '@/lib/utilitas/imagekit-crud';

export interface ImageKitServerConfig {
  configured: boolean;
  privateKey: string;
  urlEndpoint: string | null;
  folder: string;
}

export interface ImageKitFileRecord {
  fileId: string;
  name: string;
  filePath: string;
  url: string;
  thumbnailUrl?: string;
  size?: number;
  fileType?: string;
  mime?: string;
  tags?: string[];
  customCoordinates?: string | null;
  customMetadata?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export function buildImageKitBasicAuthHeader(privateKey: string): string {
  return `Basic ${Buffer.from(`${privateKey}:`).toString('base64')}`;
}

export function getImageKitServerConfig(
  subFolder: 'catatan' | 'keuangan' | 'presensi',
): ImageKitServerConfig {
  const privateKey = (process.env.IMAGEKIT_PRIVATE_KEY ?? '').trim();
  const rawBase = (process.env.IMAGEKIT_UPLOAD_FOLDER ?? '/gmg-portal')
    .trim()
    .replace(/\/+$/, '');
  const baseFolder = rawBase
    ? rawBase.startsWith('/')
      ? rawBase
      : `/${rawBase}`
    : '/gmg-portal';
  return {
    configured: Boolean(privateKey),
    privateKey,
    urlEndpoint: (process.env.IMAGEKIT_URL_ENDPOINT ?? '').trim() || null,
    folder: `${baseFolder}/${subFolder}`,
  };
}

/**
 * Lists files in ImageKit (optionally scoped to a folder or search term).
 */
export async function listImageKitFilesDirect(
  cfg: ImageKitServerConfig,
  options?: {
    path?: string;
    searchQuery?: string;
    limit?: number;
    skip?: number;
  },
): Promise<{
  ok: boolean;
  status: number;
  files: ImageKitFileRecord[];
  message?: string;
}> {
  if (!cfg.configured) {
    return {
      ok: false,
      status: 503,
      files: [],
      message: 'ImageKit.io belum dikonfigurasi di server.',
    };
  }

  const params = new URLSearchParams();
  params.set('type', 'file');
  params.set('limit', String(Math.min(100, Math.max(1, options?.limit ?? 50))));
  if (options?.skip && options.skip > 0) {
    params.set('skip', String(Math.floor(options.skip)));
  }
  if (options?.path) {
    params.set('path', options.path);
  } else if (!options?.searchQuery) {
    params.set('path', cfg.folder);
  }
  if (options?.searchQuery) {
    params.set('searchQuery', options.searchQuery);
  }

  try {
    const resp = await fetchWithTimeout(
      `https://api.imagekit.io/v1/files?${params.toString()}`,
      {
        method: 'GET',
        headers: {
          Authorization: buildImageKitBasicAuthHeader(cfg.privateKey),
        },
      },
      12_000,
    );
    const data = (await resp.json().catch(() => null)) as
      | ImageKitFileRecord[]
      | { message?: string }
      | null;
    if (!resp.ok || !Array.isArray(data)) {
      return {
        ok: false,
        status: resp.status || 502,
        files: [],
        message:
          (data && !Array.isArray(data) && data.message) ||
          'Gagal membaca daftar berkas dari ImageKit.io.',
      };
    }
    return { ok: true, status: 200, files: data };
  } catch (err) {
    const isTimeout = isAbortOrTimeoutError(err);
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      files: [],
      message: isTimeout
        ? 'Koneksi ke ImageKit.io melewati batas waktu.'
        : 'Tidak dapat terhubung ke layanan ImageKit.io.',
    };
  }
}

/**
 * Fetches metadata details of a single file from ImageKit.
 */
export async function getImageKitFileDetailDirect(
  cfg: ImageKitServerConfig,
  fileId: string,
): Promise<{
  ok: boolean;
  status: number;
  file?: ImageKitFileRecord;
  message?: string;
}> {
  if (!cfg.configured) {
    return {
      ok: false,
      status: 503,
      message: 'ImageKit.io belum dikonfigurasi di server.',
    };
  }
  if (!IMAGEKIT_FILE_ID_RE.test(fileId)) {
    return {
      ok: false,
      status: 400,
      message: 'ID berkas ImageKit.io tidak valid.',
    };
  }
  try {
    const resp = await fetchWithTimeout(
      `https://api.imagekit.io/v1/files/${encodeURIComponent(fileId)}/details`,
      {
        method: 'GET',
        headers: {
          Authorization: buildImageKitBasicAuthHeader(cfg.privateKey),
        },
      },
      12_000,
    );
    const data = (await resp.json().catch(() => null)) as
      | (ImageKitFileRecord & { message?: string })
      | null;
    if (!resp.ok || !data?.fileId) {
      return {
        ok: false,
        status: resp.status || 502,
        message: data?.message || 'Berkas tidak ditemukan di ImageKit.io.',
      };
    }
    return { ok: true, status: 200, file: data };
  } catch (err) {
    const isTimeout = isAbortOrTimeoutError(err);
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      message: isTimeout
        ? 'Koneksi ke ImageKit.io melewati batas waktu.'
        : 'Tidak dapat terhubung ke layanan ImageKit.io.',
    };
  }
}

/**
 * Updates metadata of a file in ImageKit (tags, customCoordinates, customMetadata).
 */
export async function updateImageKitFileDirect(
  cfg: ImageKitServerConfig,
  fileId: string,
  patch: {
    tags?: string[] | null;
    customCoordinates?: string | null;
    customMetadata?: Record<string, unknown>;
  },
): Promise<{
  ok: boolean;
  status: number;
  file?: ImageKitFileRecord;
  message?: string;
}> {
  if (!cfg.configured) {
    return {
      ok: false,
      status: 503,
      message: 'ImageKit.io belum dikonfigurasi di server.',
    };
  }
  if (!IMAGEKIT_FILE_ID_RE.test(fileId)) {
    return {
      ok: false,
      status: 400,
      message: 'ID berkas ImageKit.io tidak valid.',
    };
  }
  const body: Record<string, unknown> = {};
  if (patch.tags !== undefined) {
    body.tags = Array.isArray(patch.tags)
      ? patch.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
      : null;
  }
  if (patch.customCoordinates !== undefined) {
    body.customCoordinates = patch.customCoordinates;
  }
  if (patch.customMetadata !== undefined && patch.customMetadata !== null) {
    body.customMetadata = patch.customMetadata;
  }

  try {
    const resp = await fetchWithTimeout(
      `https://api.imagekit.io/v1/files/${encodeURIComponent(fileId)}/details`,
      {
        method: 'PATCH',
        headers: {
          Authorization: buildImageKitBasicAuthHeader(cfg.privateKey),
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify(body),
      },
      12_000,
    );
    const data = (await resp.json().catch(() => null)) as
      | (ImageKitFileRecord & { message?: string })
      | null;
    if (!resp.ok || !data?.fileId) {
      return {
        ok: false,
        status: resp.status || 502,
        message: data?.message || 'Gagal memperbarui metadata di ImageKit.io.',
      };
    }
    return { ok: true, status: 200, file: data };
  } catch (err) {
    const isTimeout = isAbortOrTimeoutError(err);
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      message: isTimeout
        ? 'Koneksi ke ImageKit.io melewati batas waktu.'
        : 'Tidak dapat terhubung ke layanan ImageKit.io.',
    };
  }
}

/**
 * Resolves an ImageKit fileId from its public URL using ImageKit's List Files API.
 */
export async function resolveImageKitFileIdByUrl(
  cfg: ImageKitServerConfig,
  rawUrl: string,
): Promise<string | null> {
  if (!cfg.configured || !isImageKitUrl(rawUrl, cfg.urlEndpoint)) {
    return null;
  }
  const parsed = extractImageKitFolderAndName(rawUrl, cfg.urlEndpoint);
  if (!parsed) return null;

  const query = buildImageKitSearchQuery(parsed.fileName, parsed.folder);
  const res = await listImageKitFilesDirect(cfg, {
    searchQuery: query,
    limit: 10,
  });

  let candidates = res.ok ? res.files : [];
  // Fallback: search by filename only if exact folder query returned empty.
  if (candidates.length === 0) {
    const fallbackRes = await listImageKitFilesDirect(cfg, {
      searchQuery: buildImageKitSearchQuery(parsed.fileName, null),
      limit: 10,
    });
    candidates = fallbackRes.ok ? fallbackRes.files : [];
  }

  if (candidates.length === 0) return null;
  const targetCanonical = extractCanonicalImageKitPath(rawUrl);
  const exactMatch = candidates.find(
    (f) => extractCanonicalImageKitPath(f.url) === targetCanonical,
  );
  if (exactMatch && IMAGEKIT_FILE_ID_RE.test(exactMatch.fileId)) {
    return exactMatch.fileId;
  }
  const pathMatch = candidates.find(
    (f) =>
      f.name === parsed.fileName &&
      (f.filePath.toLowerCase() ===
        `${parsed.folder === '/' ? '' : parsed.folder}/${parsed.fileName}`.toLowerCase() ||
        candidates.length === 1),
  );
  if (pathMatch && IMAGEKIT_FILE_ID_RE.test(pathMatch.fileId)) {
    return pathMatch.fileId;
  }
  return null;
}

/**
 * Deletes a file from ImageKit directly by fileId or by URL fallback lookup.
 * Treats HTTP 404 (already deleted) as success so retries remain idempotent.
 */
export async function deleteImageKitFileDirect(
  cfg: ImageKitServerConfig,
  target: NormalizedImageKitDeleteTarget,
): Promise<{
  ok: boolean;
  status: number;
  skipped?: boolean;
  fileId?: string;
  notFound?: boolean;
  message?: string;
}> {
  if (!cfg.configured) {
    return {
      ok: true,
      status: 200,
      skipped: true,
      message:
        'ImageKit.io belum dikonfigurasi; tidak ada berkas jarak jauh yang dihapus.',
    };
  }

  let resolvedFileId = target.fileId?.trim() ?? '';
  if (!IMAGEKIT_FILE_ID_RE.test(resolvedFileId) && target.url) {
    resolvedFileId = (await resolveImageKitFileIdByUrl(cfg, target.url)) ?? '';
  }

  if (!IMAGEKIT_FILE_ID_RE.test(resolvedFileId)) {
    if (target.url && isImageKitUrl(target.url, cfg.urlEndpoint)) {
      return {
        ok: true,
        status: 200,
        notFound: true,
        message: 'Berkas sudah tidak ditemukan di ImageKit.io.',
      };
    }
    return {
      ok: false,
      status: 400,
      message: 'ID berkas atau URL ImageKit.io tidak valid.',
    };
  }

  try {
    const resp = await fetchWithTimeout(
      `https://api.imagekit.io/v1/files/${encodeURIComponent(resolvedFileId)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: buildImageKitBasicAuthHeader(cfg.privateKey),
        },
      },
      12_000,
    );
    if (resp.status === 404) {
      return {
        ok: true,
        status: 200,
        fileId: resolvedFileId,
        notFound: true,
      };
    }
    if (!resp.ok) {
      const body = (await resp.json().catch(() => null)) as {
        message?: string;
      } | null;
      return {
        ok: false,
        status: resp.status || 502,
        fileId: resolvedFileId,
        message:
          body?.message || 'Gagal menghapus berkas gambar dari ImageKit.io.',
      };
    }
    return {
      ok: true,
      status: 200,
      fileId: resolvedFileId,
    };
  } catch (err) {
    const isTimeout = isAbortOrTimeoutError(err);
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      fileId: resolvedFileId,
      message: isTimeout
        ? 'Koneksi ke ImageKit.io melewati batas waktu saat menghapus gambar.'
        : 'Tidak dapat terhubung ke layanan ImageKit.io saat menghapus gambar.',
    };
  }
}
