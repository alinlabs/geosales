/**
 * Utilitas bersama ekspor & impor spreadsheet (CSV, TSV, dan Excel .xlsx)
 * PT Galaksi Mitra Gemilang (GMG)
 *
 * Fitur utama:
 * - Deteksi otomatis pemisah CSV (koma ',', titik koma ';' Excel Indonesia, tab '\t')
 * - Penghapusan UTF-8 BOM & baris instruksi Excel `sep=;` / `sep=,`
 * - Perlindungan formula injection tanpa merusak angka negatif (mis. koordinat -6.2088)
 * - Pembuatan workbook .xlsx multi-sheet melalui `./spreadsheet-excel.ts`
 */

import { addStyledWorksheet, loadExcelJs } from './spreadsheet-excel.ts';

export type CsvDelimiter = ',' | ';' | '\t';

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const LEGACY_XLS_ERROR_MESSAGE =
  'Format Excel lama (.xls) belum didukung langsung. Buka berkas di Microsoft Excel atau Google Sheets lalu simpan ulang sebagai .xlsx atau .csv.';

const PLAIN_NUMBER_RE = /^-?\d+(?:[.,]\d+)?$/;

/**
 * Mencegah eksekusi rumus berbahaya di Excel/Spreadsheet (formula injection)
 * tanpa mengubah angka negatif valid seperti `-6.2088` atau `-150000`.
 */
