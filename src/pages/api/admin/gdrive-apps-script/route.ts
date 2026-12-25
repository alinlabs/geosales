import type { Route } from './+types/route';
import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  buildGoogleEmbedUrl,
  buildGoogleThumbnailUrl,
  buildGoogleViewUrl,
  validateGoogleAppsScriptUrl,
} from '@/lib/utilitas/google-workspace';
import {
  isSafeThumbnailDataUrl,
  normalizeThumbnailPreviewRows,
  normalizeThumbnailPreviewText,
  parseCsvPreviewRows,
} from '@/lib/utilitas/dokumen-thumbnail';
import {
  extractUniqueCategoriesFromItems,
  normalizeRakFolderList,
  sanitizeRakFolderName,
  sortRakFolderNames,
} from '@/lib/utilitas/dokumen-rak';
import {
  diagnoseRequestAuthHeaders,
  logDiagError,
  logDiagInfo,
  logDiagWarn,
} from '@/lib/utilitas/dev-logger';
import { resolveSafeGDriveUploadMime } from '@/lib/utilitas/upload-mime';
import {
  assertAdminPermission,
  diagnoseAdminSessionFromRequest,
  verifyAdminSessionFromRequest,
} from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';
import type { DokumenFilingTipe } from '@/types/blueprint';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_BASE64_LENGTH = Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 64;
const GOOGLE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const WORKER_SESSION_REQUIRED_MSG =
  'Sesi cloud (Cloudflare Worker) belum aktif atau sudah berakhir. Silakan keluar lalu masuk kembali agar Google Drive dapat digunakan.';

