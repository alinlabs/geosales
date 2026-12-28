import {
  buildGoogleEmbedUrl,
  buildGoogleThumbnailUrl,
  buildGoogleViewUrl,
  validateGoogleAppsScriptUrl,
} from '@/lib/utilitas/google-workspace';
import {
  extractUniqueCategoriesFromItems,
  normalizeRakFolderList,
  sanitizeRakFolderName,
  sortRakFolderNames,
} from '@/lib/utilitas/dokumen-rak';
import { resolveSafeGDriveUploadMime } from '@/lib/utilitas/upload-mime';
import type { DokumenFilingTipe } from '@/types/blueprint';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_BASE64_LENGTH = Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 64;
export const GOOGLE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
export const WORKER_SESSION_REQUIRED_MSG =
  'Sesi cloud (Cloudflare Worker) belum aktif atau sudah berakhir. Silakan keluar lalu masuk kembali agar Google Drive dapat digunakan.';

export const READ_ACTIONS = new Set([
  'ping',
  'list',
  'list_folders',
  'get',
  'thumbnail',
  'read_doc',
  'read_sheet',
]);

export const WRITE_ACTIONS = new Set([
  'create_folder',
  'create_doc',
  'create_sheet',
  'update_doc',
  'update_sheet',
  'upload',
  'rename',
  'move',
  'delete',
]);

export interface UpstreamFile {
  id?: string;
  fileId?: string;
  kind?: string;
  name?: string;
  title?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  embedUrl?: string;
  thumbnailUrl?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
  size?: number;
  category?: string;
  createdAt?: string;
  updatedAt?: string;
  url?: string;
  webViewLink?: string;
  downloadUrl?: string;
  docType?: string;
  embedAccess?: string;
  publicLinkActive?: boolean;
}

export interface UpstreamListResponse {
  ok?: boolean;
  message?: string;
  pesan?: string;
  files?: UpstreamFile[];
  items?: UpstreamFile[];
  folders?: unknown;
  hasRootFiles?: boolean;
  rootFolderName?: string;
  rootFolderId?: string;
}

export interface UpstreamActionPayload extends UpstreamListResponse {
  file?: UpstreamFile;
  folder?: { id?: string; name?: string; url?: string };
  content?: string;
  rows?: unknown[];
  sheetName?: string;
  rowCount?: number;
  fileId?: string;
  rootFolderUrl?: string;
  embedAccess?: string;
  contentType?: string;
  dataUrl?: string;
  mimeType?: string;
  previewText?: string;
  previewRows?: unknown;
}

export function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function getAppsScriptConfig(userGasUrl?: string): {
  configured: boolean;
  url: string;
  token: string;
  source: 'akun' | 'env' | 'none';
} {
  const accountUrl = validateGoogleAppsScriptUrl(userGasUrl);
  const envUrl = validateGoogleAppsScriptUrl(process.env.GOOGLE_APPS_SCRIPT_URL);
  const url = accountUrl || envUrl;
  const source: 'akun' | 'env' | 'none' = accountUrl
    ? 'akun'
    : envUrl
      ? 'env'
      : 'none';
  const token = (process.env.GOOGLE_APPS_SCRIPT_TOKEN ?? '').trim();
  return {
    configured: Boolean(url),
    url,
    token,
    source,
  };
}

function sanitizeSafeGoogleUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'docs.google.com' && host !== 'drive.google.com') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeUpstreamFile(raw: UpstreamFile | null | undefined) {
  if (!raw || typeof raw !== 'object') return null;
  const rawId =
    typeof raw.fileId === 'string' && raw.fileId.trim()
      ? raw.fileId
      : typeof raw.id === 'string'
        ? raw.id
        : '';
  const fileId = rawId.trim();
  if (!GOOGLE_FILE_ID_RE.test(fileId)) return null;

  const rawKind =
    typeof raw.kind === 'string' ? raw.kind.trim().toLowerCase() : 'file';
  const kind: DokumenFilingTipe =
    rawKind === 'docs' || rawKind === 'sheets' ? rawKind : 'file';

  const canonicalUrl = buildGoogleViewUrl(fileId, kind);
  const canonicalEmbedUrl = buildGoogleEmbedUrl(fileId, kind);
  const canonicalThumbnailUrl = buildGoogleThumbnailUrl(fileId, 600);

  return {
    fileId,
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 140)
        : 'Dokumen Tanpa Judul',
    mimeType:
      typeof raw.mimeType === 'string' && raw.mimeType.trim()
        ? raw.mimeType.trim().slice(0, 120)
        : null,
    kind,
    category:
      typeof raw.category === 'string' && raw.category.trim()
        ? raw.category.trim().slice(0, 80)
        : 'Umum',
    sizeBytes:
      typeof raw.sizeBytes === 'number' && Number.isFinite(raw.sizeBytes)
        ? Math.max(0, Math.round(raw.sizeBytes))
        : null,
    url: sanitizeSafeGoogleUrl(canonicalUrl) ?? sanitizeSafeGoogleUrl(raw.url),
    embedUrl:
      sanitizeSafeGoogleUrl(canonicalEmbedUrl) ??
      sanitizeSafeGoogleUrl(raw.embedUrl),
    thumbnailUrl:
      sanitizeSafeGoogleUrl(raw.thumbnailUrl) ??
      sanitizeSafeGoogleUrl(canonicalThumbnailUrl),
    createdAtIso:
      typeof raw.createdAtIso === 'string' ? raw.createdAtIso : undefined,
    updatedAtIso:
      typeof raw.updatedAtIso === 'string' ? raw.updatedAtIso : undefined,
  };
}

export function isUnsupportedActionMessage(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return /tidak dikenali|unknown action|list_folders/i.test(raw);
}

export function buildFoldersPayload(
  data: UpstreamListResponse,
  source: 'list_folders' | 'list_fallback',
) {
  const rawFiles = Array.isArray(data.files)
    ? data.files
    : Array.isArray(data.items)
      ? data.items
      : [];
  const hasExplicitFolders = Array.isArray(data.folders);
  const folderNames = hasExplicitFolders
    ? sortRakFolderNames(normalizeRakFolderList(data.folders as unknown[]))
    : extractUniqueCategoriesFromItems(
        rawFiles.map((item) => ({ category: item?.category })),
      );
  const hasRootFiles =
    typeof data.hasRootFiles === 'boolean'
      ? data.hasRootFiles
      : !hasExplicitFolders &&
        rawFiles.some(
          (item) =>
            typeof item?.category === 'string' &&
            item.category.trim().toLowerCase() === 'umum',
        );

  return {
    ok: true,
    configured: true,
    source,
    folders: folderNames,
    hasRootFiles,
    rootFolderName:
      typeof data.rootFolderName === 'string' ? data.rootFolderName : undefined,
    rootFolderId:
      typeof data.rootFolderId === 'string' ? data.rootFolderId : undefined,
  };
}

