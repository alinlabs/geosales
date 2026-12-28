import type { Route } from './+types/route';
import { buildWorkerEndpointUrl } from '@/lib/cloudflare/worker-client';
import { fetchWithTimeout, isAbortOrTimeoutError } from '@/lib/utilitas/fetch-timeout';
import { processKontakSubmission } from '@/services/kontak-handler';

function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extraHeaders,
    },
  });
}

export async function loader() {
  return jsonResponse(
    405,
    {
      ok: false,
      code: 'METODE_TIDAK_DIIZINKAN',
      message: 'Akses GET tidak diizinkan pada endpoint ini.',
    },
    { Allow: 'POST' },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const workerKontakUrl = buildWorkerEndpointUrl('/api/kontak');
  if (workerKontakUrl) {
    try {
      const payload = await request.json().catch(() => null);
      if (!payload || typeof payload !== 'object') {
        return jsonResponse(400, {
          ok: false,
          message: 'Format payload formulir kontak tidak valid.',
        });
      }
      const upstream = await fetchWithTimeout(
        workerKontakUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify(payload),
        },
        12_000,
      );
      const data = await upstream.json().catch(() => null);
      return jsonResponse(
        upstream.status,
        data ?? { ok: upstream.ok },
      );
    } catch (err) {
      const isTimeout = isAbortOrTimeoutError(err);
      return jsonResponse(isTimeout ? 504 : 502, {
        ok: false,
        message: isTimeout
          ? 'Koneksi ke layanan kontak Cloudflare Worker melewati batas waktu.'
          : 'Gagal terhubung ke layanan kontak Cloudflare Worker.',
      });
    }
  }

  const result = await processKontakSubmission(request);
  return jsonResponse(result.status, result.body, result.headers);
}