const READ_ACTIONS = new Set([
  'ping',
  'list',
  'list_folders',
  'get',
  'thumbnail',
  'read_doc',
  'read_sheet',
]);
const WRITE_ACTIONS = new Set([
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

interface UpstreamFile {
  id?: unknown;
  fileId?: unknown;
  name?: unknown;
  mimeType?: unknown;
  kind?: unknown;
  category?: unknown;
  sizeBytes?: unknown;
  url?: unknown;
  embedUrl?: unknown;
  thumbnailUrl?: unknown;
  createdAtIso?: unknown;
  updatedAtIso?: unknown;
}

function jsonResponse(status: number, body: unknown) {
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

function getAppsScriptConfig(userGasUrl?: string): {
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

function normalizeUpstreamFile(raw: UpstreamFile | null | undefined) {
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

interface UpstreamListResponse {
  ok?: boolean;
  message?: string;
  pesan?: string;
  folders?: unknown;
  files?: UpstreamFile[];
  items?: UpstreamFile[];
  hasRootFiles?: boolean;
  rootFolderName?: string;
  rootFolderId?: string;
}

function isUnsupportedActionMessage(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return /tidak dikenali|unknown action|list_folders/i.test(raw);
}

function buildFoldersPayload(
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

export async function loader({ request }: Route.LoaderArgs) {
  const diagnosis = diagnoseAdminSessionFromRequest(request);
  const gate = assertAdminPermission(diagnosis.session, 'filing:read');
  if (!gate.ok) {
    const headerDiag = diagnoseRequestAuthHeaders(request);
    logDiagWarn({
      scope: 'api/admin/gdrive-apps-script',
      event: 'loader_auth_denied',
      status: gate.status,
      code: diagnosis.session ? 'FORBIDDEN' : diagnosis.reason,
      message: gate.message,
      meta: {
        reason: diagnosis.reason,
        hasSessionCookie: headerDiag.hasSessionCookie,
        hasAdminTokenHeader: headerDiag.hasAdminTokenHeader,
      },
    });
    return jsonResponse(gate.status, {
      ok: false,
      code: diagnosis.session ? 'FORBIDDEN' : diagnosis.reason,
      message: gate.message,
      diag: {
        reason: diagnosis.reason,
        hasSessionCookie: headerDiag.hasSessionCookie,
        hasAdminTokenHeader: headerDiag.hasAdminTokenHeader,
      },
    });
  }

  const workerUrl = getCloudflareWorkerUrl();
  if (workerUrl) {
    const health = await fetchWorkerHealthStatus();
    const hasAccountGasUrl = Boolean(
      validateGoogleAppsScriptUrl(gate.session.user.gasUrl),
    );
    return jsonResponse(200, {
      ok: true,
      mode: 'cloudflare_worker',
      configured: Boolean(health?.gdriveSiap) || hasAccountGasUrl,
      hasAccountGasUrl,
      workerLinked: Boolean(gate.session.workerToken),
      scriptPath: '/code/google.gs',
      bundlePath: '/code/google.gs',
    });
  }

  const cfg = getAppsScriptConfig(gate.session.user.gasUrl);
  return jsonResponse(200, {
    ok: true,
    mode: 'direct',
    configured: cfg.configured,
    source: cfg.source,
    scriptPath: '/code/google.gs',
    bundlePath: '/code/google.gs',
  });
}

export async function action({ request }: Route.ActionArgs) {
  const startedAt = Date.now();
  if (!verifySameOriginRequest(request)) {
    logDiagWarn({
      scope: 'api/admin/gdrive-apps-script',
      event: 'origin_rejected',
      status: 403,
    });
    return jsonResponse(403, {
      ok: false,
      code: 'INVALID_ORIGIN',
      message: 'Permintaan ditolak karena asal permintaan tidak sah.',
    });
  }

  const diagnosis = diagnoseAdminSessionFromRequest(request);
  const session = diagnosis.session ?? verifyAdminSessionFromRequest(request);
  if (!session) {
    const headerDiag = diagnoseRequestAuthHeaders(request);
    logDiagWarn({
      scope: 'api/admin/gdrive-apps-script',
      event: 'action_auth_denied',
      status: 401,
      code: diagnosis.reason,
      meta: {
        reason: diagnosis.reason,
        hasSessionCookie: headerDiag.hasSessionCookie,
        hasAdminTokenHeader: headerDiag.hasAdminTokenHeader,
      },
    });
    return jsonResponse(401, {
      ok: false,
      code: diagnosis.reason,
      message: 'Sesi admin tidak valid atau sudah berakhir. Silakan masuk kembali.',
      diag: {
        reason: diagnosis.reason,
        hasSessionCookie: headerDiag.hasSessionCookie,
        hasAdminTokenHeader: headerDiag.hasAdminTokenHeader,
      },
    });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(400, {
        ok: false,
        message: 'Format payload JSON tidak valid.',
      });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse(400, {
      ok: false,
      message: 'Permintaan tidak dapat dibaca sebagai JSON.',
    });
  }

  const actionName =
    typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
  const isRead = READ_ACTIONS.has(actionName);
  const isWrite = WRITE_ACTIONS.has(actionName);
  if (!isRead && !isWrite) {
    return jsonResponse(400, {
      ok: false,
      message: 'Aksi Google Apps Script tidak dikenali.',
    });
  }

  const gate = assertAdminPermission(
    session,
    isRead ? 'filing:read' : 'filing:write',
  );
  if (!gate.ok) {
    return jsonResponse(gate.status, {
      ok: false,
      message: gate.message,
    });
  }

  const requestedScopeRaw = String(body.folderScope ?? body.scope ?? '').trim().toLowerCase();
  const isSalesRole = session.user.role === 'sales';
  if (isSalesRole && requestedScopeRaw === 'management') {
    return jsonResponse(403, {
      ok: false,
      code: 'FOLDER_SCOPE_FORBIDDEN',
      message: 'Akun sales hanya memiliki akses ke folder Google Drive Sales.',
    });
  }
  const resolvedFolderScope: 'management' | 'sales' = isSalesRole
    ? 'sales'
    : requestedScopeRaw === 'sales'
      ? 'sales'
      : 'management';

  // Normalize upload MIME before forwarding to Worker or direct Apps Script
  let outgoingBody: Record<string, unknown> = {
    ...body,
    folderScope: resolvedFolderScope,
  };
  if (actionName === 'upload') {
    const fileName =
      typeof body.fileName === 'string' ? body.fileName.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const rawMime =
      typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
    const resolvedMime = resolveSafeGDriveUploadMime(rawMime, fileName || title);
    if (!resolvedMime.allowed) {
      logDiagWarn({
        scope: 'api/admin/gdrive-apps-script',
        event: 'upload_mime_rejected',
        status: 400,
        meta: {
          fileName: fileName || title,
          rawMime,
          resolvedMime: resolvedMime.mimeType,
        },
      });
      return jsonResponse(400, {
        ok: false,
        code: 'UNSUPPORTED_MIME',
        message: `Format berkas (${resolvedMime.mimeType}) belum diizinkan untuk diunggah ke Google Drive. Gunakan PDF, DOC/DOCX, XLSX, PPTX, TXT, CSV, atau gambar JPG/PNG/WebP/GIF.`,
        diag: { rawMime, resolvedMime: resolvedMime.mimeType },
      });
    }
    outgoingBody = {
      ...outgoingBody,
      mimeType: resolvedMime.mimeType,
      fileName: (fileName || title).slice(0, 120),
    };
  }

  const workerGdriveEndpoint = buildWorkerEndpointUrl('/api/gdrive');
  if (workerGdriveEndpoint) {
    if (!session.workerToken) {
      logDiagWarn({
        scope: 'api/admin/gdrive-apps-script',
        event: 'worker_session_missing',
        status: 401,
        code: 'WORKER_SESSION_REQUIRED',
        message: WORKER_SESSION_REQUIRED_MSG,
        meta: {
          action: actionName,
          email: session.user.email,
        },
      });
      return jsonResponse(401, {
        ok: false,
        configured: true,
        code: 'WORKER_SESSION_REQUIRED',
        message: WORKER_SESSION_REQUIRED_MSG,
        diag: {
          action: actionName,
          workerLinked: false,
        },
      });
    }

    try {
      const forwarded = await fetch(workerGdriveEndpoint, {
        method: 'POST',
        headers: buildForwardedWorkerAuthHeaders(
          request,
          { 'Content-Type': 'application/json; charset=utf-8' },
          session.workerToken,
        ),
        body: JSON.stringify(outgoingBody),
      });
      const workerData = (await forwarded.json().catch(() => null)) as
        | UpstreamListResponse
        | null;
      if (!workerData || typeof workerData !== 'object') {
        logDiagError({
          scope: 'api/admin/gdrive-apps-script',
          event: 'worker_invalid_json',
          status: 502,
          durationMs: Date.now() - startedAt,
          meta: { action: actionName, upstreamStatus: forwarded.status },
        });
        return jsonResponse(502, {
          ok: false,
          configured: true,
          code: 'WORKER_INVALID_RESPONSE',
          message: `Respons G-Drive dari Cloudflare Worker tidak dapat dibaca (HTTP ${forwarded.status}).`,
        });
      }
      if (actionName === 'list_folders') {
        if (workerData.ok) {
          return jsonResponse(200, buildFoldersPayload(workerData, 'list_folders'));
        }
        const errMsg = workerData.message ?? workerData.pesan;
        if (isUnsupportedActionMessage(errMsg)) {
          const fallbackResp = await fetch(workerGdriveEndpoint, {
            method: 'POST',
            headers: buildForwardedWorkerAuthHeaders(
              request,
              { 'Content-Type': 'application/json; charset=utf-8' },
              session.workerToken,
            ),
            body: JSON.stringify({ action: 'list' }),
          });
          const fallbackData = (await fallbackResp.json().catch(() => null)) as
            | UpstreamListResponse
            | null;
          if (fallbackResp.ok && fallbackData?.ok) {
            return jsonResponse(
              200,
              buildFoldersPayload(fallbackData, 'list_fallback'),
            );
          }
        }
      }

      if (!forwarded.ok || !workerData.ok) {
        const upstreamMsg =
          (typeof workerData.message === 'string' && workerData.message.trim()) ||
          (typeof workerData.pesan === 'string' && workerData.pesan.trim()) ||
          `Operasi G-Drive "${actionName}" gagal (HTTP ${forwarded.status}).`;
        const isAuthFailure = forwarded.status === 401;
        logDiagError({
          scope: 'api/admin/gdrive-apps-script',
          event: isAuthFailure ? 'worker_rejected_401' : 'worker_action_failed',
          status: forwarded.status,
          code: isAuthFailure ? 'WORKER_SESSION_REQUIRED' : 'WORKER_GDRIVE_ERROR',
          message: upstreamMsg,
          durationMs: Date.now() - startedAt,
          meta: {
            action: actionName,
            ...(actionName === 'upload'
              ? {
                  fileName: outgoingBody.fileName,
                  mimeType: outgoingBody.mimeType,
                  category: outgoingBody.category,
                }
              : {}),
          },
        });
        return jsonResponse(forwarded.status, {
          ...workerData,
          ok: false,
          configured: true,
          code: isAuthFailure ? 'WORKER_SESSION_REQUIRED' : 'WORKER_GDRIVE_ERROR',
          message: isAuthFailure ? WORKER_SESSION_REQUIRED_MSG : upstreamMsg,
          diag: {
            action: actionName,
            upstreamStatus: forwarded.status,
            upstreamMessage: upstreamMsg,
          },
        });
      }

      if (actionName === 'upload') {
        logDiagInfo({
          scope: 'api/admin/gdrive-apps-script',
          event: 'worker_upload_success',
          status: forwarded.status,
          durationMs: Date.now() - startedAt,
          meta: {
            fileName: outgoingBody.fileName,
            mimeType: outgoingBody.mimeType,
            category: outgoingBody.category,
          },
        });
      }
      return jsonResponse(forwarded.status, workerData);
    } catch (err) {
      logDiagError({
        scope: 'api/admin/gdrive-apps-script',
        event: 'worker_network_error',
        status: 502,
        durationMs: Date.now() - startedAt,
        message: err instanceof Error ? err.message : String(err),
        meta: { action: actionName },
      });
      return jsonResponse(502, {
        ok: false,
        configured: true,
        code: 'WORKER_UNREACHABLE',
        message: 'Gagal terhubung ke Cloudflare Worker untuk operasi G-Drive.',
      });
    }
  }

  const cfg = getAppsScriptConfig(session.user.gasUrl);
  if (!cfg.configured) {
    return jsonResponse(200, {
      ok: false,
      configured: false,
      source: cfg.source,
      code: 'APPS_SCRIPT_NOT_CONFIGURED',
      scriptPath: '/code/google.gs',
      message:
        'Google Apps Script belum dikonfigurasi pada akun, Cloudflare Worker, maupun server lokal.',
    });
  }

  const upstreamPayload: Record<string, unknown> = {
    action: actionName,
    folderScope: resolvedFolderScope,
  };
  const scopedRootFolderId =
    resolvedFolderScope === 'sales'
      ? (session.user.folderIdSales || '').trim()
      : (session.user.folderIdManagement || '').trim();
  if (scopedRootFolderId) {
    upstreamPayload.rootFolderId = scopedRootFolderId;
  }
  if (cfg.token) {
    upstreamPayload.token = cfg.token;
  }

  if (actionName === 'create_folder') {
    const rawCategory =
      typeof body.category === 'string' && body.category.trim()
        ? body.category
        : typeof body.name === 'string'
          ? body.name
          : '';
    const category = sanitizeRakFolderName(rawCategory);
    if (category.length < 2) {
      return jsonResponse(400, {
        ok: false,
        message: 'Nama folder wajib diisi minimal 2 karakter.',
      });
    }
    upstreamPayload.category = category;
    upstreamPayload.name = category;
  } else if (actionName === 'create_doc' || actionName === 'create_sheet') {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 2 || title.length > 120) {
      return jsonResponse(400, {
        ok: false,
        message: 'Judul dokumen wajib diisi antara 2–120 karakter.',
      });
    }
    const category = sanitizeRakFolderName(body.category) || 'Umum';
    upstreamPayload.title = title;
    upstreamPayload.category = category;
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
      return jsonResponse(400, {
        ok: false,
        message: 'ID berkas Google Drive tidak valid.',
      });
    }
    upstreamPayload.fileId = fileId;
    if (actionName === 'read_sheet' && typeof body.sheetName === 'string' && body.sheetName.trim()) {
      upstreamPayload.sheetName = body.sheetName.trim().slice(0, 100);
    }
  } else if (actionName === 'update_doc') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId)) {
      return jsonResponse(400, {
        ok: false,
        message: 'ID dokumen Google Docs tidak valid.',
      });
    }
    upstreamPayload.fileId = fileId;
    upstreamPayload.content =
      typeof body.content === 'string' ? body.content.slice(0, 200000) : '';
    if (typeof body.title === 'string' && body.title.trim().length >= 2) {
      upstreamPayload.title = body.title.trim().slice(0, 120);
    }
  } else if (actionName === 'update_sheet') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId) || !Array.isArray(body.rows)) {
      return jsonResponse(400, {
        ok: false,
        message: 'ID spreadsheet atau data baris tidak valid.',
      });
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
    const fileName =
      typeof outgoingBody.fileName === 'string' ? outgoingBody.fileName.trim() : '';
    const mimeType =
      typeof outgoingBody.mimeType === 'string' ? outgoingBody.mimeType.trim() : '';
    const contentBase64 =
      typeof outgoingBody.contentBase64 === 'string'
        ? outgoingBody.contentBase64.trim()
        : '';
    const category = sanitizeRakFolderName(outgoingBody.category) || 'Umum';

    if (title.length < 2 || title.length > 120) {
      return jsonResponse(400, {
        ok: false,
        message: 'Judul berkas wajib diisi antara 2–120 karakter.',
      });
    }
    const resolvedMime = resolveSafeGDriveUploadMime(mimeType, fileName || title);
    if (!resolvedMime.allowed) {
      return jsonResponse(400, {
        ok: false,
        message: 'Format berkas tidak diizinkan untuk diunggah ke Google Drive.',
      });
    }
    if (!contentBase64 || contentBase64.length > MAX_BASE64_LENGTH) {
      return jsonResponse(400, {
        ok: false,
        message: 'Ukuran berkas tidak valid atau melebihi batas 10 MB.',
      });
    }

    upstreamPayload.title = title;
    upstreamPayload.fileName = (fileName || title).slice(0, 120);
    upstreamPayload.mimeType = resolvedMime.mimeType;
    upstreamPayload.contentBase64 = contentBase64;
    upstreamPayload.category = category;
  } else if (actionName === 'rename') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId) || title.length < 2 || title.length > 120) {
      return jsonResponse(400, {
        ok: false,
        message: 'ID berkas atau judul baru tidak valid.',
      });
    }
    upstreamPayload.fileId = fileId;
    upstreamPayload.title = title;
    const cleanCategory = sanitizeRakFolderName(body.category);
    if (cleanCategory) {
      upstreamPayload.category = cleanCategory;
    }
  } else if (actionName === 'move') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    const category = sanitizeRakFolderName(body.category);
    if (!GOOGLE_FILE_ID_RE.test(fileId) || category.length < 2) {
      return jsonResponse(400, {
        ok: false,
        message: 'ID berkas dan folder kategori tujuan wajib diisi.',
      });
    }
    upstreamPayload.fileId = fileId;
    upstreamPayload.category = category;
  } else if (actionName === 'delete') {
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
    if (!GOOGLE_FILE_ID_RE.test(fileId)) {
      return jsonResponse(400, {
        ok: false,
        message: 'ID berkas Google Drive tidak valid.',
      });
    }
    upstreamPayload.fileId = fileId;
  }

  try {
    const upstream = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
      redirect: 'follow',
      body: JSON.stringify(upstreamPayload),
    });

    const rawText = await upstream.text().catch(() => '');
    type UpstreamActionPayload = {
      ok?: boolean;
      message?: string;
      file?: UpstreamFile;
      files?: UpstreamFile[];
      items?: UpstreamFile[];
      folders?: unknown;
      hasRootFiles?: boolean;
      folder?: { id?: string; name?: string; url?: string };
      content?: string;
      rows?: unknown[];
      sheetName?: string;
      rowCount?: number;
      fileId?: string;
      rootFolderName?: string;
      rootFolderId?: string;
      rootFolderUrl?: string;
      embedAccess?: string;
      contentType?: string;
      dataUrl?: string;
      mimeType?: string;
      previewText?: string;
      previewRows?: unknown;
    };
    const parseUpstream = (text: string): UpstreamActionPayload | null => {
      if (!text) return null;
      try {
        const parsed = JSON.parse(text) as unknown;
        return parsed && typeof parsed === 'object'
          ? (parsed as UpstreamActionPayload)
          : null;
      } catch {
        return null;
      }
    };
    const data = parseUpstream(rawText);

    if (!upstream.ok || !data) {
      const looksLikeLogin =
        /accounts\.google\.com|ServiceLogin|Sign in/i.test(rawText) ||
        /accounts\.google\.com/i.test(upstream.url || '');
      return jsonResponse(502, {
        ok: false,
        configured: true,
        message: looksLikeLogin
          ? 'Google Apps Script meminta otorisasi/login Google. Pastikan Web App di-deploy dengan Execute as: Me dan Who has access: Anyone.'
          : `Tidak dapat membaca respons dari Google Apps Script (HTTP ${upstream.status}). Pastikan deployment Web App aktif.`,
      });
    }

    if (!data.ok) {
      if (
        actionName === 'list_folders' &&
        isUnsupportedActionMessage(data.message)
      ) {
        const fallbackPayload: Record<string, unknown> = { action: 'list' };
        if (cfg.token) fallbackPayload.token = cfg.token;
        const fallbackUpstream = await fetch(cfg.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          redirect: 'follow',
          body: JSON.stringify(fallbackPayload),
        });
        const fallbackData = (await fallbackUpstream
          .json()
          .catch(() => null)) as UpstreamListResponse | null;
        if (fallbackUpstream.ok && fallbackData?.ok) {
          return jsonResponse(
            200,
            buildFoldersPayload(fallbackData, 'list_fallback'),
          );
        }
      }
      return jsonResponse(400, {
        ok: false,
        configured: true,
        message:
          typeof data.message === 'string' && data.message.trim()
            ? data.message.trim()
            : 'Permintaan Google Apps Script gagal dijalankan.',
      });
    }

    if (actionName === 'list_folders') {
      return jsonResponse(200, buildFoldersPayload(data, 'list_folders'));
    }

    if (actionName === 'list') {
      const rawList = Array.isArray(data.files)
        ? data.files
        : Array.isArray(data.items)
          ? data.items
          : [];
      const files = rawList
        .map((item) => normalizeUpstreamFile(item))
        .filter((item): item is NonNullable<typeof item> => item !== null);
      const folders = Array.isArray(data.folders)
        ? sortRakFolderNames(normalizeRakFolderList(data.folders))
        : extractUniqueCategoriesFromItems(
            files.map((item) => ({ category: item.category })),
          );
      return jsonResponse(200, {
        ok: true,
        configured: true,
        files,
        folders,
        hasRootFiles: Boolean(data.hasRootFiles),
        rootFolderId:
          typeof data.rootFolderId === 'string' ? data.rootFolderId : undefined,
        rootFolderName:
          typeof data.rootFolderName === 'string'
            ? data.rootFolderName
            : undefined,
      });
    }

    if (actionName === 'ping') {
      return jsonResponse(200, {
        ok: true,
        configured: true,
        rootFolderId:
          typeof data.rootFolderId === 'string' ? data.rootFolderId : undefined,
        rootFolderName:
          typeof data.rootFolderName === 'string'
            ? data.rootFolderName
            : undefined,
        rootFolderUrl:
          typeof data.rootFolderUrl === 'string' ? data.rootFolderUrl : undefined,
        embedAccess:
          typeof data.embedAccess === 'string' ? data.embedAccess : undefined,
      });
    }

    if (actionName === 'create_folder') {
      return jsonResponse(200, {
        ok: true,
        configured: true,
        folder: data.folder ?? null,
      });
    }

    if (actionName === 'thumbnail') {
      const contentType =
        typeof data.contentType === 'string' ? data.contentType.trim() : 'none';
      if (contentType === 'image' && isSafeThumbnailDataUrl(data.dataUrl)) {
        return jsonResponse(200, {
          ok: true,
          configured: true,
          fileId: upstreamPayload.fileId,
          contentType: 'image',
          dataUrl: data.dataUrl.trim(),
        });
      }
      if (contentType === 'sheet_preview') {
        const rows = normalizeThumbnailPreviewRows(data.previewRows, 8, 5);
        return jsonResponse(200, {
          ok: true,
          configured: true,
          fileId: upstreamPayload.fileId,
          contentType: rows.length > 0 ? 'sheet_preview' : 'none',
          previewRows: rows,
        });
      }
      if (contentType === 'csv_preview' && typeof data.previewText === 'string') {
        const rows = parseCsvPreviewRows(data.previewText, 8, 5);
        return jsonResponse(200, {
          ok: true,
          configured: true,
          fileId: upstreamPayload.fileId,
          contentType: rows.length > 0 ? 'sheet_preview' : 'none',
          previewRows: rows,
        });
      }
      if (contentType === 'text_preview' && typeof data.previewText === 'string') {
        const text = normalizeThumbnailPreviewText(data.previewText, 480);
        return jsonResponse(200, {
          ok: true,
          configured: true,
          fileId: upstreamPayload.fileId,
          contentType: text ? 'text_preview' : 'none',
          previewText: text,
        });
      }
      return jsonResponse(200, {
        ok: true,
        configured: true,
        fileId: upstreamPayload.fileId,
        contentType: 'none',
      });
    }

    if (actionName === 'read_doc') {
      return jsonResponse(200, {
        ok: true,
        configured: true,
        content: typeof data.content === 'string' ? data.content : '',
        file: normalizeUpstreamFile(data.file),
      });
    }

    if (actionName === 'read_sheet') {
      return jsonResponse(200, {
        ok: true,
        configured: true,
        sheetName:
          typeof data.sheetName === 'string' ? data.sheetName : undefined,
        rows: Array.isArray(data.rows) ? data.rows : [],
        file: normalizeUpstreamFile(data.file),
      });
    }

    if (actionName === 'delete') {
      return jsonResponse(200, {
        ok: true,
        configured: true,
        fileId:
          typeof data.fileId === 'string' && GOOGLE_FILE_ID_RE.test(data.fileId)
            ? data.fileId
            : upstreamPayload.fileId,
      });
    }

    const normalizedFile = normalizeUpstreamFile(data.file);
    if (!normalizedFile) {
      return jsonResponse(502, {
        ok: false,
        configured: true,
        message: 'Respons berkas dari Google Apps Script tidak valid.',
      });
    }

    return jsonResponse(200, {
      ok: true,
      configured: true,
      file: normalizedFile,
    });
  } catch {
    return jsonResponse(502, {
      ok: false,
      configured: true,
      message: 'Gagal terhubung ke Google Apps Script Web App saat ini.',
    });
  }
}
