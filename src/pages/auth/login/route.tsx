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
    pathname: '/login',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const authMode = parseAuthPortalMode(
    url.searchParams.get('role') ?? url.searchParams.get('auth'),
  );
  const rawTarget = url.searchParams.get('target');
  const safeTarget = sanitizeAdminLoginTarget(rawTarget);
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
