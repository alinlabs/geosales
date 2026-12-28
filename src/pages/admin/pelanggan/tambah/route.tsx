import { redirect } from 'react-router';
import type { Route } from './+types/route';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';

export function meta() {
  return adminNoIndexMeta('Mengalihkan ke Tambah Klien...');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  requireAdminLoader(request, 'operations:read');
  return redirect('/admin/database/klien/tambah', {
    headers: adminNoIndexHeaders(),
  });
}

export default function AdminPelangganTambahRedirectPage() {
  return null;
}
