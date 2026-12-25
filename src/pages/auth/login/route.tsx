import { redirect } from 'react-router';
import type { Route } from './+types/route';
import { getPublicSiteUrl } from '@/config/env.server';
import { getAllowedEcosystemHostnames } from '@/lib/keamanan/admin-host';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  parseAuthPortalMode,
  resolvePostLoginRedirectForRequest,
  sanitizeAdminLoginTarget,
} from '@/lib/keamanan/admin-route-guard';
import {
  needsBootstrapAdmin,
  verifyAdminSessionFromRequest,
} from '@/services/admin-auth';
import { AdminLoginView } from '@/pages/admin/dashboard/components/admin-login-view';

export function meta({ loaderData }: Route.MetaArgs) {
  return adminNoIndexMeta('Masuk', {
    description: 'Halaman masuk ekosistem Geo Mitra Sales.',
    siteUrl: loaderData?.siteUrl,
    pathname: '/auth',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

const UNSAFE_LOGIN_QUERY_PARAMS = new Set([
  'identifier',
  'email',
  'password',
  'kata_sandi',
  'pwd',
  'token',
  'sessionToken',
  'username',
  '_data',
  '_routes',
  'bypass',
]);

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const authMode = parseAuthPortalMode(
    url.searchParams.get('role') ?? url.searchParams.get('auth'),
  );
  const rawTarget = url.searchParams.get('target');
  const safeTarget = sanitizeAdminLoginTarget(rawTarget);

  const hasUnsafeParam = Array.from(url.searchParams.keys()).some((k) =>
    UNSAFE_LOGIN_QUERY_PARAMS.has(k),
  );
  const hasEncodedAtInTarget = Boolean(rawTarget && /%40/i.test(rawTarget));
  if (hasUnsafeParam || hasEncodedAtInTarget || (rawTarget && !safeTarget)) {
    const cleanParams = new URLSearchParams();
    if (authMode === 'sales') cleanParams.set('role', 'sales');
    else if (authMode === 'admin') cleanParams.set('role', 'admin');
    else if (authMode === 'developer') cleanParams.set('role', 'dev');
    if (safeTarget) cleanParams.set('target', safeTarget);
    const qs = cleanParams.toString();
    throw redirect(qs ? `/auth?${qs}` : '/auth', {
      headers: adminNoIndexHeaders(),
    });
  }

  const session = verifyAdminSessionFromRequest(request);

  if (session) {
    throw redirect(
      resolvePostLoginRedirectForRequest({
        role: session.user.role,
        rawTarget:
          safeTarget ??
          (authMode === 'developer' && session.user.role === 'developer'
            ? '/developer'
            : authMode === 'sales' && session.user.role === 'sales'
              ? '/sales'
              : authMode === 'admin' &&
                  session.user.role !== 'sales' &&
                  session.user.role !== 'developer'
                ? '/admin'
                : null),
        requestUrl: request.url,
        forwardedHost: request.headers.get('x-forwarded-host'),
      }),
      {
        headers: adminNoIndexHeaders(),
      },
    );
  }

  return {
    authMode,
    siteUrl: getPublicSiteUrl(request.url),
    safeTarget,
    needsBootstrap: needsBootstrapAdmin(),
    allowedRedirectHosts: getAllowedEcosystemHostnames(),
  };
}

export default function UnifiedLoginRoute({
  loaderData,
}: Route.ComponentProps) {
  return (
    <AdminLoginView
      authMode={loaderData.authMode}
      safeTarget={loaderData.safeTarget}
      needsBootstrap={loaderData.needsBootstrap}
      allowedRedirectHosts={loaderData.allowedRedirectHosts}
    />
  );
}
