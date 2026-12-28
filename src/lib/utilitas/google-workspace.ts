import type { DokumenFilingTipe } from '@/types/blueprint';

const GOOGLE_SCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

const GOOGLE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

export function validateGoogleAppsScriptUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    if (!GOOGLE_SCRIPT_HOSTS.has(parsed.hostname.toLowerCase())) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function normalizeAccountGasUrl(
  raw: unknown,
): { ok: true; gasUrl: string } | { ok: false; message: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, gasUrl: '' };
  }
  if (typeof raw !== 'string') {
    return {
      ok: false,
      message: 'Format URL GAS tidak valid.',
    };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, gasUrl: '' };
  }
  const validated = validateGoogleAppsScriptUrl(trimmed);
  if (!validated) {
    return {
      ok: false,
      message:
        'URL GAS wajib menggunakan https:// dari domain script.google.com atau script.googleusercontent.com.',
    };
  }
  return { ok: true, gasUrl: validated };
}

export function extractGoogleFileId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'docs.google.com' && host !== 'drive.google.com') return null;

    const docMatch = /^\/document\/d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/.exec(
      parsed.pathname,
    );
    if (docMatch?.[1]) return docMatch[1];

    const sheetMatch =
      /^\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/.exec(
        parsed.pathname,
      );
    if (sheetMatch?.[1]) return sheetMatch[1];

    const driveMatch = /^\/file\/d\/([a-zA-Z0-9_-]{10,120})(?:\/|$)/.exec(
      parsed.pathname,
    );
    if (driveMatch?.[1]) return driveMatch[1];

    const idParam = parsed.searchParams.get('id');
    if (idParam && GOOGLE_FILE_ID_RE.test(idParam)) return idParam;

    return null;
  } catch {
    return null;
  }
}

export function buildGoogleEmbedUrl(
  fileId: string,
  kind: DokumenFilingTipe,
): string {
  if (!GOOGLE_FILE_ID_RE.test(fileId)) return '';
  if (kind === 'docs') {
    return `https://docs.google.com/document/d/${fileId}/edit`;
  }
  if (kind === 'sheets') {
    return `https://docs.google.com/spreadsheets/d/${fileId}/edit`;
  }
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

export function buildGooglePreviewUrl(
  fileId: string,
  kind: DokumenFilingTipe,
): string {
  if (!GOOGLE_FILE_ID_RE.test(fileId)) return '';
  if (kind === 'docs') {
    return `https://docs.google.com/document/d/${fileId}/preview`;
  }
  if (kind === 'sheets') {
    return `https://docs.google.com/spreadsheets/d/${fileId}/preview`;
  }
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

export function buildGoogleViewUrl(
  fileId: string,
  kind: DokumenFilingTipe,
): string {
  if (!GOOGLE_FILE_ID_RE.test(fileId)) return '';
  if (kind === 'docs') {
    return `https://docs.google.com/document/d/${fileId}/edit`;
  }
  if (kind === 'sheets') {
    return `https://docs.google.com/spreadsheets/d/${fileId}/edit`;
  }
  return `https://drive.google.com/file/d/${fileId}/view`;
}

export function buildGoogleThumbnailUrl(fileId: string, size = 600): string {
  if (!GOOGLE_FILE_ID_RE.test(fileId)) return '';
  const safeSize = Math.max(120, Math.min(1600, Math.round(size)));
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${safeSize}`;
}

export function validateGoogleWorkspaceEmbedUrl(
  raw: unknown,
  expectedKind?: 'docs' | 'sheets',
):
  | {
      ok: true;
      fileId: string;
      url: string;
      embedUrl: string;
      kind: 'docs' | 'sheets';
    }
  | { ok: false; message: string } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, message: 'Masukkan tautan Google Docs atau Sheets.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return {
      ok: false,
      message: 'Format tautan tidak valid. Gunakan tautan https://docs.google.com/...',
    };
  }

  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname.toLowerCase() !== 'docs.google.com'
  ) {
    return {
      ok: false,
      message: 'Tautan harus berasal dari https://docs.google.com/.',
    };
  }

  let detectedKind: 'docs' | 'sheets' | null = null;
  if (parsed.pathname.startsWith('/document/d/')) detectedKind = 'docs';
  if (parsed.pathname.startsWith('/spreadsheets/d/')) detectedKind = 'sheets';

  if (!detectedKind) {
    return {
      ok: false,
      message: 'Gunakan tautan dokumen (/document/d/...) atau spreadsheet (/spreadsheets/d/...).',
    };
  }

  if (expectedKind && detectedKind !== expectedKind) {
    return {
      ok: false,
      message:
        expectedKind === 'docs'
          ? 'Tautan yang dimasukkan bukan Google Docs (/document/d/...).'
          : 'Tautan yang dimasukkan bukan Google Sheets (/spreadsheets/d/...).',
    };
  }

  const fileId = extractGoogleFileId(parsed.toString());
  if (!fileId) {
    return {
      ok: false,
      message: 'ID dokumen Google tidak ditemukan pada tautan tersebut.',
    };
  }

  return {
    ok: true,
    fileId,
    url: buildGoogleViewUrl(fileId, detectedKind),
    embedUrl: buildGoogleEmbedUrl(fileId, detectedKind),
    kind: detectedKind,
  };
}

export function getDokumenTipeLabel(tipe?: DokumenFilingTipe): string {
  if (tipe === 'docs') return 'Google Docs';
  if (tipe === 'sheets') return 'Google Sheets';
  return 'File';
}

export function createDefaultSheetData(rows = 12, cols = 6): string[][] {
  return Array.from({ length: Math.max(1, rows) }, () =>
    Array.from({ length: Math.max(1, cols) }, () => ''),
  );
}

export function normalizeSheetData(
  raw: unknown,
  minRows = 12,
  minCols = 6,
): string[][] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return createDefaultSheetData(minRows, minCols);
  }
  let maxCols = minCols;
  for (const row of raw) {
    if (Array.isArray(row) && row.length > maxCols) {
      maxCols = row.length;
    }
  }
  const totalRows = Math.max(minRows, raw.length);
  return Array.from({ length: totalRows }, (_, rIdx) => {
    const sourceRow = Array.isArray(raw[rIdx]) ? (raw[rIdx] as unknown[]) : [];
    return Array.from({ length: maxCols }, (_, cIdx) => {
      const cell = sourceRow[cIdx];
      return typeof cell === 'string'
        ? cell
        : cell === null || cell === undefined
          ? ''
          : String(cell);
    });
  });
}

export function getSheetColumnLabel(index: number): string {
  let num = index;
  let label = '';
  while (num >= 0) {
    label = String.fromCharCode((num % 26) + 65) + label;
    num = Math.floor(num / 26) - 1;
  }
  return label;
}

export function sheetDataToCsv(rows: readonly (readonly string[])[]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const text = cell ?? '';
          if (/[",\n\r]/.test(text)) {
            return `"${text.replace(/"/g, '""')}"`;
          }
          return text;
        })
        .join(','),
    )
    .join('\r\n');
}
