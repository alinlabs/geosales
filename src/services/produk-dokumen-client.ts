import { useEffect } from 'react';
import { DEFAULT_ENTERPRISE_PRODUK_CATALOG } from '@/data/default-enterprise-catalog';
import type { ProdukCatalogItem } from '@/types/blueprint';

export type ProdukDokumenSyncTopic = 'produk' | 'dokumen' | 'settings';

export async function fetchProdukCatalog(
  options?: { onlyActive?: boolean },
): Promise<{ ok: true; items: ProdukCatalogItem[] }> {
  const items = options?.onlyActive
    ? DEFAULT_ENTERPRISE_PRODUK_CATALOG.filter((p) => p.aktif)
    : DEFAULT_ENTERPRISE_PRODUK_CATALOG;
  return { ok: true, items: items.map((p) => ({ ...p })) };
}

export function useProdukDokumenSyncSubscription(
  _topics: readonly ProdukDokumenSyncTopic[],
  _onChange: () => void,
): void {
  useEffect(() => {
    // Sinkronisasi lokal katalog produk siap digunakan tanpa endpoint eksternal
  }, []);
}
