import type { Route } from './+types/route';
import {
  authenticateWithCloudflareWorker,
  buildWorkerEndpointUrl,
  getCloudflareWorkerUrl,
} from '@/lib/cloudflare/worker-client';
import {
  parseAuthPortalMode,
  resolvePostLoginRedirectForRequest,
  sanitizeAdminLoginTarget,
} from '@/lib/keamanan/admin-route-guard';
import { normalizeLoginIdentifier } from '@/lib/keamanan/username-helpers';
import { logDiagError, logDiagInfo, logDiagWarn } from '@/lib/utilitas/dev-logger';
import { fetchWithTimeout, isAbortOrTimeoutError } from '@/lib/utilitas/fetch-timeout';
import {
  isTempDevSandboxIdentifier,
} from '@/lib/dev-sandbox/sandbox-config';
import {
  authenticateAdminCredentials,
  bootstrapFirstSuperAdmin,
  checkAndRecordWorkerLoginAttempt,
  createSessionForUser,
  findAdminEmailByUsername,
  isTempDevLoginEnabled,
  isValidAdminRole,
  needsBootstrapAdmin,
  tryAuthenticateTempDevAccount,
  upsertAdminUserFromWorker,
} from '@/services/admin-auth';
import { recordAuditLog } from '@/services/audit-log';
import {
  extractClientIp,
  verifySameOriginRequest,
} from '@/services/kontak-handler';

function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, private',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extraHeaders,
    },
  });
}

