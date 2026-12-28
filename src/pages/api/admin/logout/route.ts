import type { Route } from './+types/route';
import { logoutFromCloudflareWorker } from '@/lib/cloudflare/worker-client';
import {
  evaluateAdminHostRequest,
  getConfiguredLoginHostname,
} from '@/lib/keamanan/admin-host';
import { resolveServerLogoutRedirectUrl } from '@/lib/keamanan/logout-redirect';
import { logDiagInfo } from '@/lib/utilitas/dev-logger';
import { revokeAdminSessionWithDetails } from '@/services/admin-auth';
import { verifySameOriginRequest } from '@/services/kontak-handler';

export async function loader() {
  return new Response(
    JSON.stringify({ ok: false, message: 'Gunakan metode POST untuk keluar dari sesi.' }),
    {
      status: 405,
      headers: {
        Allow: 'POST',
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, private',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}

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

  const reqUrl = new URL(request.url);
  const forwardedHost = request.headers.get('x-forwarded-host');
  const rawHost =
    (forwardedHost ? forwardedHost.split(',')[0]?.trim() : '') ||
    request.headers.get('host') ||
    reqUrl.hostname;
  const hostEval = evaluateAdminHostRequest({
    hostname: rawHost,
    pathname: reqUrl.pathname,
    search: reqUrl.search,
  });
  const logoutRedirectTo = resolveServerLogoutRedirectUrl({
    hostname: rawHost,
    hostRole: hostEval.hostRole,
    loginHostname: getConfiguredLoginHostname(),
    isConfiguredPortalHost:
      hostEval.isSalesHost ||
      hostEval.isAdminHost ||
      hostEval.isDeveloperHost ||
      hostEval.isOfficialHost ||
      hostEval.isLoginHost,
    userRole: session?.user.role ?? null,
  });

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
