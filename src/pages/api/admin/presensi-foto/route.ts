import type { Route } from './+types/route';
import {
  buildImageKitBasicAuthHeader,
  deleteImageKitFileDirect,
  getImageKitServerConfig,
} from '@/lib/cloudflare/imagekit-server';
import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  logDiagError,
  logDiagInfo,
  logDiagWarn,
} from '@/lib/utilitas/dev-logger';
import { fetchWithTimeout, isAbortOrTimeoutError } from '@/lib/utilitas/fetch-timeout';
import {
  buildImageKitFileName,
  isImageKitUrl,
  normalizeImageKitDeleteTarget,
} from '@/lib/utilitas/imagekit-crud';
import { resolveSafeImageUploadMime } from '@/lib/utilitas/upload-mime';
import {
  assertAdminPermission,
  diagnoseAdminSessionFromRequest,
} from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';
import { sanitizeSafeImageUrl } from '@/services/local-portal-db';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const WORKER_SESSION_REQUIRED_MSG =
  'Sesi cloud (Cloudflare Worker) belum aktif atau sudah berakhir. Silakan keluar lalu masuk kembali agar foto presensi dapat diunggah ke ImageKit.io.';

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

function hasValidImageMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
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

export async function loader({ request }: Route.LoaderArgs) {
  const diag = diagnoseAdminSessionFromRequest(request);
  const perm = assertAdminPermission(diag.session, 'presensi:write');
  if (!perm.ok) {
    return jsonResponse(perm.status, { ok: false, message: perm.message });
  }
  const cfg = getImageKitServerConfig('presensi');
  const workerBase = getCloudflareWorkerUrl();
  return jsonResponse(200, {
    ok: true,
    configured: cfg.configured || Boolean(workerBase && perm.session.workerToken),
    folder: cfg.folder,
    provider: workerBase ? 'worker-imagekit' : cfg.configured ? 'imagekit' : 'unconfigured',
  });
}

