import { adminFetch } from '@/lib/keamanan/admin-session-client';
import {
  isSafeThumbnailDataUrl,
  normalizeThumbnailPreviewRows,
  normalizeThumbnailPreviewText,
  parseCsvPreviewRows,
  type ThumbnailPreviewPayload,
} from '@/lib/utilitas/dokumen-thumbnail';
import type { DokumenFilingTipe } from '@/types/blueprint';

const MAX_CONCURRENT_REQUESTS = 3;
const MAX_CACHE_ENTRIES = 120;

const previewCache = new Map<string, ThumbnailPreviewPayload>();
const inFlight = new Map<string, Promise<ThumbnailPreviewPayload>>();
let thumbnailActionSupported = true;

let activeCount = 0;
const waitQueue: Array<() => void> = [];

function acquireSlot(): Promise<void> {
  if (activeCount < MAX_CONCURRENT_REQUESTS) {
    activeCount++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waitQueue.push(() => {
      activeCount++;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = waitQueue.shift();
  if (next) next();
}

function storeCache(fileId: string, payload: ThumbnailPreviewPayload): void {
  if (previewCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey) previewCache.delete(oldestKey);
  }
  previewCache.set(fileId, payload);
}

function parseServerThumbnailResponse(data: unknown): ThumbnailPreviewPayload {
  if (!data || typeof data !== 'object') return { kind: 'none' };
  const rec = data as Record<string, unknown>;
  const contentType =
    typeof rec.contentType === 'string' ? rec.contentType.trim() : 'none';

  if (contentType === 'image' && isSafeThumbnailDataUrl(rec.dataUrl)) {
    return { kind: 'image', dataUrl: rec.dataUrl.trim() };
  }
  if (contentType === 'sheet_preview') {
    const rows = normalizeThumbnailPreviewRows(rec.previewRows, 8, 5);
    if (rows.length > 0) return { kind: 'sheet', rows };
  }
  if (contentType === 'csv_preview' && typeof rec.previewText === 'string') {
    const rows = parseCsvPreviewRows(rec.previewText, 8, 5);
    if (rows.length > 0) return { kind: 'sheet', rows };
  }
  if (contentType === 'text_preview' && typeof rec.previewText === 'string') {
    const text = normalizeThumbnailPreviewText(rec.previewText, 480);
    if (text) return { kind: 'text', text };
  }
  return { kind: 'none' };
}

function isUnsupportedThumbnailError(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const rec = data as Record<string, unknown>;
  const msg = String(rec.message ?? rec.pesan ?? '');
  return /tidak dikenali|unknown action|thumbnail/i.test(msg);
}

async function fetchWorkspaceContentFallback(
  fileId: string,
  tipe: DokumenFilingTipe,
): Promise<ThumbnailPreviewPayload> {
  if (tipe === 'sheets') {
    const res = await adminFetch('/api/admin/gdrive-apps-script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'read_sheet', fileId }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      rows?: unknown;
    } | null;
    if (res.ok && data?.ok) {
      const rows = normalizeThumbnailPreviewRows(data.rows, 8, 5);
      if (rows.length > 0) return { kind: 'sheet', rows };
    }
    return { kind: 'none' };
  }

  if (tipe === 'docs') {
    const res = await adminFetch('/api/admin/gdrive-apps-script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'read_doc', fileId }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      content?: unknown;
    } | null;
    if (res.ok && data?.ok) {
      const text = normalizeThumbnailPreviewText(data.content, 480);
      if (text) return { kind: 'text', text };
    }
    return { kind: 'none' };
  }

  return { kind: 'none' };
}

export function getCachedRemoteThumbnail(
  fileId: string,
): ThumbnailPreviewPayload | null {
  return previewCache.get(fileId) ?? null;
}

export function clearRemoteThumbnailCache(): void {
  previewCache.clear();
  inFlight.clear();
  thumbnailActionSupported = true;
}

export async function fetchAuthenticatedDriveThumbnail(
  fileId: string,
  tipe: DokumenFilingTipe,
): Promise<ThumbnailPreviewPayload> {
  const cached = previewCache.get(fileId);
  if (cached) return cached;

  const existing = inFlight.get(fileId);
  if (existing) return existing;

  const task = (async (): Promise<ThumbnailPreviewPayload> => {
    await acquireSlot();
    try {
      let result: ThumbnailPreviewPayload = { kind: 'none' };

      if (thumbnailActionSupported) {
        const res = await adminFetch('/api/admin/gdrive-apps-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'thumbnail', fileId }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data && (data as { ok?: boolean }).ok) {
          result = parseServerThumbnailResponse(data);
        } else if (isUnsupportedThumbnailError(data)) {
          thumbnailActionSupported = false;
        }
      }

      if (result.kind === 'none' && (tipe === 'docs' || tipe === 'sheets')) {
        result = await fetchWorkspaceContentFallback(fileId, tipe);
      }

      storeCache(fileId, result);
      return result;
    } catch {
      return { kind: 'none' };
    } finally {
      inFlight.delete(fileId);
      releaseSlot();
    }
  })();

  inFlight.set(fileId, task);
  return task;
}
