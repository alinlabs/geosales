import type { Route } from './+types/route';
import {
  buildImageKitBasicAuthHeader,
  deleteImageKitFileDirect,
  getImageKitFileDetailDirect,
  getImageKitServerConfig,
  listImageKitFilesDirect,
  updateImageKitFileDirect,
} from '@/lib/cloudflare/imagekit-server';
import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
  fetchWorkerHealthStatus,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  CATATAN_IMAGE_MAX_BYTES,
  hasValidImageMagicBytes,
  validateNoteImageFileMeta,
} from '@/lib/utilitas/catatan-gambar';
import {
  diagnoseRequestAuthHeaders,
  logDiagError,
  logDiagInfo,
  logDiagWarn,
} from '@/lib/utilitas/dev-logger';
import {
  buildImageKitFileName,
  IMAGEKIT_FILE_ID_RE,
  isImageKitUrl,
  normalizeImageKitDeleteBatch,
  normalizeImageKitDeleteTarget,
  type ImageKitAssetRef,
} from '@/lib/utilitas/imagekit-crud';
import { resolveSafeImageUploadMime } from '@/lib/utilitas/upload-mime';
import {
  assertAdminPermission,
  diagnoseAdminSessionFromRequest,
} from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';
import { sanitizeSafeImageUrl } from '@/services/local-portal-db';

const WORKER_SESSION_REQUIRED_MSG =
  'Sesi cloud (Cloudflare Worker) belum aktif atau sudah berakhir. Silakan keluar lalu masuk kembali agar gambar dapat dikelola di ImageKit.io.';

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

async function deleteTargetViaWorkerOrDirect(args: {
  request: Request;
  workerBase: string | null;
  workerToken?: string | null;
  cfg: ReturnType<typeof getImageKitServerConfig>;
  target: { fileId?: string; url?: string };
}): Promise<{ ok: boolean; status: number; skipped?: boolean; fileId?: string; message?: string }> {
  const { request, workerBase, workerToken, cfg, target } = args;
  if (workerBase) {
    if (!workerToken) {
      return {
        ok: false,
        status: 401,
        message: WORKER_SESSION_REQUIRED_MSG,
      };
    }
    const workerDeleteUrl = buildWorkerEndpointUrl(
      '/api/media/imagekit/hapus',
      workerBase,
    );
    if (workerDeleteUrl) {
      try {
        const resp = await fetch(workerDeleteUrl, {
          method: 'DELETE',
          headers: buildForwardedWorkerAuthHeaders(
            request,
            { 'Content-Type': 'application/json; charset=utf-8' },
            workerToken,
          ),
          body: JSON.stringify({
            ...(target.fileId ? { id_berkas_imagekit: target.fileId } : {}),
            ...(target.url ? { url_imagekit: target.url } : {}),
          }),
        });
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          pesan?: string;
          message?: string;
          id_berkas_imagekit?: string;
        } | null;
        if (!resp.ok) {
          return {
            ok: false,
            status: resp.status,
            message:
              resp.status === 401
                ? WORKER_SESSION_REQUIRED_MSG
                : data?.message || data?.pesan || 'Gagal menghapus gambar dari ImageKit.io.',
          };
        }
        return {
          ok: true,
          status: 200,
          fileId: data?.id_berkas_imagekit ?? target.fileId,
        };
      } catch {
        return {
          ok: false,
          status: 502,
          message: 'Gagal terhubung ke Cloudflare Worker untuk menghapus gambar.',
        };
      }
    }
  }

  return deleteImageKitFileDirect(cfg, target);
}

