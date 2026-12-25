import { adminFetch } from '@/lib/keamanan/admin-session-client';
import {
  normalizeImageKitDeleteBatch,
  normalizeImageKitDeleteTarget,
  type ImageKitAssetRef,
} from '@/lib/utilitas/imagekit-crud';

export type ImageKitEndpointPath =
  | '/api/admin/catatan-gambar'
  | '/api/admin/keuangan-bukti';

export interface ImageKitDeleteResult {
  ok: boolean;
  skipped?: boolean;
  deletedCount: number;
  failedCount: number;
  message?: string;
}

export interface ImageKitRemoteFileItem {
  fileId: string;
  name: string;
  filePath: string;
  url: string;
  thumbnailUrl?: string;
  size?: number;
  fileType?: string;
  mime?: string;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Deletes a single remote file from ImageKit via the admin API route.
 * Accepts either a fileId or an ImageKit URL (fallback resolution happens on the server).
 */
export async function deleteImageKitAsset(
  endpoint: ImageKitEndpointPath,
  target: ImageKitAssetRef,
): Promise<ImageKitDeleteResult> {
  const normalized = normalizeImageKitDeleteTarget(target);
  if (!normalized) {
    return {
      ok: true,
      skipped: true,
      deletedCount: 0,
      failedCount: 0,
    };
  }

  try {
    const response = await adminFetch(endpoint, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(normalized),
    });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      skipped?: boolean;
      message?: string;
      pesan?: string;
    } | null;

    if (!response.ok || payload?.ok === false) {
      return {
        ok: false,
        deletedCount: 0,
        failedCount: 1,
        message:
          payload?.message ||
          payload?.pesan ||
          'Gagal menghapus berkas dari ImageKit.io.',
      };
    }

    return {
      ok: true,
      skipped: Boolean(payload?.skipped),
      deletedCount: payload?.skipped ? 0 : 1,
      failedCount: 0,
      message: payload?.message,
    };
  } catch (err) {
    return {
      ok: false,
      deletedCount: 0,
      failedCount: 1,
      message:
        err instanceof Error
          ? err.message
          : 'Koneksi gagal saat menghapus berkas dari ImageKit.io.',
    };
  }
}

/**
 * Deletes multiple ImageKit files in one batch request.
 */
export async function deleteImageKitAssetsBatch(
  endpoint: ImageKitEndpointPath,
  targets: readonly ImageKitAssetRef[],
): Promise<ImageKitDeleteResult> {
  const normalized = normalizeImageKitDeleteBatch(targets);
  if (normalized.length === 0) {
    return {
      ok: true,
      skipped: true,
      deletedCount: 0,
      failedCount: 0,
    };
  }

  if (normalized.length === 1 && normalized[0]) {
    return deleteImageKitAsset(endpoint, normalized[0]);
  }

  try {
    const response = await adminFetch(endpoint, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: normalized }),
    });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      skipped?: boolean;
      deletedCount?: number;
      failedCount?: number;
      message?: string;
      pesan?: string;
    } | null;

    if (!response.ok || payload?.ok === false) {
      return {
        ok: false,
        deletedCount: payload?.deletedCount ?? 0,
        failedCount: payload?.failedCount ?? normalized.length,
        message:
          payload?.message ||
          payload?.pesan ||
          'Sebagian atau seluruh berkas gagal dihapus dari ImageKit.io.',
      };
    }

    return {
      ok: true,
      skipped: Boolean(payload?.skipped),
      deletedCount: payload?.deletedCount ?? (payload?.skipped ? 0 : normalized.length),
      failedCount: payload?.failedCount ?? 0,
      message: payload?.message,
    };
  } catch (err) {
    return {
      ok: false,
      deletedCount: 0,
      failedCount: normalized.length,
      message:
        err instanceof Error
          ? err.message
          : 'Koneksi gagal saat menghapus berkas dari ImageKit.io.',
    };
  }
}

/**
 * Updates metadata (tags, customCoordinates, customMetadata) of an ImageKit file.
 */
export async function updateImageKitAssetMetadata(
  endpoint: ImageKitEndpointPath,
  payload: {
    fileId: string;
    tags?: string[] | null;
    customCoordinates?: string | null;
    customMetadata?: Record<string, unknown>;
  },
): Promise<{ ok: boolean; message?: string; file?: ImageKitRemoteFileItem }> {
  try {
    const response = await adminFetch(endpoint, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
      pesan?: string;
      file?: ImageKitRemoteFileItem;
    } | null;
    if (!response.ok || data?.ok === false) {
      return {
        ok: false,
        message:
          data?.message ||
          data?.pesan ||
          'Gagal memperbarui metadata berkas di ImageKit.io.',
      };
    }
    return {
      ok: true,
      file: data?.file,
      message: data?.message,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Koneksi gagal saat memperbarui metadata ImageKit.io.',
    };
  }
}

/**
 * Lists files inside the space's ImageKit folder.
 */
export async function listImageKitAssets(
  endpoint: ImageKitEndpointPath,
  params?: { limit?: number; skip?: number; search?: string },
): Promise<{ ok: boolean; files: ImageKitRemoteFileItem[]; message?: string }> {
  const qs = new URLSearchParams({ list: '1' });
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.skip) qs.set('skip', String(params.skip));
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  try {
    const response = await adminFetch(`${endpoint}?${qs.toString()}`, {
      method: 'GET',
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      files?: ImageKitRemoteFileItem[];
      message?: string;
      pesan?: string;
    } | null;
    if (!response.ok || !data?.ok) {
      return {
        ok: false,
        files: [],
        message:
          data?.message ||
          data?.pesan ||
          'Gagal memuat daftar berkas dari ImageKit.io.',
      };
    }
    return {
      ok: true,
      files: Array.isArray(data.files) ? data.files : [],
    };
  } catch (err) {
    return {
      ok: false,
      files: [],
      message:
        err instanceof Error
          ? err.message
          : 'Koneksi gagal saat memuat daftar berkas ImageKit.io.',
    };
  }
}
