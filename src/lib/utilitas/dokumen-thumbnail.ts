import { buildGoogleThumbnailUrl } from '@/lib/utilitas/google-workspace';
import {
  isImageDocument,
  sanitizeGoogleThumbnailUrl,
} from '@/lib/utilitas/dokumen-view';
import type { DokumenFilingRecord } from '@/types/blueprint';

const SAFE_IMAGE_DATA_URL_RE =
  /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/;
const GOOGLE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

export const MAX_THUMBNAIL_DATA_URL_LENGTH = 3_500_000;

export type ThumbnailPreviewPayload =
  | { kind: 'image'; dataUrl: string }
  | { kind: 'sheet'; rows: string[][] }
  | { kind: 'text'; text: string }
  | { kind: 'none' };

export function buildGoogleLh3ThumbnailUrl(fileId: string, size = 600): string {
  if (!GOOGLE_FILE_ID_RE.test(fileId)) return '';
  const safeSize = Math.max(120, Math.min(1600, Math.round(size)));
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w${safeSize}`;
}

export function buildThumbnailCandidateUrls(
  doc: Pick<DokumenFilingRecord, 'googleFileId' | 'thumbnailUrl'>,
  size = 600,
): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const add = (url: string | null | undefined) => {
    if (!url) return;
    const safe = sanitizeGoogleThumbnailUrl(url);
    if (!safe || seen.has(safe)) return;
    seen.add(safe);
    candidates.push(safe);
  };

  if (doc.googleFileId && GOOGLE_FILE_ID_RE.test(doc.googleFileId)) {
    add(buildGoogleThumbnailUrl(doc.googleFileId, size));
    add(buildGoogleLh3ThumbnailUrl(doc.googleFileId, size));
  }
  add(doc.thumbnailUrl);

  return candidates;
}

export function isSafeThumbnailDataUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_THUMBNAIL_DATA_URL_LENGTH) return false;
  return SAFE_IMAGE_DATA_URL_RE.test(trimmed);
}

export function isValidLoadedThumbnailDimensions(
  naturalWidth: number,
  naturalHeight: number,
): boolean {
  if (!Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight)) {
    return false;
  }
  return naturalWidth >= 16 && naturalHeight >= 16;
}

export function normalizeThumbnailPreviewRows(
  raw: unknown,
  maxRows = 8,
  maxCols = 5,
): string[][] {
  if (!Array.isArray(raw)) return [];
  const rows: string[][] = [];
  for (let r = 0; r < raw.length && rows.length < maxRows; r++) {
    const srcRow = raw[r];
    if (!Array.isArray(srcRow)) continue;
    const row: string[] = [];
    let hasValue = false;
    for (let c = 0; c < maxCols; c++) {
      const cell = srcRow[c];
      const text =
        cell === null || cell === undefined
          ? ''
          : String(cell).replace(/\s+/g, ' ').trim().slice(0, 80);
      if (text) hasValue = true;
      row.push(text);
    }
    if (hasValue || rows.length > 0) {
      rows.push(row);
    }
  }
  // Pangkas baris kosong di bagian akhir
  while (rows.length > 0 && rows[rows.length - 1]!.every((c) => !c)) {
    rows.pop();
  }
  // Pangkas kolom kosong di sebelah kanan agar tampilan grid padat terbaca
  let usedCols = 0;
  for (const row of rows) {
    for (let c = row.length - 1; c >= 0; c--) {
      if (row[c]) {
        usedCols = Math.max(usedCols, c + 1);
        break;
      }
    }
  }
  if (usedCols === 0) return [];
  return rows.map((row) => row.slice(0, usedCols));
}

export function normalizeThumbnailPreviewText(
  raw: unknown,
  maxChars = 480,
): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, maxChars);
}

export function parseCsvPreviewRows(
  rawText: string,
  maxRows = 8,
  maxCols = 5,
): string[][] {
  if (!rawText || typeof rawText !== 'string') return [];
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .slice(0, maxRows);

  const parsed = lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if ((ch === ',' || ch === ';') && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });

  return normalizeThumbnailPreviewRows(parsed, maxRows, maxCols);
}

export function shouldUseTopCropForThumbnail(
  doc: Pick<DokumenFilingRecord, 'mimeType' | 'namaFile' | 'judul' | 'tipe'>,
): boolean {
  return !isImageDocument(doc);
}

export function extractLocalContentPreview(
  doc: Pick<DokumenFilingRecord, 'tipe' | 'kontenDocs' | 'kontenSheet'>,
): ThumbnailPreviewPayload {
  if (doc.tipe === 'sheets' && doc.kontenSheet) {
    const rows = normalizeThumbnailPreviewRows(doc.kontenSheet, 8, 5);
    if (rows.length > 0) return { kind: 'sheet', rows };
  }
  if (doc.tipe === 'docs' && doc.kontenDocs) {
    const text = normalizeThumbnailPreviewText(doc.kontenDocs, 480);
    if (text) return { kind: 'text', text };
  }
  return { kind: 'none' };
}
