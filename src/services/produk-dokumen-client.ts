import { useEffect } from 'react';
import type { ProdukCatalogItem } from '@/types/blueprint';

export type ProdukDokumenSyncTopic = 'produk' | 'dokumen' | 'settings';

export async function fetchProdukCatalog(
  _options?: { onlyActive?: boolean },
): Promise<{ ok: true; items: ProdukCatalogItem[] }> {
  return { ok: true, items: [] };
}

export function useProdukDokumenSyncSubscription(
  _topics: readonly ProdukDokumenSyncTopic[],
  _onChange: () => void,
): void {
  useEffect(() => {
    // No-op until remote catalog sync endpoint is configured
  }, []);
}
