import type { Route } from './+types/route';
import { verifyAdminSessionFromRequest } from '@/services/admin-auth';
import { resolveFilingBinaryForAdmin } from '@/services/blueprint-portal-store';

export async function loader({ params, request }: Route.LoaderArgs) {
  const session = verifyAdminSessionFromRequest(request);
  const fileId = params.id ?? '';
  const result = resolveFilingBinaryForAdmin(session, fileId);

  if (!result.ok) {
    return new Response(
      JSON.stringify({ ok: false, message: result.message }),
      {
        status: result.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store, private',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      },
    );
  }

  const body = new Blob([Uint8Array.from(result.binary.bytes)], {
    type: result.binary.mimeType,
  });

  const safeFileName = (result.binary.fileName || 'dokumen')
    .replace(/[\r\n"\\]/g, '_')
    .slice(0, 120);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': result.binary.mimeType,
      'Content-Disposition': `inline; filename="${safeFileName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store, private',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
