import type { Route } from './+types/error.route';
import { evaluateAdminHostRequest } from '@/lib/keamanan/admin-host';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
} from '@/lib/keamanan/admin-route-guard';
import {
  formatRouteErrorDisplay,
  sanitizeRouteErrorMessage,
} from '@/lib/utilitas/error-boundary';
import { ErrorPage } from './error-page';

const ALLOWED_STATUS_CODES = new Set([400, 401, 403, 404, 500, 502, 503, 504]);

function sanitizeErrorTargetPath(raw: string | null): string {
  const clean = (raw ?? '').trim();
  if (!clean || !clean.startsWith('/') || clean.startsWith('//')) {
    return '/error';
  }
  return clean.slice(0, 200);
}

export function meta() {
  return adminNoIndexMeta('Informasi Gangguan Halaman', {
    description:
      'Halaman informasi gangguan atau kesalahan sistem pada ekosistem Geo Mitra Sales.',
  });
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get('x-forwarded-host');
  const rawHost =
    (forwardedHost ? forwardedHost.split(',')[0]?.trim() : '') ||
    request.headers.get('host') ||
    url.hostname;

  const rawCode = Number(url.searchParams.get('code') ?? '');
  const status = ALLOWED_STATUS_CODES.has(rawCode) ? rawCode : null;
  const requestedPath = sanitizeErrorTargetPath(url.searchParams.get('path'));
  const customMessage = sanitizeRouteErrorMessage(
    url.searchParams.get('message'),
  );

  const hostEval = evaluateAdminHostRequest({
    hostname: rawHost,
    pathname: requestedPath,
    search: '',
  });

  return {
    status,
    requestedPath,
    customMessage,
    hostname: rawHost,
    hostRole: hostEval.hostRole,
  };
}

export default function DedicatedErrorRoute({
  loaderData,
}: Route.ComponentProps) {
  const formatted = formatRouteErrorDisplay({
    isRouteError: loaderData.status !== null,
    status: loaderData.status ?? undefined,
    data: loaderData.customMessage || undefined,
    errorMessage:
      loaderData.status === null
        ? loaderData.customMessage ||
          'Terjadi gangguan saat memproses permintaan halaman sebelumnya.'
        : undefined,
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
