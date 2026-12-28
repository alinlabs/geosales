import type { Route } from './+types/not-found.route';
import { evaluateAdminHostRequest } from '@/lib/keamanan/admin-host';
import { adminNoIndexHeaders, adminNoIndexMeta } from '@/lib/keamanan/admin-route-guard';
import { formatRouteErrorDisplay } from '@/lib/utilitas/error-boundary';
import { ErrorPage } from './error-page';

export function meta() {
  return adminNoIndexMeta('Halaman Tidak Ditemukan (404)', {
    description:
      'Halaman atau alamat yang diminta tidak ditemukan atau tidak tersedia pada portal Geo Mitra Sales.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const blockedPath = request.headers.get('x-gmg-blocked-path')?.trim();
  const forwardedHost = request.headers.get('x-forwarded-host');
  const rawHost =
    request.headers.get('x-gmg-blocked-host')?.trim() ||
    (forwardedHost ? forwardedHost.split(',')[0]?.trim() : '') ||
    request.headers.get('host') ||
    url.hostname;

  const requestedPath = blockedPath || `${url.pathname}${url.search}`;
  const hostEval = evaluateAdminHostRequest({
    hostname: rawHost,
    pathname: blockedPath || url.pathname,
    search: url.search,
  });

  const message = blockedPath
    ? `Rute "${blockedPath}" tidak dibuka pada domain ${rawHost}. Silakan buka melalui subdomain portal yang sesuai.`
    : `Alamat "${requestedPath}" tidak ditemukan atau belum tersedia pada ${rawHost}.`;

  throw new Response(
    JSON.stringify({
      message,
      requestedPath,
      hostname: rawHost,
    }),
    {
      status: 404,
      statusText: 'Not Found',
      headers: adminNoIndexHeaders({
        'Content-Type': 'application/json; charset=utf-8',
      }),
    },
  );
  // Unreachable return satisfies Route.ComponentProps type inference if ever rendered
  return {
    requestedPath,
    hostname: rawHost,
    hostRole: hostEval.hostRole,
  };
}

export default function NotFoundRoute({ loaderData }: Route.ComponentProps) {
  const formatted = formatRouteErrorDisplay({
    isRouteError: true,
    status: 404,
    statusText: 'Not Found',
    data: {
      message: `Alamat "${loaderData.requestedPath}" tidak ditemukan pada ${loaderData.hostname}.`,
      requestedPath: loaderData.requestedPath,
      hostname: loaderData.hostname,
    },
    pathname: loaderData.requestedPath,
    hostname: loaderData.hostname,
  });

  return (
    <ErrorPage
      formatted={formatted}
      requestedPath={loaderData.requestedPath}
      hostname={loaderData.hostname}
      hostRole={loaderData.hostRole}
    />
  );
}
