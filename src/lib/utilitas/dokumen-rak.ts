import type { DokumenFilingDefaultKategori } from '@/types/blueprint';

export const DEFAULT_DOKUMEN_RAK_FOLDERS: readonly DokumenFilingDefaultKategori[] = [
  'Legalitas & Akta',
  'Pajak & PKP',
  'Keuangan & Bank',
  'Kontrak, PO & Invoice',
  'Operasional & SOP',
  'Umum',
];

export const MAX_RAK_FOLDER_LENGTH = 80;
export const MIN_RAK_FOLDER_LENGTH = 2;

export interface RakFolderOption {
  value: string;
  label: string;
}

export function sanitizeRakFolderName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_RAK_FOLDER_LENGTH);
}

export function normalizeRakFolderList(
  values: readonly unknown[],
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    const clean = sanitizeRakFolderName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }

  return result;
}

export function sortRakFolderNames(values: readonly string[]): string[] {
  return [...values].sort((a, b) =>
    a.localeCompare(b, 'id-ID', { sensitivity: 'base' }),
  );
}

export function mergeRakFolderLists(
  ...groups: readonly (readonly unknown[] | null | undefined)[]
): string[] {
  const merged: unknown[] = [];
  for (const group of groups) {
    if (!group) continue;
    for (const item of group) {
      merged.push(item);
    }
  }
  return normalizeRakFolderList(merged);
}

export function buildRakFolderOptions(params: {
  remoteFolders?: readonly string[] | null;
  remoteSynced?: boolean;
  hasRemoteRootFiles?: boolean;
  customFolders?: readonly string[];
  docCategories?: readonly string[];
  fallbackDefaults?: readonly string[];
}): RakFolderOption[] {
  const {
    remoteFolders,
    remoteSynced = false,
    hasRemoteRootFiles = false,
    customFolders = [],
    docCategories = [],
    fallbackDefaults = DEFAULT_DOKUMEN_RAK_FOLDERS,
  } = params;

  let names: string[];
  if (remoteSynced) {
    const remoteList = normalizeRakFolderList(remoteFolders ?? []);
    const rootUmum = hasRemoteRootFiles ? ['Umum'] : [];
    const merged = mergeRakFolderLists(
      remoteList,
      rootUmum,
      customFolders,
      docCategories,
    );
    names = merged.length > 0 ? sortRakFolderNames(merged) : ['Umum'];
  } else {
    const merged = mergeRakFolderLists(
      fallbackDefaults,
      customFolders,
      docCategories,
    );
    names = merged.length > 0 ? merged : ['Umum'];
  }

  return names.map((name) => ({ value: name, label: name }));
}

export function resolveDefaultRakFolder(
  options: readonly RakFolderOption[],
  preferred = 'Umum',
): string {
  const cleanPreferred = sanitizeRakFolderName(preferred).toLowerCase();
  if (cleanPreferred) {
    const exact = options.find(
      (opt) => opt.value.toLowerCase() === cleanPreferred,
    );
    if (exact) return exact.value;
  }
  return options[0]?.value ?? preferred;
}

export function ensureRakOptionIncluded(
  options: readonly RakFolderOption[],
  value: string,
): RakFolderOption[] {
  const clean = sanitizeRakFolderName(value);
  if (!clean) return [...options];
  const exists = options.some(
    (opt) => opt.value.toLowerCase() === clean.toLowerCase(),
  );
  if (exists) return [...options];
  return [{ value: clean, label: clean }, ...options];
}

export function extractUniqueCategoriesFromItems(
  items: readonly { category?: unknown; kategoriRak?: unknown }[],
): string[] {
  const collected: unknown[] = [];
  for (const item of items) {
    if (typeof item?.category === 'string') collected.push(item.category);
    if (typeof item?.kategoriRak === 'string') collected.push(item.kategoriRak);
  }
  return sortRakFolderNames(normalizeRakFolderList(collected));
}
