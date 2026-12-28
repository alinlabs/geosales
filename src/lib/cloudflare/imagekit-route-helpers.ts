import {
  deleteImageKitFileDirect,
  getImageKitFileDetailDirect,
  getImageKitServerConfig,
} from '@/lib/cloudflare/imagekit-server';
import {
  buildForwardedWorkerAuthHeaders,
  buildWorkerEndpointUrl,
} from '@/lib/cloudflare/worker-client';
import { IMAGEKIT_FILE_ID_RE } from '@/lib/utilitas/imagekit-crud';

export function imagekitJsonResponse(status: number, body: unknown) {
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

export function createDeleteTargetViaWorkerOrDirect(workerSessionRequiredMsg: string) {
  return async function deleteTargetViaWorkerOrDirect(args: {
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
        message: workerSessionRequiredMsg,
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
                ? workerSessionRequiredMsg
                : data?.message || data?.pesan || 'Gagal menghapus bukti transaksi dari ImageKit.io.',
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
          message: 'Gagal terhubung ke Cloudflare Worker untuk menghapus bukti.',
        };
      }
    }
  }

  return deleteImageKitFileDirect(cfg, target);
}
}
