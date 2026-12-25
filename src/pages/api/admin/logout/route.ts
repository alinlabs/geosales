import type { Route } from './+types/route';
import { logoutFromCloudflareWorker } from '@/lib/cloudflare/worker-client';
import { logDiagInfo } from '@/lib/utilitas/dev-logger';
import { revokeAdminSessionWithDetails } from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';

export async function action({ request }: Route.ActionArgs) {
  if (!verifySameOriginRequest(request)) {
    return new Response(
      JSON.stringify({ ok: false, message: 'Origin permintaan tidak valid.' }),
      {
        status: 403,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store, private',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      },
    );
  }

  const { clearCookieHeader, session } = revokeAdminSessionWithDetails(request);
  const workerRevoked = session?.workerToken
    ? await logoutFromCloudflareWorker(session.workerToken)
    : false;

  logDiagInfo({
    scope: 'api/admin/logout',
    event: 'logout_complete',
    status: 200,
    meta: {
      hadSession: Boolean(session),
      hadWorkerToken: Boolean(session?.workerToken),
      workerRevoked,
    },
  });

  const logoutRedirectTo =
    session?.user.role === 'sales' ? '/login?auth=sales' : '/login?auth=admin';

  return new Response(
    JSON.stringify({ ok: true, redirectTo: logoutRedirectTo }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, private',
        'X-Robots-Tag': 'noindex, nofollow',
        'Set-Cookie': clearCookieHeader,
      },
    },
  );
}