export function sanitizeSpreadsheetFormulaText(raw: string): string {
  if (!raw) return '';
  if (/^[=+@\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  if (raw.startsWith('-') && !PLAIN_NUMBER_RE.test(raw.trim())) {
    return `'${raw}`;
  }
  return raw;
}

export function escapeDelimitedCell(
  raw: unknown,
  delimiter: CsvDelimiter = ',',
  options?: { preserveNewlines?: boolean; protectFormulas?: boolean },
): string {
  const preserveNewlines = options?.preserveNewlines ?? false;
  const protectFormulas = options?.protectFormulas ?? true;

  let text = raw === null || raw === undefined ? '' : String(raw);
  if (!preserveNewlines) {
    text = text.replace(/\r?\n/g, ' ');
  }
  if (protectFormulas) {
    text = sanitizeSpreadsheetFormulaText(text);
  }
  const needsQuotes =
    text.includes(delimiter) ||
    text.includes('"') ||
    text.includes('\n') ||
    text.includes('\r') ||
    (delimiter === ',' && text.includes(';'));

  if (needsQuotes) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function rowsToDelimitedCsv(
  rows: readonly (readonly unknown[])[],
  options?: {
    delimiter?: CsvDelimiter;
    includeBom?: boolean;
    includeExcelSepHint?: boolean;
    preserveNewlines?: boolean;
    protectFormulas?: boolean;
  },
): string {
  const delimiter = options?.delimiter ?? ',';
  const includeBom = options?.includeBom ?? false;
  const includeExcelSepHint = options?.includeExcelSepHint ?? false;
  const preserveNewlines = options?.preserveNewlines ?? false;
  const protectFormulas = options?.protectFormulas ?? true;

  const lines = rows.map((row) =>
    row
      .map((cell) =>
        escapeDelimitedCell(cell, delimiter, {
          preserveNewlines,
          protectFormulas,
        }),
      )
      .join(delimiter),
  );

  if (includeExcelSepHint) {
    lines.unshift(`sep=${delimiter}`);
  }

  const body = lines.join('\r\n');
  return includeBom ? `\uFEFF${body}` : body;
}

function stripBomAndSepDirective(rawText: string): {
  text: string;
  forcedDelimiter: CsvDelimiter | null;
} {
  let cleaned = rawText.replace(/^\uFEFF/, '');
  let forcedDelimiter: CsvDelimiter | null = null;
  const firstLineMatch = /^sep=([,;\t])(?:\r\n|\n|\r)/i.exec(cleaned);
  if (firstLineMatch?.[1]) {
    const ch = firstLineMatch[1];
    if (ch === ',' || ch === ';' || ch === '\t') {
      forcedDelimiter = ch;
    }
    cleaned = cleaned.slice(firstLineMatch[0].length);
  }
  return { text: cleaned, forcedDelimiter };
}

export function detectCsvDelimiter(rawText: string): CsvDelimiter {
  const { text, forcedDelimiter } = stripBomAndSepDirective(rawText);
  if (forcedDelimiter) return forcedDelimiter;

  // Hitung kemunculan delimiter di luar tanda kutip pada 5 baris pertama
  const counts: Record<CsvDelimiter, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  let lineCount = 0;

  for (let i = 0; i < text.length && lineCount < 5; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === ';' || ch === '\t') {
      counts[ch] += 1;
    } else if (ch === '\r' && next === '\n') {
      lineCount += 1;
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      lineCount += 1;
    }
  }

  if (counts['\t'] > counts[';'] && counts['\t'] > counts[',']) return '\t';
  if (counts[';'] > counts[',']) return ';';
  return ',';
}

export function parseDelimitedTable(
  rawText: string,
  explicitDelimiter?: CsvDelimiter,
): string[][] {
  const { text, forcedDelimiter } = stripBomAndSepDirective(rawText);
  const delimiter = explicitDelimiter ?? forcedDelimiter ?? detectCsvDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function isLegacyBinaryXls(fileName: string, buffer?: ArrayBuffer): boolean {
  const lower = fileName.toLowerCase();
  if (buffer && buffer.byteLength >= 4) {
    const bytes = new Uint8Array(buffer, 0, 4);
    // OLE2 Compound File Binary Header (D0 CF 11 E0) -> .xls lama
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      return true;
    }
  }
  return lower.endsWith('.xls') && !lower.endsWith('.xlsx');
}

export function isExcelFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return lower.endsWith('.xlsx') || lower.endsWith('.xlsm') || lower.endsWith('.xls');
}

export function downloadBlobFile(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerCsvDownload(
  content: string,
  fileName: string,
  options?: { addBom?: boolean },
): void {
  const addBom = options?.addBom ?? !content.startsWith('\uFEFF');
  const payload = addBom ? `\uFEFF${content}` : content;
  const blob = new Blob([payload], { type: 'text/csv;charset=utf-8;' });
  downloadBlobFile(blob, fileName);
}

export function triggerXlsxDownload(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
): void {
  const blobPart =
    buffer instanceof Uint8Array
      ? (buffer.slice().buffer as ArrayBuffer)
      : buffer;
  const blob = new Blob([blobPart], { type: XLSX_MIME_TYPE });
  downloadBlobFile(blob, fileName);
}

export interface SimpleXlsxSheetSpec {
  name: string;
  columns: Array<{ header: string; key: string; width?: number }>;
  rows: Array<Record<string, string | number | boolean | null | undefined>>;
}

export async function downloadMultiSheetXlsx(
  fileName: string,
  sheets: readonly SimpleXlsxSheetSpec[],
): Promise<void> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  for (const sheet of sheets) {
    addStyledWorksheet(workbook, {
      name: sheet.name,
      columns: sheet.columns.map((c) => ({
        header: c.header,
        key: c.key,
        width: c.width ?? 18,
      })),
      rows: sheet.rows.map((r) => {
        const mapped: Record<string, string | number | null | undefined> = {};
        for (const [k, v] of Object.entries(r)) {
          if (typeof v === 'boolean') mapped[k] = v ? 'Ya' : 'Tidak';
          else mapped[k] = v;
        }
        return mapped;
      }),
      showGroupBanner: false,
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  triggerXlsxDownload(buffer as ArrayBuffer, fileName);
}

export {
  GMG_EXCEL_THEME,
  loadExcelJs,
  columnIndexToExcelLetter,
  toSafeExcelSheetName,
  addStyledWorksheet,
  addPanduanWorksheet,
  extractExcelCellText,
  readWorksheetAsObjects,
  parseGenericSheetXlsxBuffer,
  buildGenericSheetWorkbookBuffer,
  type ExcelColumnKind,
  type ExcelColumnSpec,
  type StyledSheetInput,
  type PanduanSection,
} from './spreadsheet-excel.ts';
