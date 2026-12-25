import type { Route } from './+types/route';
import { getCloudflareWorkerUrl } from '@/lib/cloudflare/worker-client';
import { adminNoIndexHeaders } from '@/lib/keamanan/admin-route-guard';
import {
  diagnoseRequestAuthHeaders,
  logDiagWarn,
} from '@/lib/utilitas/dev-logger';
import {
  buildClearSessionCookieHeader,
  buildRefreshedSessionCredentials,
  diagnoseAdminSessionFromRequest,
} from '@/services/admin-auth';
import {
  isDevSandboxEnvEnabled,
  isTempDevSandboxUser,
} from '@/lib/dev-sandbox/sandbox-config';

export async function loader({ request }: Route.LoaderArgs) {
  const diagnosis = diagnoseAdminSessionFromRequest(request);
  if (!diagnosis.session) {
    const headerDiag = diagnoseRequestAuthHeaders(request);
    logDiagWarn({
      scope: 'api/admin/session',
      event: 'session_invalid_401',
      status: 401,
      code: diagnosis.reason,
      method: request.method,
      url: request.url,
      meta: {
        reason: diagnosis.reason,
        candidateCount: diagnosis.candidateCount,
        envSessionSecretConfigured: diagnosis.envSessionSecretConfigured,
        ...headerDiag,
      },
    });
    return new Response(
      JSON.stringify({
        ok: false,
        code: diagnosis.reason,
        message:
          diagnosis.reason === 'missing_credentials'
            ? 'Sesi admin tidak ditemukan (cookie atau token belum tersedia). Silakan masuk kembali.'
            : diagnosis.reason === 'invalid_signature'
              ? 'Tanda tangan sesi tidak cocok (kemungkinan SESSION_SECRET berubah atau server dimulai ulang). Silakan masuk kembali.'
              : 'Sesi admin tidak valid atau sudah dicabut. Silakan masuk kembali.',
        diag: {
          reason: diagnosis.reason,
          hasSessionCookie: headerDiag.hasSessionCookie,
          hasAdminTokenHeader: headerDiag.hasAdminTokenHeader,
          cookieTokenFormat: headerDiag.cookieTokenFormat,
          headerTokenFormat: headerDiag.headerTokenFormat,
          envSessionSecretConfigured: diagnosis.envSessionSecretConfigured,
        },
      }),
      {
        status: 401,
        headers: adminNoIndexHeaders({
          'Content-Type': 'application/json; charset=utf-8',
        }),
      },
    );
  }

  const workerConfigured = Boolean(getCloudflareWorkerUrl());
  const workerLinked = Boolean(diagnosis.session.workerToken);
  const isTempDevSandbox =
    isDevSandboxEnvEnabled() &&
    isTempDevSandboxUser(diagnosis.session.user);
  if (workerConfigured && !workerLinked && !isTempDevSandbox) {
    logDiagWarn({
      scope: 'api/admin/session',
      event: 'session_missing_worker_token',
      status: 401,
      code: 'WORKER_SESSION_REQUIRED',
      message:
        'Sesi admin belum terhubung ke sesi Cloudflare Worker D1. Pengguna diminta masuk ulang.',
      meta: {
        email: diagnosis.session.user.email,
        envSessionSecretConfigured: diagnosis.envSessionSecretConfigured,
      },
    });
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'WORKER_SESSION_REQUIRED',
        message:
          'Sesi cloud Cloudflare Worker belum aktif. Silakan masuk kembali dengan akun resmi Anda.',
        workerLinked: false,
        workerConfigured: true,
      }),
      {
        status: 401,
        headers: adminNoIndexHeaders({
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': buildClearSessionCookieHeader(request),
        }),
      },
    );
  }

  const { signedCookieHeader, clientToken } =
    buildRefreshedSessionCredentials(diagnosis.session, request);

  return new Response(
    JSON.stringify({
      ok: true,
      expires: false,
      token: clientToken,
      user: diagnosis.session.user,
      workerLinked,
      workerConfigured,
    }),
    {
      status: 200,
      headers: adminNoIndexHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Set-Cookie': signedCookieHeader,
      }),
    },
  );
}