export async function loader({ request }: Route.LoaderArgs) {
  const diagnosis = diagnoseAdminSessionFromRequest(request);
  const gate = assertAdminPermission(diagnosis.session, 'notes:read');
  if (!gate.ok) {
    return jsonResponse(gate.status, {
      ok: false,
      message: gate.message,
    });
  }

  const url = new URL(request.url);
  const wantList = url.searchParams.get('list') === '1';
  const detailFileId = (url.searchParams.get('fileId') ?? '').trim();
  const workerBase = getCloudflareWorkerUrl();
  const cfg = getImageKitServerConfig('catatan');

  if (detailFileId) {
    if (!IMAGEKIT_FILE_ID_RE.test(detailFileId)) {
      return jsonResponse(400, {
        ok: false,
        message: 'ID berkas ImageKit.io tidak valid.',
      });
    }
    if (workerBase && gate.session.workerToken) {
      const workerUrl = buildWorkerEndpointUrl(
        `/api/media/imagekit/detail?id_berkas_imagekit=${encodeURIComponent(detailFileId)}`,
        workerBase,
      );
      if (workerUrl) {
        try {
          const resp = await fetch(workerUrl, {
            method: 'GET',
            headers: buildForwardedWorkerAuthHeaders(
              request,
              undefined,
              gate.session.workerToken,
            ),
          });
          const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
          if (resp.ok && data) return jsonResponse(200, data);
        } catch {
          // Fall through to direct check if direct key is available
        }
      }
    }
    const detail = await getImageKitFileDetailDirect(cfg, detailFileId);
    return jsonResponse(detail.status, detail);
  }

  if (wantList) {
    const limit = Number(url.searchParams.get('limit') ?? 50) || 50;
    const skip = Number(url.searchParams.get('skip') ?? 0) || 0;
    const search = (url.searchParams.get('search') ?? '').trim();

    if (workerBase && gate.session.workerToken) {
      const qs = new URLSearchParams({
        ruang: 'catatan',
        limit: String(Math.min(100, Math.max(1, limit))),
      });
      if (skip > 0) qs.set('skip', String(Math.floor(skip)));
      if (search) qs.set('search', search);
      const workerUrl = buildWorkerEndpointUrl(
        `/api/media/imagekit/daftar?${qs.toString()}`,
        workerBase,
      );
      if (workerUrl) {
        try {
          const resp = await fetch(workerUrl, {
            method: 'GET',
            headers: buildForwardedWorkerAuthHeaders(
              request,
              undefined,
              gate.session.workerToken,
            ),
          });
          const data = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            files?: unknown[];
            pesan?: string;
            message?: string;
          } | null;
          if (resp.ok && data?.ok) {
            return jsonResponse(200, {
              ok: true,
              provider: 'imagekit',
              files: Array.isArray(data.files) ? data.files : [],
            });
          }
          if (!cfg.configured) {
            return jsonResponse(resp.status || 502, {
              ok: false,
              files: [],
              message: data?.message || data?.pesan || 'Gagal membaca daftar gambar dari ImageKit.io.',
            });
          }
        } catch {
          if (!cfg.configured) {
            return jsonResponse(502, {
              ok: false,
              files: [],
              message: 'Gagal terhubung ke Cloudflare Worker untuk membaca daftar ImageKit.io.',
            });
          }
        }
      }
    }

    const searchQuery = search
      ? `name : "${search.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
      : undefined;
    const res = await listImageKitFilesDirect(cfg, {
      limit,
      skip,
      searchQuery,
    });
    return jsonResponse(res.status, {
      ok: res.ok,
      provider: 'imagekit',
      files: res.files,
      ...(res.message ? { message: res.message } : {}),
    });
  }

  if (workerBase) {
    const health = await fetchWorkerHealthStatus();
    return jsonResponse(200, {
      ok: true,
      mode: 'cloudflare_worker',
      provider: 'imagekit',
      configured: Boolean(health?.imagekitSiap),
    });
  }

  return jsonResponse(200, {
    ok: true,
    mode: 'direct',
    provider: 'imagekit',
    configured: cfg.configured,
    urlEndpoint: cfg.urlEndpoint,
    folder: cfg.folder,
  });
}

export async function action({ request }: Route.ActionArgs) {
  const startedAt = Date.now();
  if (!verifySameOriginRequest(request)) {
    return jsonResponse(403, {
      ok: false,
      code: 'INVALID_ORIGIN',
      message: 'Permintaan ditolak karena asal permintaan tidak sah.',
    });
  }

  const diagnosis = diagnoseAdminSessionFromRequest(request);
  const gate = assertAdminPermission(diagnosis.session, 'notes:write');
  if (!gate.ok) {
    const headerDiag = diagnoseRequestAuthHeaders(request);
    logDiagWarn({
      scope: 'api/admin/catatan-gambar',
      event: 'auth_denied',
      status: gate.status,
      code: diagnosis.session ? 'FORBIDDEN' : diagnosis.reason,
      message: gate.message,
      meta: {
        method: request.method,
        reason: diagnosis.reason,
        hasSessionCookie: headerDiag.hasSessionCookie,
        hasAdminTokenHeader: headerDiag.hasAdminTokenHeader,
      },
    });
    return jsonResponse(gate.status, {
      ok: false,
      code: diagnosis.session ? 'FORBIDDEN' : diagnosis.reason,
      message: gate.message,
    });
  }

  const activeSession = gate.session;
  const cfg = getImageKitServerConfig('catatan');
  const workerBase = getCloudflareWorkerUrl();
  const method = request.method.toUpperCase();

  // UPDATE metadata (tags / customCoordinates / customMetadata) in ImageKit
  if (method === 'PATCH' || method === 'PUT') {
    const body = (await request.json().catch(() => null)) as {
      fileId?: unknown;
      tags?: unknown;
      customCoordinates?: unknown;
      customMetadata?: unknown;
    } | null;
    const fileId = typeof body?.fileId === 'string' ? body.fileId.trim() : '';
    if (!IMAGEKIT_FILE_ID_RE.test(fileId)) {
      return jsonResponse(400, {
        ok: false,
        message: 'ID berkas ImageKit.io tidak valid.',
      });
    }

    const patchPayload = {
      fileId,
      ...(body?.tags !== undefined
        ? {
            tags: Array.isArray(body.tags)
              ? body.tags.map((t) => String(t).trim()).filter(Boolean)
              : null,
          }
        : {}),
      ...(body?.customCoordinates !== undefined
        ? {
            customCoordinates:
              body.customCoordinates === null
                ? null
                : String(body.customCoordinates),
          }
        : {}),
      ...(body?.customMetadata &&
      typeof body.customMetadata === 'object' &&
      !Array.isArray(body.customMetadata)
        ? { customMetadata: body.customMetadata as Record<string, unknown> }
        : {}),
    };

    if (workerBase) {
      if (!activeSession.workerToken) {
        return jsonResponse(401, {
          ok: false,
          code: 'WORKER_SESSION_REQUIRED',
          message: WORKER_SESSION_REQUIRED_MSG,
        });
      }
      const workerPatchUrl = buildWorkerEndpointUrl(
        '/api/media/imagekit/ubah',
        workerBase,
      );
      if (workerPatchUrl) {
        try {
          const resp = await fetch(workerPatchUrl, {
            method: 'PATCH',
            headers: buildForwardedWorkerAuthHeaders(
              request,
              { 'Content-Type': 'application/json; charset=utf-8' },
              activeSession.workerToken,
            ),
            body: JSON.stringify({
              id_berkas_imagekit: fileId,
              ...(patchPayload.tags !== undefined ? { tags: patchPayload.tags } : {}),
              ...(patchPayload.customCoordinates !== undefined
                ? { customCoordinates: patchPayload.customCoordinates }
                : {}),
              ...(patchPayload.customMetadata !== undefined
                ? { customMetadata: patchPayload.customMetadata }
                : {}),
            }),
          });
          const data = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            file?: unknown;
            pesan?: string;
            message?: string;
          } | null;
          if (!resp.ok) {
            return jsonResponse(resp.status, {
              ok: false,
              code: resp.status === 401 ? 'WORKER_SESSION_REQUIRED' : 'IMAGEKIT_UPDATE_ERROR',
              message:
                resp.status === 401
                  ? WORKER_SESSION_REQUIRED_MSG
                  : data?.message || data?.pesan || 'Gagal memperbarui metadata gambar di ImageKit.io.',
            });
          }
          return jsonResponse(200, data ?? { ok: true, fileId });
        } catch {
          return jsonResponse(502, {
            ok: false,
            message: 'Gagal terhubung ke Cloudflare Worker untuk memperbarui gambar.',
          });
        }
      }
    }

    const updated = await updateImageKitFileDirect(cfg, fileId, patchPayload);
    return jsonResponse(updated.status, updated);
  }

  // DELETE single or batch files from ImageKit (supports fileId and/or ImageKit URL fallback)
  if (method === 'DELETE') {
    const body = (await request.json().catch(() => null)) as {
      fileId?: unknown;
      url?: unknown;
      items?: unknown;
    } | null;

    const rawItems: ImageKitAssetRef[] = [];
    if (Array.isArray(body?.items)) {
      for (const entry of body.items) {
        if (entry && typeof entry === 'object') {
          const rec = entry as { fileId?: unknown; url?: unknown };
          rawItems.push({
            fileId: typeof rec.fileId === 'string' ? rec.fileId : null,
            url: typeof rec.url === 'string' ? rec.url : null,
          });
        }
      }
    } else {
      rawItems.push({
        fileId: typeof body?.fileId === 'string' ? body.fileId : null,
        url: typeof body?.url === 'string' ? body.url : null,
      });
    }

    const targets = normalizeImageKitDeleteBatch(rawItems, cfg.urlEndpoint);
    if (targets.length === 0) {
      const single = normalizeImageKitDeleteTarget(
        {
          fileId: typeof body?.fileId === 'string' ? body.fileId : null,
          url: typeof body?.url === 'string' ? body.url : null,
        },
        cfg.urlEndpoint,
      );
      if (!single) {
        // Non-ImageKit URLs are safely skipped when batch deleting; single invalid target returns 400.
        if (Array.isArray(body?.items)) {
          return jsonResponse(200, {
            ok: true,
            skipped: true,
            deletedCount: 0,
            failedCount: 0,
          });
        }
        return jsonResponse(400, {
          ok: false,
          message: 'ID berkas atau URL ImageKit.io tidak valid.',
        });
      }
    }

    let deletedCount = 0;
    let failedCount = 0;
    let lastStatus = 200;
    let lastMessage: string | undefined;
    let allSkipped = true;

    for (const target of targets) {
      const result = await deleteTargetViaWorkerOrDirect({
        request,
        workerBase,
        workerToken: activeSession.workerToken,
        cfg,
        target,
      });
      if (result.ok) {
        if (!result.skipped) {
          allSkipped = false;
          deletedCount += 1;
        }
      } else {
        allSkipped = false;
        failedCount += 1;
        lastStatus = result.status || 502;
        lastMessage = result.message;
        logDiagError({
          scope: 'api/admin/catatan-gambar',
          event: 'imagekit_delete_failed',
          status: lastStatus,
          message: lastMessage ?? 'Gagal menghapus gambar dari ImageKit.io.',
          durationMs: Date.now() - startedAt,
          meta: { fileId: target.fileId, url: target.url },
        });
      }
    }

    if (failedCount > 0) {
      return jsonResponse(lastStatus, {
        ok: false,
        code: lastStatus === 401 ? 'WORKER_SESSION_REQUIRED' : 'IMAGEKIT_DELETE_ERROR',
        deletedCount,
        failedCount,
        message: lastMessage || 'Sebagian atau seluruh gambar gagal dihapus dari ImageKit.io.',
      });
    }

    return jsonResponse(200, {
      ok: true,
      provider: 'imagekit',
      skipped: allSkipped && deletedCount === 0,
      deletedCount,
      failedCount: 0,
      ...(targets.length === 1 && targets[0]?.fileId ? { fileId: targets[0].fileId } : {}),
    });
  }

  // CREATE / UPLOAD (with optional replace cleanup)
  if (workerBase) {
    if (!activeSession.workerToken) {
      logDiagWarn({
        scope: 'api/admin/catatan-gambar',
        event: 'upload_worker_session_missing',
        status: 401,
        code: 'WORKER_SESSION_REQUIRED',
        message: WORKER_SESSION_REQUIRED_MSG,
        meta: { email: activeSession.user.email },
      });
      return jsonResponse(401, {
        ok: false,
        code: 'WORKER_SESSION_REQUIRED',
        message: WORKER_SESSION_REQUIRED_MSG,
        diag: { workerLinked: false },
      });
    }
    const workerUploadUrl = buildWorkerEndpointUrl(
      '/api/media/imagekit/upload?ruang=catatan',
      workerBase,
    );
    if (workerUploadUrl) {
      try {
        const incomingForm = await request.formData();
        const fileField = incomingForm.get('file');
        const uploadContext = String(
          incomingForm.get('context') ?? incomingForm.get('konteks') ?? '',
        ).trim();
        const replaceFileId = String(incomingForm.get('replaceFileId') ?? '').trim();
        const replaceUrl = String(incomingForm.get('replaceUrl') ?? '').trim();

        if (!(fileField instanceof File)) {
          return jsonResponse(400, {
            ok: false,
            message: 'Pilih berkas gambar terlebih dahulu.',
          });
        }
        if (fileField.size <= 0 || fileField.size > CATATAN_IMAGE_MAX_BYTES) {
          return jsonResponse(400, {
            ok: false,
            message: 'Ukuran gambar catatan maksimal 5 MB.',
          });
        }
        const normalizedMime = resolveSafeImageUploadMime(
          fileField.type,
          fileField.name,
        ).mimeType;
        const metaCheck = validateNoteImageFileMeta({
          name: fileField.name,
          type: normalizedMime,
          size: fileField.size,
        });
        if (!metaCheck.ok) {
          logDiagWarn({
            scope: 'api/admin/catatan-gambar',
            event: 'upload_meta_invalid',
            status: 400,
            message: metaCheck.message,
            meta: { fileName: fileField.name, rawType: fileField.type, normalizedMime },
          });
          return jsonResponse(400, {
            ok: false,
            message: metaCheck.message,
          });
        }
        const fileBytes = new Uint8Array(await fileField.arrayBuffer());
        if (!hasValidImageMagicBytes(fileBytes, metaCheck.mimeType)) {
          return jsonResponse(400, {
            ok: false,
            message: 'Isi berkas tidak cocok dengan format gambar yang dipilih.',
          });
        }
        const renamedFileName = buildImageKitFileName({
          ruang: 'catatan',
          contextText: uploadContext,
          originalName: fileField.name,
          mimeType: metaCheck.mimeType,
        });
        const outgoingForm = new FormData();
        outgoingForm.append(
          'file',
          new Blob([fileBytes], { type: metaCheck.mimeType }),
          renamedFileName,
        );
        if (uploadContext) {
          outgoingForm.append('context', uploadContext);
        }
        const resp = await fetch(workerUploadUrl, {
          method: 'POST',
          headers: buildForwardedWorkerAuthHeaders(
            request,
            undefined,
            activeSession.workerToken,
          ),
          body: outgoingForm,
        });
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          url_imagekit?: string;
          id_berkas_imagekit?: string;
          nama_berkas?: string;
          tipe_mime?: string;
          ukuran_byte?: number;
          pesan?: string;
          message?: string;
        } | null;
        if (!resp.ok || !data?.ok || !data.url_imagekit) {
          const upstreamMsg =
            data?.pesan ||
            data?.message ||
            `Gagal mengunggah gambar catatan melalui Cloudflare Worker (HTTP ${resp.status}).`;
          const isAuthFailure = resp.status === 401;
          logDiagError({
            scope: 'api/admin/catatan-gambar',
            event: isAuthFailure ? 'worker_rejected_401' : 'worker_upload_failed',
            status: resp.status || 502,
            code: isAuthFailure ? 'WORKER_SESSION_REQUIRED' : 'IMAGEKIT_UPLOAD_ERROR',
            message: upstreamMsg,
            durationMs: Date.now() - startedAt,
            meta: {
              fileName: renamedFileName,
              mimeType: metaCheck.mimeType,
              sizeBytes: fileField.size,
            },
          });
          return jsonResponse(resp.status || 502, {
            ok: false,
            code: isAuthFailure ? 'WORKER_SESSION_REQUIRED' : 'IMAGEKIT_UPLOAD_ERROR',
            message: isAuthFailure ? WORKER_SESSION_REQUIRED_MSG : upstreamMsg,
            diag: { upstreamStatus: resp.status, upstreamMessage: upstreamMsg },
          });
        }
        const safeWorkerUrl = sanitizeSafeImageUrl(data.url_imagekit);
        if (!safeWorkerUrl) {
          logDiagError({
            scope: 'api/admin/catatan-gambar',
            event: 'worker_invalid_url',
            status: 502,
            meta: { rawUrl: data.url_imagekit },
          });
          return jsonResponse(502, {
            ok: false,
            message: 'Respons URL gambar dari Cloudflare Worker tidak valid.',
          });
        }

        // If caller requested replacement, delete old file after the new upload succeeds.
        const oldTarget = normalizeImageKitDeleteTarget(
          { fileId: replaceFileId, url: replaceUrl },
          cfg.urlEndpoint,
        );
        if (
          oldTarget &&
          (!oldTarget.fileId || oldTarget.fileId !== data.id_berkas_imagekit)
        ) {
          await deleteTargetViaWorkerOrDirect({
            request,
            workerBase,
            workerToken: activeSession.workerToken,
            cfg,
            target: oldTarget,
          });
        }

        logDiagInfo({
          scope: 'api/admin/catatan-gambar',
          event: 'worker_upload_success',
          status: 200,
          durationMs: Date.now() - startedAt,
          meta: {
            fileId: data.id_berkas_imagekit ?? '',
            fileName: data.nama_berkas ?? renamedFileName,
            mimeType: data.tipe_mime ?? metaCheck.mimeType,
            sizeBytes: data.ukuran_byte ?? fileField.size,
          },
        });
        return jsonResponse(200, {
          ok: true,
          provider: 'imagekit',
          url: safeWorkerUrl,
          fileId: data.id_berkas_imagekit ?? '',
          fileName: data.nama_berkas ?? renamedFileName,
          mimeType: data.tipe_mime ?? metaCheck.mimeType,
          sizeBytes: data.ukuran_byte ?? fileField.size,
        });
      } catch (err) {
        logDiagError({
          scope: 'api/admin/catatan-gambar',
          event: 'worker_upload_network_error',
          status: 502,
          durationMs: Date.now() - startedAt,
          message: err instanceof Error ? err.message : String(err),
        });
        return jsonResponse(502, {
          ok: false,
          message: 'Gagal terhubung ke Cloudflare Worker untuk unggah gambar.',
        });
      }
    }
  }

  if (!cfg.configured) {
    return jsonResponse(503, {
      ok: false,
      code: 'IMAGEKIT_NOT_CONFIGURED',
      message:
        'ImageKit.io belum dikonfigurasi di server. Gambar catatan disimpan secara lokal di browser.',
    });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse(400, {
      ok: false,
      message: 'Format unggahan berkas tidak valid.',
    });
  }

  const fileField = formData.get('file');
  const uploadContext = String(
    formData.get('context') ?? formData.get('konteks') ?? '',
  ).trim();
  const replaceFileId = String(formData.get('replaceFileId') ?? '').trim();
  const replaceUrl = String(formData.get('replaceUrl') ?? '').trim();

  if (!(fileField instanceof File)) {
    return jsonResponse(400, {
      ok: false,
      message: 'Pilih berkas gambar terlebih dahulu.',
    });
  }

  if (fileField.size <= 0 || fileField.size > CATATAN_IMAGE_MAX_BYTES) {
    return jsonResponse(400, {
      ok: false,
      message: 'Ukuran gambar catatan maksimal 5 MB.',
    });
  }

  const normalizedMime = resolveSafeImageUploadMime(
    fileField.type,
    fileField.name,
  ).mimeType;
  const metaCheck = validateNoteImageFileMeta({
    name: fileField.name,
    type: normalizedMime,
    size: fileField.size,
  });
  if (!metaCheck.ok) {
    return jsonResponse(400, {
      ok: false,
      message: metaCheck.message,
    });
  }

  const buffer = await fileField.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!hasValidImageMagicBytes(bytes, metaCheck.mimeType)) {
    return jsonResponse(400, {
      ok: false,
      message: 'Isi berkas tidak cocok dengan format gambar yang dipilih.',
    });
  }

  const renamedFileName = buildImageKitFileName({
    ruang: 'catatan',
    contextText: uploadContext,
    originalName: fileField.name,
    mimeType: metaCheck.mimeType,
  });

  const uploadBody = new FormData();
  uploadBody.append(
    'file',
    new Blob([bytes], { type: metaCheck.mimeType }),
    renamedFileName,
  );
  uploadBody.append('fileName', renamedFileName);
  uploadBody.append('folder', cfg.folder);
  uploadBody.append('useUniqueFileName', 'false');

  try {
    const upstream = await fetch(
      'https://upload.imagekit.io/api/v1/files/upload',
      {
        method: 'POST',
        headers: {
          Authorization: buildImageKitBasicAuthHeader(cfg.privateKey),
        },
        body: uploadBody,
      },
    );

    const data = (await upstream.json().catch(() => null)) as {
      url?: string;
      fileId?: string;
      name?: string;
      message?: string;
    } | null;

    if (!upstream.ok || !data?.url) {
      return jsonResponse(502, {
        ok: false,
        message:
          data?.message || 'Gagal mengunggah gambar catatan ke ImageKit.io.',
      });
    }

    const safeUrl = sanitizeSafeImageUrl(data.url);
    if (!safeUrl) {
      return jsonResponse(502, {
        ok: false,
        message: 'Respons URL gambar dari ImageKit.io tidak valid.',
      });
    }

    const oldTarget = normalizeImageKitDeleteTarget(
      {
        fileId: replaceFileId,
        url: isImageKitUrl(replaceUrl, cfg.urlEndpoint) ? replaceUrl : null,
      },
      cfg.urlEndpoint,
    );
    if (oldTarget && (!oldTarget.fileId || oldTarget.fileId !== data.fileId)) {
      await deleteImageKitFileDirect(cfg, oldTarget);
    }

    return jsonResponse(200, {
      ok: true,
      provider: 'imagekit',
      url: safeUrl,
      fileId: typeof data.fileId === 'string' ? data.fileId : '',
      fileName: typeof data.name === 'string' ? data.name : renamedFileName,
      mimeType: metaCheck.mimeType,
      sizeBytes: fileField.size,
    });
  } catch {
    return jsonResponse(502, {
      ok: false,
      message: 'Tidak dapat terhubung ke layanan ImageKit.io saat ini.',
    });
  }
}
