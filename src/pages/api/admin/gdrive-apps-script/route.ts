import type { Route } from './+types/route';
import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import { validateGoogleAppsScriptUrl } from '@/lib/utilitas/google-workspace';
import {
  isSafeThumbnailDataUrl,
  normalizeThumbnailPreviewRows,
  normalizeThumbnailPreviewText,
  parseCsvPreviewRows,
} from '@/lib/utilitas/dokumen-thumbnail';
import {
  extractUniqueCategoriesFromItems,
  normalizeRakFolderList,
  sortRakFolderNames,
} from '@/lib/utilitas/dokumen-rak';
import {
  diagnoseRequestAuthHeaders,
  logDiagError,
  logDiagInfo,
  logDiagWarn,
} from '@/lib/utilitas/dev-logger';
import { fetchWithTimeout, isAbortOrTimeoutError } from '@/lib/utilitas/fetch-timeout';
import { resolveSafeGDriveUploadMime } from '@/lib/utilitas/upload-mime';
import {
  assertAdminPermission,
  diagnoseAdminSessionFromRequest,
  verifyAdminSessionFromRequest,
} from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';
import {
  buildDirectUpstreamPayload,
  buildFoldersPayload,
  getAppsScriptConfig,
  GOOGLE_FILE_ID_RE,
  isUnsupportedActionMessage,
  jsonResponse,
  normalizeUpstreamFile,
  READ_ACTIONS,
  WORKER_SESSION_REQUIRED_MSG,
  WRITE_ACTIONS,
  type UpstreamActionPayload,
  type UpstreamListResponse,
} from './helpers';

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
      if (actionName === 'ping') {
        const health = await fetchWorkerHealthStatus().catch(() => null);
        const hasAccountGasUrl = Boolean(
          validateGoogleAppsScriptUrl(session.user.gasUrl),
        );
        return jsonResponse(200, {
          ok: false,
          configured: Boolean(health?.gdriveSiap) || hasAccountGasUrl,
          mode: 'cloudflare_worker',
          code: 'WORKER_SESSION_REQUIRED',
          scriptPath: '/code/google.gs',
          message: WORKER_SESSION_REQUIRED_MSG,
        });
      }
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

    if (actionName === 'ping') {
      const health = await fetchWorkerHealthStatus().catch(() => null);
      const hasAccountGasUrl = Boolean(
        validateGoogleAppsScriptUrl(session.user.gasUrl),
      );
      if (health && !health.gdriveSiap && !hasAccountGasUrl) {
        return jsonResponse(200, {
          ok: false,
          configured: false,
          mode: 'cloudflare_worker',
          code: 'APPS_SCRIPT_NOT_CONFIGURED',
          scriptPath: '/code/google.gs',
          message:
            'Google Apps Script belum dikonfigurasi pada Cloudflare Worker maupun akun.',
        });
      }
    }

    const upstreamTimeoutMs = actionName === 'upload' ? 24_000 : 12_000;

    try {
      const forwarded = await fetchWithTimeout(
        workerGdriveEndpoint,
        {
          method: 'POST',
          headers: buildForwardedWorkerAuthHeaders(
            request,
            { 'Content-Type': 'application/json; charset=utf-8' },
            session.workerToken,
          ),
          body: JSON.stringify(outgoingBody),
        },
        upstreamTimeoutMs,
      );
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
          const fallbackResp = await fetchWithTimeout(
            workerGdriveEndpoint,
            {
              method: 'POST',
              headers: buildForwardedWorkerAuthHeaders(
                request,
                { 'Content-Type': 'application/json; charset=utf-8' },
                session.workerToken,
              ),
              body: JSON.stringify({ action: 'list' }),
            },
            12_000,
          );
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
        const looksUnconfiguredGas =
          !isAuthFailure &&
          (/belum\s+dikonfigurasi|not\s+configured|GOOGLE_APPS_SCRIPT/i.test(upstreamMsg) ||
            forwarded.status === 400 ||
            forwarded.status === 404 ||
            forwarded.status === 503);
        if (actionName === 'ping' && looksUnconfiguredGas) {
          return jsonResponse(200, {
            ok: false,
            configured: false,
            mode: 'cloudflare_worker',
            code: 'APPS_SCRIPT_NOT_CONFIGURED',
            scriptPath: '/code/google.gs',
            message: upstreamMsg,
          });
        }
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
      const isTimeout = isAbortOrTimeoutError(err);
      const status = isTimeout ? 504 : 502;
      logDiagError({
        scope: 'api/admin/gdrive-apps-script',
        event: isTimeout ? 'worker_timeout' : 'worker_network_error',
        status,
        durationMs: Date.now() - startedAt,
        message: err instanceof Error ? err.message : String(err),
        meta: { action: actionName },
      });
      return jsonResponse(status, {
        ok: false,
        configured: true,
        code: isTimeout ? 'WORKER_TIMEOUT' : 'WORKER_UNREACHABLE',
        message: isTimeout
          ? 'Permintaan G-Drive ke Cloudflare Worker melewati batas waktu.'
          : 'Gagal terhubung ke Cloudflare Worker untuk operasi G-Drive.',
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


  const builtPayload = buildDirectUpstreamPayload({
    actionName,
    body,
    outgoingBody,
    resolvedFolderScope,
    scopedRootFolderId:
      resolvedFolderScope === 'sales'
        ? (session.user.folderIdSales || '').trim()
        : (session.user.folderIdManagement || '').trim(),
    token: cfg.token,
  });
  if (!builtPayload.ok) {
    return jsonResponse(400, { ok: false, message: builtPayload.message });
  }
  const upstreamPayload = builtPayload.payload;

  try {
    const upstream = await fetchWithTimeout(
      cfg.url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
        },
        redirect: 'follow',
        body: JSON.stringify(upstreamPayload),
      },
      actionName === 'upload' ? 24_000 : 12_000,
    );

    const rawText = await upstream.text().catch(() => '');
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
        const fallbackUpstream = await fetchWithTimeout(
          cfg.url,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            redirect: 'follow',
            body: JSON.stringify(fallbackPayload),
          },
          12_000,
        );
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
  } catch (err) {
    const isTimeout = isAbortOrTimeoutError(err);
    return jsonResponse(isTimeout ? 504 : 502, {
      ok: false,
      configured: true,
      message: isTimeout
        ? 'Koneksi ke Google Apps Script Web App melewati batas waktu.'
        : 'Gagal terhubung ke Google Apps Script Web App saat ini.',
    });
  }
}