export async function loader() {
  return jsonResponse(
    405,
    { ok: false, message: 'Gunakan metode POST untuk autentikasi admin.' },
    { Allow: 'POST' },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const startedAt = Date.now();
  if (!verifySameOriginRequest(request)) {
    logDiagWarn({
      scope: 'api/admin/login',
      event: 'origin_rejected',
      status: 403,
      method: request.method,
      url: request.url,
    });
    return jsonResponse(403, {
      ok: false,
      code: 'INVALID_ORIGIN',
      message: 'Permintaan ditolak karena asal permintaan tidak sah.',
    });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse(400, {
      ok: false,
      code: 'INVALID_JSON',
      message: 'Format payload autentikasi tidak valid.',
    });
  }

  const intent = String(body.intent ?? 'login');
  const rawIdentifier = String(body.identifier ?? body.email ?? '');
  const email = rawIdentifier;
  const usernameInput =
    typeof body.username === 'string' ? body.username.trim() : undefined;
  const password = String(body.password ?? '');
  const cleanIdentifier = normalizeLoginIdentifier(rawIdentifier);
  const cleanEmail = cleanIdentifier;
  const rawTarget = typeof body.target === 'string' ? body.target : undefined;
  const authMode = parseAuthPortalMode(
    typeof body.authMode === 'string' ? body.authMode : undefined,
  );
  const forwardedHost = request.headers.get('x-forwarded-host');
  const redirectTo = sanitizeAdminLoginTarget(rawTarget) ?? '/admin';

  if (intent !== 'login' && intent !== 'bootstrap') {
    return jsonResponse(400, {
      ok: false,
      code: 'UNSUPPORTED_INTENT',
      message: 'Metode autentikasi tidak didukung.',
    });
  }

  const workerBase = getCloudflareWorkerUrl();

  if (intent === 'bootstrap') {
    const nama = String(body.nama ?? '').trim();
    const bootstrapToken =
      typeof body.bootstrapToken === 'string' ? body.bootstrapToken.trim() : '';

    if (workerBase) {
      const bootstrapEndpoint = buildWorkerEndpointUrl(
        '/api/auth/bootstrap',
        workerBase,
      );
      if (!bootstrapEndpoint) {
        return jsonResponse(503, {
          ok: false,
          code: 'WORKER_NOT_CONFIGURED',
          message: 'Endpoint bootstrap Cloudflare Worker tidak valid.',
        });
      }

      try {
        const resp = await fetchWithTimeout(
          bootstrapEndpoint,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              Accept: 'application/json',
              ...(bootstrapToken ? { 'X-Bootstrap-Token': bootstrapToken } : {}),
            },
            body: JSON.stringify({
              nama_lengkap: nama,
              email: cleanEmail,
              kata_sandi: password,
            }),
          },
          10_000,
        );
        const bootData = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          pesan?: string;
          message?: string;
        } | null;

        if (!resp.ok || !bootData?.ok) {
          const msg =
            bootData?.pesan ||
            bootData?.message ||
            `Bootstrap Super Admin ditolak oleh Cloudflare Worker (HTTP ${resp.status}).`;
          logDiagWarn({
            scope: 'api/admin/login',
            event: 'worker_bootstrap_failed',
            status: resp.status,
            message: msg,
          });
          return jsonResponse(resp.status >= 400 ? resp.status : 502, {
            ok: false,
            code: 'WORKER_BOOTSTRAP_FAILED',
            message: msg,
          });
        }

        const workerLogin = await authenticateWithCloudflareWorker(
          cleanEmail,
          password,
        );
        if (!workerLogin.ok) {
          return jsonResponse(workerLogin.status >= 400 ? workerLogin.status : 502, {
            ok: false,
            code: 'WORKER_BOOTSTRAP_LOGIN_FAILED',
            message: workerLogin.message,
          });
        }

        const syncedUser = upsertAdminUserFromWorker({
          id: workerLogin.user.id,
          mitraId: workerLogin.user.mitra_id,
          namaMitra: workerLogin.user.nama_mitra ?? undefined,
          kodeMitra: workerLogin.user.kode_mitra ?? undefined,
          folderIdManagement: workerLogin.user.folder_id_management ?? undefined,
          folderIdSales: workerLogin.user.folder_id_sales ?? undefined,
          email: workerLogin.user.email,
          nama: workerLogin.user.nama_lengkap,
          role: isValidAdminRole(workerLogin.user.peran)
            ? workerLogin.user.peran
            : 'super_admin',
          aktif: Number(workerLogin.user.aktif) === 1,
        });
        const { signedCookieHeader, clientToken, session } =
          createSessionForUser(syncedUser, request, {
            workerToken: workerLogin.token,
          });

        return jsonResponse(
          201,
          {
            ok: true,
            user: session.user,
            sessionToken: clientToken,
            workerLinked: true,
            redirectTo: resolvePostLoginRedirectForRequest({
              role: session.user.role,
              rawTarget,
              requestUrl: request.url,
              forwardedHost,
            }),
          },
          { 'Set-Cookie': signedCookieHeader },
        );
      } catch (err) {
        const isTimeout = isAbortOrTimeoutError(err);
        return jsonResponse(isTimeout ? 504 : 502, {
          ok: false,
          code: isTimeout ? 'WORKER_TIMEOUT' : 'WORKER_UNREACHABLE',
          message: isTimeout
            ? 'Koneksi ke Cloudflare Worker D1 saat aktivasi Super Admin melewati batas waktu.'
            : 'Gagal terhubung ke Cloudflare Worker D1 saat aktivasi Super Admin.',
        });
      }
    }

    const boot = await bootstrapFirstSuperAdmin({
      nama,
      email,
      username: usernameInput,
      password,
      bootstrapToken: bootstrapToken || undefined,
    });
    if (!boot.ok) {
      logDiagWarn({
        scope: 'api/admin/login',
        event: 'bootstrap_failed',
        status: boot.status,
        message: boot.message,
      });
      return jsonResponse(boot.status, { ok: false, message: boot.message });
    }

    const { signedCookieHeader, clientToken, session } = createSessionForUser(
      boot.user,
      request,
    );
    return jsonResponse(
      201,
      {
        ok: true,
        user: session.user,
        sessionToken: clientToken,
        workerLinked: false,
        redirectTo: resolvePostLoginRedirectForRequest({
          role: session.user.role,
          rawTarget,
          requestUrl: request.url,
          forwardedHost,
        }),
      },
      { 'Set-Cookie': signedCookieHeader },
    );
  }

  const clientIp = extractClientIp(request);
  const clientKey = `${clientIp}:${cleanEmail}`;

  const tempDevAuth = tryAuthenticateTempDevAccount({
    identifier: rawIdentifier,
    password,
    clientKey,
  });
  if (tempDevAuth) {
    if (!tempDevAuth.ok) {
      return jsonResponse(
        tempDevAuth.status,
        {
          ok: false,
          code: tempDevAuth.status === 429 ? 'RATE_LIMITED' : 'INVALID_CREDENTIALS',
          message: tempDevAuth.message,
        },
        tempDevAuth.retryAfterSeconds
          ? { 'Retry-After': String(tempDevAuth.retryAfterSeconds) }
          : undefined,
      );
    }
    const { signedCookieHeader, clientToken, session } = createSessionForUser(
      tempDevAuth.user,
      request,
    );
    return jsonResponse(
      200,
      {
        ok: true,
        user: session.user,
        sessionToken: clientToken,
        workerLinked: false,
        devSandboxEnabled: true,
        redirectTo: resolvePostLoginRedirectForRequest({
          role: session.user.role,
          rawTarget,
          requestUrl: request.url,
          forwardedHost,
        }),
      },
      { 'Set-Cookie': signedCookieHeader },
    );
  }

  // Always enforce live Cloudflare Worker D1 online authentication when Worker URL is active.
  if (workerBase) {
    if (!cleanIdentifier || !password) {
      return jsonResponse(400, {
        ok: false,
        code: 'MISSING_CREDENTIALS',
        message: 'Username atau email dan kata sandi wajib diisi.',
      });
    }

    const rateCheck = checkAndRecordWorkerLoginAttempt(clientKey, false);
    if (!rateCheck.allowed) {
      logDiagWarn({
        scope: 'api/admin/login',
        event: 'rate_limited',
        status: 429,
        meta: { email: cleanIdentifier, retryAfterSeconds: rateCheck.retryAfterSeconds },
      });
      return jsonResponse(
        429,
        { ok: false, code: 'RATE_LIMITED', message: rateCheck.message },
        { 'Retry-After': String(rateCheck.retryAfterSeconds) },
      );
    }

    const resolvedWorkerEmail =
      findAdminEmailByUsername(cleanIdentifier) ?? cleanIdentifier;
    const workerRes = await authenticateWithCloudflareWorker(
      resolvedWorkerEmail,
      password,
    );
    if (!workerRes.ok) {
      const httpStatus =
        workerRes.status >= 400
          ? workerRes.status
          : workerRes.message.includes('batas waktu')
            ? 504
            : 502;
      logDiagWarn({
        scope: 'api/admin/login',
        event: 'worker_login_rejected',
        status: httpStatus,
        code: workerRes.reason,
        message: workerRes.message,
        durationMs: Date.now() - startedAt,
        meta: { email: cleanEmail },
      });
      recordAuditLog({
        actorEmail: cleanEmail || null,
        action: 'LOGIN_GAGAL',
        resourceType: 'sesi_admin',
        detail: { reason: workerRes.reason },
      });
      if (
        !isTempDevLoginEnabled() &&
        isTempDevSandboxIdentifier(cleanIdentifier) &&
        (workerRes.status === 401 ||
          workerRes.status === 403 ||
          workerRes.status === 404)
      ) {
        return jsonResponse(403, {
          ok: false,
          code: 'DEV_SANDBOX_DISABLED',
          message:
            'Akun uji sementara tidak aktif pada mode produksi Vercel. Tambahkan Environment Variable ENABLE_DEV_SANDBOX=true lalu redeploy, atau masuk menggunakan akun resmi Cloudflare D1.',
        });
      }
      return jsonResponse(httpStatus, {
        ok: false,
        code:
          workerRes.reason === 'network_error'
            ? 'WORKER_UNREACHABLE'
            : 'INVALID_CREDENTIALS',
        message: workerRes.message,
        workerAuth: {
          ok: false,
          status: workerRes.status,
          reason: workerRes.reason,
          message: workerRes.message,
        },
      });
    }

    if (
      Number(workerRes.user.aktif) !== 1 ||
      !isValidAdminRole(workerRes.user.peran)
    ) {
      logDiagWarn({
        scope: 'api/admin/login',
        event: 'worker_user_inactive_or_invalid_role',
        status: 403,
        meta: {
          email: cleanEmail,
          role: workerRes.user.peran,
          aktif: workerRes.user.aktif,
        },
      });
      return jsonResponse(403, {
        ok: false,
        code: 'ACCOUNT_INACTIVE_OR_INVALID_ROLE',
        message:
          'Akun pada Cloudflare D1 tidak aktif atau perannya tidak valid.',
      });
    }

    checkAndRecordWorkerLoginAttempt(clientKey, true);

    const workerUserRecord = workerRes.user as unknown as Record<string, unknown>;
    const workerUsername =
      typeof workerUserRecord.username === 'string' &&
      workerUserRecord.username.trim()
        ? workerUserRecord.username.trim()
        : undefined;
    const syncedUser = upsertAdminUserFromWorker({
      id: workerRes.user.id,
      mitraId: workerRes.user.mitra_id,
      namaMitra: workerRes.user.nama_mitra ?? undefined,
      kodeMitra: workerRes.user.kode_mitra ?? undefined,
      folderIdManagement: workerRes.user.folder_id_management ?? undefined,
      folderIdSales: workerRes.user.folder_id_sales ?? undefined,
      email: workerRes.user.email,
      username: workerUsername,
      nama: workerRes.user.nama_lengkap,
      role: workerRes.user.peran,
      aktif: true,
    });

    recordAuditLog({
      actorUserId: syncedUser.id,
      actorEmail: syncedUser.email,
      actorRole: syncedUser.role,
      action: 'LOGIN_BERHASIL',
      resourceType: 'sesi_admin',
    });

    const { signedCookieHeader, clientToken, session } = createSessionForUser(
      syncedUser,
      request,
      { workerToken: workerRes.token },
    );
    logDiagInfo({
      scope: 'api/admin/login',
      event: 'login_success',
      status: 200,
      durationMs: Date.now() - startedAt,
      meta: {
        email: session.user.email,
        role: session.user.role,
        workerConfigured: true,
        workerLinked: true,
      },
    });
    return jsonResponse(
      200,
      {
        ok: true,
        user: session.user,
        sessionToken: clientToken,
        workerLinked: true,
        workerAuth: { ok: true, status: workerRes.status },
        redirectTo: resolvePostLoginRedirectForRequest({
          role: session.user.role,
          rawTarget,
          requestUrl: request.url,
          forwardedHost,
        }),
      },
      { 'Set-Cookie': signedCookieHeader },
    );
  }

  if (needsBootstrapAdmin()) {
    return jsonResponse(409, {
      ok: false,
      code: 'BOOTSTRAP_REQUIRED',
      message:
        'Belum ada akun admin. Selesaikan aktivasi Super Admin pertama terlebih dahulu.',
    });
  }

  const auth = authenticateAdminCredentials({
    email: rawIdentifier,
    identifier: rawIdentifier,
    password,
    clientKey,
    preferredAuthMode: authMode,
  });

  if (!auth.ok) {
    if (auth.status === 429) {
      return jsonResponse(
        429,
        { ok: false, code: 'RATE_LIMITED', message: auth.message },
        auth.retryAfterSeconds
          ? { 'Retry-After': String(auth.retryAfterSeconds) }
          : undefined,
      );
    }
    logDiagError({
      scope: 'api/admin/login',
      event: 'login_rejected',
      status: auth.status,
      message: auth.message,
      durationMs: Date.now() - startedAt,
      meta: { email: cleanEmail, workerConfigured: false },
    });
    if (!isTempDevLoginEnabled() && isTempDevSandboxIdentifier(cleanIdentifier)) {
      return jsonResponse(403, {
        ok: false,
        code: 'DEV_SANDBOX_DISABLED',
        message:
          'Akun uji sementara tidak aktif pada mode produksi Vercel. Tambahkan Environment Variable ENABLE_DEV_SANDBOX=true lalu redeploy, atau masuk menggunakan akun resmi Cloudflare D1.',
      });
    }
    return jsonResponse(auth.status, {
      ok: false,
      code: 'INVALID_CREDENTIALS',
      message: auth.message,
    });
  }

  const { signedCookieHeader, clientToken, session } = createSessionForUser(
    auth.user,
    request,
  );
  return jsonResponse(
    200,
    {
      ok: true,
      user: session.user,
      sessionToken: clientToken,
      workerLinked: false,
      redirectTo: resolvePostLoginRedirectForRequest({
        role: session.user.role,
        rawTarget,
        requestUrl: request.url,
        forwardedHost,
      }),
    },
    { 'Set-Cookie': signedCookieHeader },
  );
}
