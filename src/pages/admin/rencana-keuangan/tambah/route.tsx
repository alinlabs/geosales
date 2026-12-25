import { redirect } from 'react-router';
import {
  adminNoIndexHeaders,
  stripInternalRouteArtifacts,
} from '@/lib/keamanan/admin-route-guard';

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: { request: Request }) {
  const url = new URL(request.url);
  const clean = stripInternalRouteArtifacts(
    '/admin/keuangan/tambah',
    url.searchParams,
  );
  return redirect(`${clean.pathname}${clean.search}`, {
    headers: adminNoIndexHeaders(),
  });
}

export default function AdminRencanaKeuanganTambahRedirect() {
  return null;
}
