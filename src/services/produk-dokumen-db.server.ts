import {
  DEFAULT_DOKUMEN_PENAWARAN_SAMPLES,
  DEFAULT_ENTERPRISE_PRODUK_CATALOG,
} from '@/data/default-enterprise-catalog';
import {
  createDefaultDocumentSettings,
  type DocumentGlobalSettings,
} from '@/pages/admin/penawaran/lib/document-settings';
import type { VerifiedAdminSession } from '@/services/admin-auth';
import type {
  DokumenPenawaranRecord,
  ProdukCatalogItem,
} from '@/types/blueprint';

export function getDokumenSettingsForSession(_session: VerifiedAdminSession): {
  ok: true;
  settings: DocumentGlobalSettings;
  updatedByNama: string | null;
  updatedAtIso: string | null;
} {
  return {
    ok: true,
    settings: createDefaultDocumentSettings(),
    updatedByNama: 'Harry Manaek Gultom',
    updatedAtIso: '2026-12-24T08:00:00.000Z',
  };
}

export function listDokumenPenawaranForSession(session: VerifiedAdminSession): {
  ok: true;
  items: DokumenPenawaranRecord[];
} {
  const isSalesOnly = session.user.role === 'sales';
  const items = isSalesOnly
    ? DEFAULT_DOKUMEN_PENAWARAN_SAMPLES.filter(
        (d) =>
          d.dibuatOlehId === session.user.id ||
          d.dibuatOlehId === 'usr-temp-dev-sales',
      )
    : DEFAULT_DOKUMEN_PENAWARAN_SAMPLES;
  return {
    ok: true,
    items: items.map((item) => ({ ...item })),
  };
}

export function listProdukForSession(
  _session: VerifiedAdminSession,
  options?: { onlyActive?: boolean },
): {
  ok: true;
  items: ProdukCatalogItem[];
} {
  const filtered = options?.onlyActive
    ? DEFAULT_ENTERPRISE_PRODUK_CATALOG.filter((item) => item.aktif)
    : DEFAULT_ENTERPRISE_PRODUK_CATALOG;
  return {
    ok: true,
    items: filtered.map((item) => ({ ...item })),
  };
}
