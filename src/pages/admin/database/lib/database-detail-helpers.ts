import type {
  EntityHistoryNote,
  SentDocumentKategori,
  SentDocumentRecord,
} from '@/types/blueprint';

export const SENT_DOCUMENT_CATEGORIES: readonly SentDocumentKategori[] = [
  'Penawaran',
  'MOU / Kontrak',
  'Purchase Order',
  'Invoice / Tagihan',
  'Katalog / Brosur',
  'Lainnya',
] as const;

export const MAX_SENT_FILE_BYTES = 15 * 1024 * 1024;

export function generateDatabaseItemId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeExternalDocumentUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeSafeWebsiteUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || /\s/.test(trimmed)) return '';
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  return sanitizeExternalDocumentUrl(candidate);
}

export function formatWebsiteDomain(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const safeUrl = sanitizeSafeWebsiteUrl(trimmed);
  if (safeUrl) {
    try {
      return new URL(safeUrl).hostname.replace(/^www\./i, '');
    } catch {
      // fallback to regex stripping
    }
  }
  return (
    trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split(/[/?#]/)[0] || trimmed
  );
}

export function formatDocumentByteSize(bytes: number | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sortSentDocumentsLatestFirst(
  docs: readonly SentDocumentRecord[] | undefined,
): SentDocumentRecord[] {
  if (!Array.isArray(docs)) return [];
  return [...docs].sort((a, b) => {
    const byDate = (b.tanggalKirim || '').localeCompare(a.tanggalKirim || '');
    if (byDate !== 0) return byDate;
    return (b.createdAtIso || '').localeCompare(a.createdAtIso || '');
  });
}

export function createSentDocumentRecord(input: {
  namaBerkas: string;
  kategoriDokumen: SentDocumentKategori;
  tanggalKirim: string;
  catatan?: string;
  tautanEksternal?: string;
  mediaId?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  dikirimOlehNama: string;
  nowIso?: string;
}):
  | { ok: true; record: SentDocumentRecord }
  | { ok: false; message: string } {
  const namaBerkas = input.namaBerkas.trim();
  if (namaBerkas.length < 2) {
    return {
      ok: false,
      message: 'Nama berkas wajib diisi minimal 2 karakter.',
    };
  }

  const rawUrl = (input.tautanEksternal ?? '').trim();
  let safeUrl = '';
  if (rawUrl) {
    safeUrl = sanitizeExternalDocumentUrl(rawUrl);
    if (!safeUrl) {
      return {
        ok: false,
        message: 'Tautan berkas harus diawali dengan https:// atau http://.',
      };
    }
  }

  const nowIso = input.nowIso ?? new Date().toISOString();
  const tanggalKirim = (input.tanggalKirim ?? '').trim() || nowIso.slice(0, 10);

  return {
    ok: true,
    record: {
      id: generateDatabaseItemId('doc_sent'),
      namaBerkas,
      kategoriDokumen: SENT_DOCUMENT_CATEGORIES.includes(input.kategoriDokumen)
        ? input.kategoriDokumen
        : 'Lainnya',
      tanggalKirim,
      catatan: (input.catatan ?? '').trim(),
      ...(safeUrl ? { tautanEksternal: safeUrl } : {}),
      ...(input.mediaId ? { mediaId: input.mediaId } : {}),
      ...(input.fileName ? { fileName: input.fileName } : {}),
      ...(input.mimeType ? { mimeType: input.mimeType } : {}),
      ...(typeof input.sizeBytes === 'number' && input.sizeBytes > 0
        ? { sizeBytes: input.sizeBytes }
        : {}),
      dikirimOlehNama: input.dikirimOlehNama.trim() || 'Tim Internal',
      createdAtIso: nowIso,
    },
  };
}

export function createEntityHistoryNote(input: {
  judul: string;
  detail: string;
  kategori: string;
  olehNama: string;
  nowIso?: string;
}):
  | { ok: true; note: EntityHistoryNote }
  | { ok: false; message: string } {
  const judul = input.judul.trim();
  const detail = input.detail.trim();
  if (judul.length < 3) {
    return {
      ok: false,
      message: 'Judul aktivitas wajib diisi minimal 3 karakter.',
    };
  }
  if (detail.length < 5) {
    return {
      ok: false,
      message: 'Keterangan aktivitas wajib diisi minimal 5 karakter.',
    };
  }
  return {
    ok: true,
    note: {
      id: generateDatabaseItemId('hist'),
      judul,
      detail,
      kategori: input.kategori.trim() || 'Catatan Aktivitas',
      olehNama: input.olehNama.trim() || 'Tim Internal',
      createdAtIso: input.nowIso ?? new Date().toISOString(),
    },
  };
}
