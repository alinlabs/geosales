import type { Route } from './+types/route';
import { verifyAdminSessionFromRequest } from '@/services/admin-auth';
import { resolveMediaAccessForAdmin } from '@/services/cms-store';

export async function loader({ params, request }: Route.LoaderArgs) {
  const session = verifyAdminSessionFromRequest(request);
  const mediaId = params.id ?? '';
  const result = await resolveMediaAccessForAdmin(session, mediaId);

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

  if (result.presignedUrl) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: result.presignedUrl,
        'Cache-Control': 'no-store, private',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const rawBytes = result.bytes ?? new Uint8Array();
  const body = new Blob([Uint8Array.from(rawBytes)], {
    type: result.media.mimeType,
  });

  const safeFileName = (result.media.objectKey.split('/').pop() ?? 'media')
    .replace(/[\r\n"\\]/g, '_')
    .slice(0, 120);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': result.media.mimeType,
      'Content-Disposition': `inline; filename="${safeFileName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store, private',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