export async function action({ request }: Route.ActionArgs) {
  const startedAt = Date.now();
  if (!verifySameOriginRequest(request)) {
    return jsonResponse(403, {
      ok: false,
      message: 'Permintaan ditolak karena asal permintaan (Origin) tidak sah.',
    });
  }

  const diag = diagnoseAdminSessionFromRequest(request);
  const perm = assertAdminPermission(diag.session, 'presensi:write');
  if (!perm.ok) {
    return jsonResponse(perm.status, { ok: false, message: perm.message });
  }

  const activeSession = perm.session;
  const workerBase = getCloudflareWorkerUrl();
  const cfg = getImageKitServerConfig('presensi');
  const method = request.method.toUpperCase();

  if (method === 'DELETE') {
    const body = (await request.json().catch(() => null)) as {
      fileId?: unknown;
      url?: unknown;
    } | null;
    const target = normalizeImageKitDeleteTarget(
      {
        fileId: typeof body?.fileId === 'string' ? body.fileId : null,
        url: typeof body?.url === 'string' ? body.url : null,
      },
      cfg.urlEndpoint,
    );
    if (!target) {
      return jsonResponse(200, { ok: true, skipped: true });
    }

    if (workerBase && activeSession.workerToken) {
      const workerDeleteUrl = buildWorkerEndpointUrl(
        '/api/media/imagekit/hapus',
        workerBase,
      );
      if (workerDeleteUrl) {
        const resp = await fetchWithTimeout(
          workerDeleteUrl,
          {
            method: 'DELETE',
            headers: buildForwardedWorkerAuthHeaders(
              request,
              { 'Content-Type': 'application/json; charset=utf-8' },
              activeSession.workerToken,
            ),
            body: JSON.stringify({
              ...(target.fileId ? { id_berkas_imagekit: target.fileId } : {}),
              ...(target.url ? { url_imagekit: target.url } : {}),
            }),
          },
          10_000,
        ).catch(() => null);
        if (resp?.ok) {
          return jsonResponse(200, { ok: true, provider: 'imagekit' });
        }
      }
    }

    if (cfg.configured) {
      const res = await deleteImageKitFileDirect(cfg, target);
      return jsonResponse(res.status, res);
    }

    return jsonResponse(503, {
      ok: false,
      message: 'ImageKit.io belum dikonfigurasi pada server.',
    });
  }

  if (method !== 'POST') {
    return jsonResponse(405, {
      ok: false,
      message: 'Metode HTTP tidak didukung.',
    });
  }

  let incomingForm: FormData;
  try {
    incomingForm = await request.formData();
  } catch {
    return jsonResponse(400, {
      ok: false,
      message: 'Format unggahan foto tidak valid.',
    });
  }

  const fileField = incomingForm.get('file');
  const contextText = String(
    incomingForm.get('context') ?? activeSession.user.nama ?? 'sales',
  ).trim();

  if (!(fileField instanceof File)) {
    return jsonResponse(400, {
      ok: false,
      message: 'Ambil atau pilih foto presensi terlebih dahulu.',
    });
  }

  if (fileField.size <= 0 || fileField.size > MAX_UPLOAD_BYTES) {
    return jsonResponse(400, {
      ok: false,
      message: 'Ukuran foto presensi maksimal 5 MB.',
    });
  }

  const mimeInfo = resolveSafeImageUploadMime(fileField.type, fileField.name);
  if (!mimeInfo.allowed || !ALLOWED_MIME_TYPES.has(mimeInfo.mimeType)) {
    return jsonResponse(400, {
      ok: false,
      message: 'Format foto harus JPG, PNG, WebP, atau GIF.',
    });
  }

  const fileBytes = new Uint8Array(await fileField.arrayBuffer());
  if (!hasValidImageMagicBytes(fileBytes, mimeInfo.mimeType)) {
    return jsonResponse(400, {
      ok: false,
      message: 'Isi berkas tidak cocok dengan format gambar yang dipilih.',
    });
  }

  const safeName = buildImageKitFileName({
    ruang: 'presensi',
    contextText,
    originalName: fileField.name,
    mimeType: mimeInfo.mimeType,
  });

  if (workerBase) {
    if (!activeSession.workerToken) {
      logDiagWarn({
        scope: 'api/admin/presensi-foto',
        event: 'worker_session_missing',
        status: 401,
        message: WORKER_SESSION_REQUIRED_MSG,
      });
      return jsonResponse(401, {
        ok: false,
        code: 'WORKER_SESSION_REQUIRED',
        message: WORKER_SESSION_REQUIRED_MSG,
      });
    }
    const workerUploadUrl = buildWorkerEndpointUrl(
      '/api/media/imagekit/upload?ruang=presensi',
      workerBase,
    );
    if (workerUploadUrl) {
      try {
        const proxyForm = new FormData();
        proxyForm.append(
          'file',
          new Blob([fileBytes], { type: mimeInfo.mimeType }),
          safeName,
        );
        proxyForm.append('fileName', safeName);
        proxyForm.append('folder', cfg.folder);
        proxyForm.append('ruang', 'presensi');

        const resp = await fetchWithTimeout(
          workerUploadUrl,
          {
            method: 'POST',
            headers: buildForwardedWorkerAuthHeaders(
              request,
              undefined,
              activeSession.workerToken,
            ),
            body: proxyForm,
          },
          22_000,
        );
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          url?: string;
          fileId?: string;
          id_berkas_imagekit?: string;
          name?: string;
          message?: string;
          pesan?: string;
        } | null;

        if (!resp.ok || !data?.url) {
          return jsonResponse(resp.status || 502, {
            ok: false,
            message:
              data?.message ||
              data?.pesan ||
              'Gagal mengunggah foto presensi ke ImageKit.io melalui Worker.',
          });
        }

        const safeUrl = sanitizeSafeImageUrl(data.url);
        if (!safeUrl || !isImageKitUrl(safeUrl, cfg.urlEndpoint)) {
          return jsonResponse(502, {
            ok: false,
            message: 'URL respons ImageKit.io tidak valid.',
          });
        }

        logDiagInfo({
          scope: 'api/admin/presensi-foto',
          event: 'upload_worker_ok',
          status: 200,
          durationMs: Date.now() - startedAt,
          meta: { fileName: safeName, user: activeSession.user.email },
        });
        return jsonResponse(200, {
          ok: true,
          provider: 'imagekit',
          url: safeUrl,
          fileId: data.fileId || data.id_berkas_imagekit || '',
          fileName: data.name || safeName,
        });
      } catch (err) {
        const isTimeout = isAbortOrTimeoutError(err);
        const status = isTimeout ? 504 : 502;
        logDiagError({
          scope: 'api/admin/presensi-foto',
          event: isTimeout ? 'upload_worker_timeout' : 'upload_worker_error',
          status,
          message: err instanceof Error ? err.message : 'Worker unreachable',
        });
        return jsonResponse(status, {
          ok: false,
          message: isTimeout
            ? 'Unggahan foto presensi ke Cloudflare Worker melewati batas waktu.'
            : 'Tidak dapat terhubung ke Cloudflare Worker untuk mengunggah foto ke ImageKit.io.',
        });
      }
    }
  }

  if (!cfg.configured) {
    return jsonResponse(503, {
      ok: false,
      code: 'IMAGEKIT_NOT_CONFIGURED',
      message:
        'Kunci server ImageKit.io (IMAGEKIT_PRIVATE_KEY) belum dikonfigurasi pada server.',
    });
  }

  try {
    const ikForm = new FormData();
    ikForm.append(
      'file',
      new Blob([fileBytes], { type: mimeInfo.mimeType }),
      safeName,
    );
    ikForm.append('fileName', safeName);
    ikForm.append('folder', cfg.folder);
    ikForm.append('useUniqueFileName', 'true');
    ikForm.append('tags', 'presensi,sales,gmg');

    const resp = await fetchWithTimeout(
      'https://upload.imagekit.io/api/v1/files/upload',
      {
        method: 'POST',
        headers: {
          Authorization: buildImageKitBasicAuthHeader(cfg.privateKey),
        },
        body: ikForm,
      },
      22_000,
    );
    const data = (await resp.json().catch(() => null)) as {
      url?: string;
      fileId?: string;
      name?: string;
      message?: string;
    } | null;

    if (!resp.ok || !data?.url) {
      return jsonResponse(resp.status || 502, {
        ok: false,
        message:
          data?.message || 'Gagal mengunggah foto presensi ke ImageKit.io.',
      });
    }

    const safeUrl = sanitizeSafeImageUrl(data.url);
    if (!safeUrl) {
      return jsonResponse(502, {
        ok: false,
        message: 'URL respons ImageKit.io tidak aman.',
      });
    }

    logDiagInfo({
      scope: 'api/admin/presensi-foto',
      event: 'upload_direct_ok',
      status: 200,
      durationMs: Date.now() - startedAt,
      meta: { fileName: safeName, user: activeSession.user.email },
    });
    return jsonResponse(200, {
      ok: true,
      provider: 'imagekit',
      url: safeUrl,
      fileId: data.fileId || '',
      fileName: data.name || safeName,
    });
  } catch (err) {
    const isTimeout = isAbortOrTimeoutError(err);
    const status = isTimeout ? 504 : 502;
    logDiagError({
      scope: 'api/admin/presensi-foto',
      event: isTimeout ? 'upload_direct_timeout' : 'upload_direct_error',
      status,
      message: err instanceof Error ? err.message : 'ImageKit unreachable',
    });
    return jsonResponse(status, {
      ok: false,
      message: isTimeout
        ? 'Unggahan foto presensi ke ImageKit.io melewati batas waktu.'
        : 'Gagal terhubung ke layanan ImageKit.io.',
    });
  }
}
