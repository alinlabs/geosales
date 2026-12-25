import { redirect } from 'react-router';
import type { Route } from './+types/route';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';

export function meta() {
  return adminNoIndexMeta('Mengalihkan ke Database...');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  requireAdminLoader(request, 'operations:read');
  const url = new URL(request.url);
  const next = new URLSearchParams();
  next.set('tab', 'mitra');
  const principalId = url.searchParams.get('principal');
  if (principalId) next.set('principal', principalId);
  const detailTab = url.searchParams.get('tab');
  if (
    detailTab === 'produk' ||
    detailTab === 'riwayat' ||
    detailTab === 'info'
  ) {
    next.set('detailTab', detailTab);
  }
  return redirect(`/admin/database?${next.toString()}`, {
    headers: adminNoIndexHeaders(),
  });
}

export default function AdminPrincipalRedirectPage() {
  return null;
}
