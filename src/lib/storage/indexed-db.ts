export const PORTAL_DB_NAME = 'gmg-portal-local-db';
export const PORTAL_DB_VERSION = 4;

export const PORTAL_STORES = {
  milestones: 'milestones',
  financeEntries: 'finance_entries',
  budgetPlans: 'budget_plans',
  catatanUmum: 'catatan_umum',
  dokumenFiling: 'dokumen_filing',
  dokumenBinaries: 'dokumen_binaries',
  legalChecklist: 'legal_checklist',
  pelanggan: 'pelanggan',
  geomarketingPins: 'geomarketing_pins',
  principals: 'principals',
  meta: 'meta',
} as const;

export type PortalStoreName = (typeof PORTAL_STORES)[keyof typeof PORTAL_STORES];

export interface LocalBinaryRecord {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: ArrayBuffer;
  createdAtIso: string;
}

export interface PortalMetaRecord<T = unknown> {
  key: string;
  value: T;
  updatedAtIso: string;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function openPortalDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(PORTAL_DB_NAME, PORTAL_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PORTAL_STORES.milestones)) {
          db.createObjectStore(PORTAL_STORES.milestones, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.financeEntries)) {
          db.createObjectStore(PORTAL_STORES.financeEntries, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.budgetPlans)) {
          db.createObjectStore(PORTAL_STORES.budgetPlans, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.catatanUmum)) {
          db.createObjectStore(PORTAL_STORES.catatanUmum, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.dokumenFiling)) {
          db.createObjectStore(PORTAL_STORES.dokumenFiling, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.dokumenBinaries)) {
          db.createObjectStore(PORTAL_STORES.dokumenBinaries, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.legalChecklist)) {
          db.createObjectStore(PORTAL_STORES.legalChecklist, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.pelanggan)) {
          db.createObjectStore(PORTAL_STORES.pelanggan, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.geomarketingPins)) {
          db.createObjectStore(PORTAL_STORES.geomarketingPins, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.principals)) {
          db.createObjectStore(PORTAL_STORES.principals, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PORTAL_STORES.meta)) {
          db.createObjectStore(PORTAL_STORES.meta, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbGetAll<T>(storeName: PortalStoreName): Promise<T[]> {
  const db = await openPortalDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbGetByKey<T>(
  storeName: PortalStoreName,
  key: IDBValidKey,
): Promise<T | null> {
  const db = await openPortalDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbPut<T>(
  storeName: PortalStoreName,
  value: T,
): Promise<boolean> {
  const db = await openPortalDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbPutMany<T>(
  storeName: PortalStoreName,
  values: readonly T[],
): Promise<boolean> {
  const db = await openPortalDb();
  if (!db) return false;
  if (values.length === 0) return true;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const item of values) {
        store.put(item);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbDelete(
  storeName: PortalStoreName,
  key: IDBValidKey,
): Promise<boolean> {
  const db = await openPortalDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbClear(storeName: PortalStoreName): Promise<boolean> {
  const db = await openPortalDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbGetMeta<T>(key: string): Promise<T | null> {
  const rec = await idbGetByKey<PortalMetaRecord<T>>(PORTAL_STORES.meta, key);
  return rec ? rec.value : null;
}

export async function idbSetMeta<T>(key: string, value: T): Promise<boolean> {
  return idbPut<PortalMetaRecord<T>>(PORTAL_STORES.meta, {
    key,
    value,
    updatedAtIso: new Date().toISOString(),
  });
}
