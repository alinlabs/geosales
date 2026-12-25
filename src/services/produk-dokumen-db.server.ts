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
    updatedByNama: null,
    updatedAtIso: null,
  };
}

export function listDokumenPenawaranForSession(_session: VerifiedAdminSession): {
  ok: true;
  items: DokumenPenawaranRecord[];
} {
  return {
    ok: true,
    items: [],
  };
}

export function listProdukForSession(
  _session: VerifiedAdminSession,
  _options?: { onlyActive?: boolean },
): {
  ok: true;
  items: ProdukCatalogItem[];
} {
  return {
    ok: true,
    items: [],
  };
}