export function buildDirectUpstreamPayload(params: {
  actionName: string;
  body: Record<string, unknown>;
  outgoingBody: Record<string, unknown>;
  resolvedFolderScope: 'management' | 'sales';
  scopedRootFolderId: string;
  token?: string;
}): { ok: true; payload: Record<string, unknown> } | { ok: false; message: string } {
  const { actionName, body, outgoingBody, resolvedFolderScope, scopedRootFolderId, token } = params;
  const upstreamPayload: Record<string, unknown> = {
    action: actionName,
    folderScope: resolvedFolderScope,
  };
  if (scopedRootFolderId) upstreamPayload.rootFolderId = scopedRootFolderId;
  if (token) upstreamPayload.token = token;

  if (actionName === 'create_folder') {
    const rawCategory =
      typeof body.category === 'string' && body.category.trim()
        ? body.category
        : typeof body.name === 'string'
          ? body.name
          : '';
    const category = sanitizeRakFolderName(rawCategory);
    if (category.length < 2) {
      return { ok: false, message: 'Nama folder wajib diisi minimal 2 karakter.' };
    }
    upstreamPayload.category = category;
    upstreamPayload.name = category;
  } else if (actionName === 'create_doc' || actionName === 'create_sheet') {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 2 || title.length > 120) {
      return { ok: false, message: 'Judul dokumen wajib diisi antara 2–120 karakter.' };
    }
    upstreamPayload.title = title;
    upstreamPayload.category = sanitizeRakFolderName(body.category) || 'Umum';
    if (actionName === 'create_doc' && typeof body.content === 'string') {
      upstreamPayload.content = body.content.slice(0, 200000);
    }
    if (actionName === 'create_sheet' && Array.isArray(body.rows)) {
      upstreamPayload.rows = body.rows.slice(0, 500);
    }
  } else if (
    actionName === 'get' ||
    actionName === 'thumbnail' ||
    actionName === 'read_doc' ||
    actionName === 'read_sheet'
  ) {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId)) {
      return { ok: false, message: 'ID berkas Google Drive tidak valid.' };
    }
    upstreamPayload.fileId = fileId;
    if (actionName === 'read_sheet' && typeof body.sheetName === 'string' && body.sheetName.trim()) {
      upstreamPayload.sheetName = body.sheetName.trim().slice(0, 100);
    }
  } else if (actionName === 'update_doc') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId)) {
      return { ok: false, message: 'ID dokumen Google Docs tidak valid.' };
    }
    upstreamPayload.fileId = fileId;
    upstreamPayload.content = typeof body.content === 'string' ? body.content.slice(0, 200000) : '';
    if (typeof body.title === 'string' && body.title.trim().length >= 2) {
      upstreamPayload.title = body.title.trim().slice(0, 120);
    }
  } else if (actionName === 'update_sheet') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId) || !Array.isArray(body.rows)) {
      return { ok: false, message: 'ID spreadsheet atau data baris tidak valid.' };
    }
    upstreamPayload.fileId = fileId;
    upstreamPayload.rows = body.rows.slice(0, 500);
    if (typeof body.sheetName === 'string' && body.sheetName.trim()) {
      upstreamPayload.sheetName = body.sheetName.trim().slice(0, 100);
    }
    if (typeof body.title === 'string' && body.title.trim().length >= 2) {
      upstreamPayload.title = body.title.trim().slice(0, 120);
    }
  } else if (actionName === 'upload') {
    const title = typeof outgoingBody.title === 'string' ? outgoingBody.title.trim() : '';
    const fileName = typeof outgoingBody.fileName === 'string' ? outgoingBody.fileName.trim() : '';
    const mimeType = typeof outgoingBody.mimeType === 'string' ? outgoingBody.mimeType.trim() : '';
    const contentBase64 = typeof outgoingBody.contentBase64 === 'string' ? outgoingBody.contentBase64.trim() : '';
    if (title.length < 2 || title.length > 120) {
      return { ok: false, message: 'Judul berkas wajib diisi antara 2–120 karakter.' };
    }
    const resolvedMime = resolveSafeGDriveUploadMime(mimeType, fileName || title);
    if (!resolvedMime.allowed) {
      return { ok: false, message: 'Format berkas tidak diizinkan untuk diunggah ke Google Drive.' };
    }
    if (!contentBase64 || contentBase64.length > MAX_BASE64_LENGTH) {
      return { ok: false, message: 'Ukuran berkas tidak valid atau melebihi batas 10 MB.' };
    }
    upstreamPayload.title = title;
    upstreamPayload.fileName = (fileName || title).slice(0, 120);
    upstreamPayload.mimeType = resolvedMime.mimeType;
    upstreamPayload.contentBase64 = contentBase64;
    upstreamPayload.category = sanitizeRakFolderName(outgoingBody.category) || 'Umum';
  } else if (actionName === 'rename') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId) || title.length < 2 || title.length > 120) {
      return { ok: false, message: 'ID berkas atau judul baru tidak valid.' };
    }
    upstreamPayload.fileId = fileId;
    upstreamPayload.title = title;
    const cleanCategory = sanitizeRakFolderName(body.category);
    if (cleanCategory) upstreamPayload.category = cleanCategory;
  } else if (actionName === 'move') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    const category = sanitizeRakFolderName(body.category);
    if (!GOOGLE_FILE_ID_RE.test(fileId) || category.length < 2) {
      return { ok: false, message: 'ID berkas dan folder kategori tujuan wajib diisi.' };
    }
    upstreamPayload.fileId = fileId;
    upstreamPayload.category = category;
  } else if (actionName === 'delete') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId)) {
      return { ok: false, message: 'ID berkas Google Drive tidak valid.' };
    }
    upstreamPayload.fileId = fileId;
  }

  return { ok: true, payload: upstreamPayload };
}
