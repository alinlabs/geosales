import type { Route } from './+types/route';
import {
  adminNoIndexHeaders,
  adminNoIndexMeta,
  requireAdminLoader,
} from '@/lib/keamanan/admin-route-guard';
import {
  getDokumenSettingsForSession,
  listDokumenPenawaranForSession,
  listProdukForSession,
} from '@/services/produk-dokumen-db.server';
import { DokumenStudioView } from './components/dokumen-studio-view';

export function meta() {
  return adminNoIndexMeta('Dokumen — Proposal, Surat & Berita Acara');
}

export function headers() {
  return adminNoIndexHeaders();
}

export async function loader({ request }: Route.LoaderArgs) {
  const session = requireAdminLoader(request, 'pricing:submit');
  const settingsRes = getDokumenSettingsForSession(session);
  const docsRes = listDokumenPenawaranForSession(session);
  const prodRes = listProdukForSession(session, { onlyActive: true });

  return {
    user: session.user,
    initialSettings: settingsRes.ok ? settingsRes.settings : undefined,
    initialSettingsUpdatedByNama: settingsRes.ok
      ? settingsRes.updatedByNama
      : null,
    initialSettingsUpdatedAtIso: settingsRes.ok
      ? settingsRes.updatedAtIso
      : null,
    initialDocuments: docsRes.ok ? docsRes.items : [],
    initialProducts: prodRes.ok ? prodRes.items : [],
  };
}

export default function AdminDokumenPage({
  loaderData,
}: Route.ComponentProps) {
  return (
    <DokumenStudioView
      user={loaderData.user}
      mode="admin"
      initialSettings={loaderData.initialSettings}
      initialSettingsUpdatedByNama={loaderData.initialSettingsUpdatedByNama}
      initialSettingsUpdatedAtIso={loaderData.initialSettingsUpdatedAtIso}
      initialDocuments={loaderData.initialDocuments}
      initialProducts={loaderData.initialProducts}
    />
  );
}
