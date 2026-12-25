/**
 * Utilitas bersama ekspor & impor spreadsheet (CSV, TSV, dan Excel .xlsx)
 * PT Galaksi Mitra Gemilang (GMG)
 *
 * Fitur utama:
 * - Deteksi otomatis pemisah CSV (koma ',', titik koma ';' Excel Indonesia, tab '\t')
 * - Penghapusan UTF-8 BOM & baris instruksi Excel `sep=;` / `sep=,`
 * - Perlindungan formula injection tanpa merusak angka negatif (mis. koordinat -6.2088)
 * - Pembuatan workbook .xlsx multi-sheet dengan styling rapi, lebar kolom otomatis,
 *   freeze panes, autofilter, format teks (@) untuk nomor telepon/RT/RW/kode pos,
 *   dropdown data validation, dan rumus Excel aktif.
 */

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

// ============================================================================
// TEMA & HELPER STYLING EXCEL (EXCELJS)
// ============================================================================

export const GMG_EXCEL_THEME = {
  headerBg: 'FF1F242D',
  headerText: 'FFF5F6F8',
  headerAccent: 'FFD9B463',
  groupBgPrimary: 'FF2B3240',
  groupBgSlate: 'FF334155',
  groupBgEmerald: 'FF1E3A34',
  groupBgAmber: 'FF42331E',
  groupBgIndigo: 'FF27304A',
  groupBgNeutral: 'FF3A3F4B',
  zebraBg: 'FFF7F8FA',
  sampleBg: 'FFFFF8E6',
  sampleText: 'FF7A5B14',
  borderColor: 'FFD5DAE2',
  borderDark: 'FF9AA3B2',
  white: 'FFFFFFFF',
  textDark: 'FF1E232B',
  textMuted: 'FF5F6878',
} as const;

export type ExcelColumnKind = 'text' | 'int' | 'currency' | 'percent' | 'coord' | 'date';

export interface ExcelColumnSpec {
  header: string;
  key: string;
  group?: string;
  groupColor?: string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  kind?: ExcelColumnKind;
  align?: 'left' | 'center' | 'right';
  wrap?: boolean;
  dropdown?: readonly string[];
}

export interface StyledSheetInput {
  name: string;
  tabColor?: string;
  columns: readonly ExcelColumnSpec[];
  rows: readonly Record<string, string | number | null | undefined | { formula: string; result?: number | string }>[];
  sampleRow?: Record<string, string | number | null | undefined | { formula: string; result?: number | string }>;
  extraEditableRows?: number;
  showGroupBanner?: boolean;
}

export async function loadExcelJs() {
  const mod = await import('exceljs');
  // Compat ESM/CJS di Vite & tsx
  const ExcelJS = (mod.default ?? mod) as typeof import('exceljs');
  return ExcelJS;
}

function getColumnNumFmt(kind?: ExcelColumnKind): string | undefined {
  switch (kind) {
    case 'text':
      return '@';
    case 'int':
      return '#,##0';
    case 'currency':
      return '"Rp "#,##0;-"Rp "#,##0;"-"';
    case 'percent':
      return '0.0%';
    case 'coord':
      return '0.000000';
    case 'date':
      return '@';
    default:
      return '@';
  }
}

export function columnIndexToExcelLetter(oneBasedIndex: number): string {
  let num = oneBasedIndex;
  let letters = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters;
}

export function toSafeExcelSheetName(raw: string): string {
  // Excel melarang: \ / ? * [ ] : dan maksimal 31 karakter
  const cleaned = raw.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'Sheet').slice(0, 31);
}

const THIN_BORDER = {
  top: { style: 'thin' as const, color: { argb: GMG_EXCEL_THEME.borderColor } },
  left: { style: 'thin' as const, color: { argb: GMG_EXCEL_THEME.borderColor } },
  bottom: { style: 'thin' as const, color: { argb: GMG_EXCEL_THEME.borderColor } },
  right: { style: 'thin' as const, color: { argb: GMG_EXCEL_THEME.borderColor } },
};

const HEADER_BORDER = {
  top: { style: 'thin' as const, color: { argb: GMG_EXCEL_THEME.borderDark } },
  left: { style: 'thin' as const, color: { argb: GMG_EXCEL_THEME.borderDark } },
  bottom: { style: 'medium' as const, color: { argb: GMG_EXCEL_THEME.headerAccent } },
  right: { style: 'thin' as const, color: { argb: GMG_EXCEL_THEME.borderDark } },
};

export function addStyledWorksheet(
  workbook: import('exceljs').Workbook,
  spec: StyledSheetInput,
): import('exceljs').Worksheet {
  const sheetName = toSafeExcelSheetName(spec.name);
  const ws = workbook.addWorksheet(sheetName, {
    properties: {
      defaultRowHeight: 22,
      ...(spec.tabColor ? { tabColor: { argb: spec.tabColor } } : {}),
    },
    views: [],
  });

  const hasGroups =
    spec.showGroupBanner !== false && spec.columns.some((c) => Boolean(c.group));
  const headerRowNumber = hasGroups ? 2 : 1;
  const firstDataRowNumber = headerRowNumber + 1;

  // Set lebar dasar kolom
  const computedWidths = spec.columns.map((col) => {
    const minW = col.minWidth ?? 10;
    const maxW = col.maxWidth ?? 46;
    const base = col.width ?? Math.max(minW, Math.min(maxW, col.header.length + 5));
    return base;
  });

  // Baris 1: Banner grup kolom (opsional)
  if (hasGroups) {
    const groupRow = ws.getRow(1);
    groupRow.height = 22;
    let startIdx = 0;
    while (startIdx < spec.columns.length) {
      const col = spec.columns[startIdx]!;
      const groupName = col.group ?? '';
      const groupColor = col.groupColor ?? GMG_EXCEL_THEME.groupBgPrimary;
      let endIdx = startIdx;
      while (
        endIdx + 1 < spec.columns.length &&
        (spec.columns[endIdx + 1]?.group ?? '') === groupName
      ) {
        endIdx += 1;
      }
      const startCol = startIdx + 1;
      const endCol = endIdx + 1;
      const cell = ws.getCell(1, startCol);
      cell.value = groupName;
      cell.font = {
        name: 'Calibri',
        size: 9,
        bold: true,
        color: { argb: GMG_EXCEL_THEME.headerAccent },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: groupColor },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: false,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: GMG_EXCEL_THEME.borderDark } },
        left: { style: 'thin', color: { argb: GMG_EXCEL_THEME.borderDark } },
        right: { style: 'thin', color: { argb: GMG_EXCEL_THEME.borderDark } },
        bottom: { style: 'thin', color: { argb: GMG_EXCEL_THEME.borderDark } },
      };
      if (endCol > startCol) {
        ws.mergeCells(1, startCol, 1, endCol);
      }
      startIdx = endIdx + 1;
    }
  }

  // Baris header utama
  const headerRow = ws.getRow(headerRowNumber);
  headerRow.height = 28;
  spec.columns.forEach((col, idx) => {
    const cell = ws.getCell(headerRowNumber, idx + 1);
    cell.value = col.header;
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: GMG_EXCEL_THEME.headerText },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: GMG_EXCEL_THEME.headerBg },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: col.align ?? (col.kind === 'currency' || col.kind === 'int' || col.kind === 'percent' ? 'right' : 'left'),
      wrapText: true,
    };
    cell.border = HEADER_BORDER;
  });

  // Gabungkan baris contoh (jika template) + data aktual
  const allRows: Array<{
    isSample: boolean;
    data: Record<string, string | number | null | undefined | { formula: string; result?: number | string }>;
  }> = [];
  if (spec.sampleRow) {
    allRows.push({ isSample: true, data: spec.sampleRow });
  }
  for (const row of spec.rows) {
    allRows.push({ isSample: false, data: row });
  }

  allRows.forEach((entry, rIdx) => {
    const excelRowIdx = firstDataRowNumber + rIdx;
    const row = ws.getRow(excelRowIdx);
    const isZebra = !entry.isSample && rIdx % 2 === 1;
    let maxLines = 1;

    spec.columns.forEach((col, cIdx) => {
      const cell = ws.getCell(excelRowIdx, cIdx + 1);
      const rawVal = entry.data[col.key];

      if (rawVal && typeof rawVal === 'object' && 'formula' in rawVal) {
        cell.value = rawVal;
      } else if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
        cell.value = rawVal;
      } else if (rawVal === null || rawVal === undefined || rawVal === '') {
        cell.value = '';
      } else {
        const text = String(rawVal);
        cell.value = col.kind === 'text' || col.kind === 'date' ? text : sanitizeSpreadsheetFormulaText(text);
        const lineCount = text.split(/\r?\n/).length;
        const estWrapLines = col.wrap ? Math.ceil(text.length / Math.max(18, computedWidths[cIdx]!)) : 1;
        maxLines = Math.max(maxLines, lineCount, Math.min(4, estWrapLines));
        // Auto-expand lebar kolom berdasarkan isi
        const longestLine = Math.max(...text.split(/\r?\n/).map((l) => l.length));
        const maxW = col.maxWidth ?? 48;
        computedWidths[cIdx] = Math.max(
          computedWidths[cIdx]!,
          Math.min(maxW, longestLine + 3),
        );
      }

      const numFmt = getColumnNumFmt(col.kind);
      if (numFmt) cell.numFmt = numFmt;

      cell.font = {
        name: 'Calibri',
        size: 10,
        italic: entry.isSample,
        color: {
          argb: entry.isSample
            ? GMG_EXCEL_THEME.sampleText
            : GMG_EXCEL_THEME.textDark,
        },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb: entry.isSample
            ? GMG_EXCEL_THEME.sampleBg
            : isZebra
              ? GMG_EXCEL_THEME.zebraBg
              : GMG_EXCEL_THEME.white,
        },
      };
      cell.alignment = {
        vertical: maxLines > 1 ? 'top' : 'middle',
        horizontal:
          col.align ??
          (col.kind === 'currency' ||
          col.kind === 'int' ||
          col.kind === 'percent' ||
          col.kind === 'coord'
            ? 'right'
            : 'left'),
        wrapText: Boolean(col.wrap),
      };
      cell.border = THIN_BORDER;
    });

    row.height = maxLines > 1 ? Math.min(84, 18 * maxLines + 8) : 22;
  });

  // Tambahkan baris kosong siap ketik manual (lengkap dengan border & format teks)
  const extraRows = spec.extraEditableRows ?? 0;
  const lastStyledRow = firstDataRowNumber + allRows.length + extraRows - 1;
  for (let i = 0; i < extraRows; i += 1) {
    const excelRowIdx = firstDataRowNumber + allRows.length + i;
    const row = ws.getRow(excelRowIdx);
    row.height = 22;
    spec.columns.forEach((col, cIdx) => {
      const cell = ws.getCell(excelRowIdx, cIdx + 1);
      const numFmt = getColumnNumFmt(col.kind);
      if (numFmt) cell.numFmt = numFmt;
      cell.font = {
        name: 'Calibri',
        size: 10,
        color: { argb: GMG_EXCEL_THEME.textDark },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          col.align ??
          (col.kind === 'currency' ||
          col.kind === 'int' ||
          col.kind === 'percent' ||
          col.kind === 'coord'
            ? 'right'
            : 'left'),
        wrapText: Boolean(col.wrap),
      };
      cell.border = THIN_BORDER;
    });
  }

  // Terapkan dropdown data validation untuk baris data + baris kosong ekstra
  const validationEndRow = Math.max(firstDataRowNumber + 25, lastStyledRow);
  spec.columns.forEach((col, cIdx) => {
    if (!col.dropdown || col.dropdown.length === 0) return;
    const formulaList = `"${col.dropdown.map((item) => item.replace(/"/g, '""')).join(',')}"`;
    if (formulaList.length > 255) return;
    const letter = columnIndexToExcelLetter(cIdx + 1);
    for (let r = firstDataRowNumber; r <= validationEndRow; r += 1) {
      ws.getCell(`${letter}${r}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [formulaList],
        showErrorMessage: false,
        promptTitle: col.header,
        prompt: `Pilih salah satu: ${col.dropdown.join(', ')}`,
      };
    }
  });

  // Terapkan lebar kolom akhir
  spec.columns.forEach((col, cIdx) => {
    ws.getColumn(cIdx + 1).width = Math.max(
      col.minWidth ?? 9,
      Math.min(col.maxWidth ?? 52, Math.round(computedWidths[cIdx]! * 10) / 10),
    );
  });

  // Auto-filter & Freeze panes
  const lastColLetter = columnIndexToExcelLetter(spec.columns.length);
  if (spec.columns.length > 0) {
    ws.autoFilter = `A${headerRowNumber}:${lastColLetter}${Math.max(headerRowNumber, firstDataRowNumber + allRows.length - 1)}`;
  }
  const freezeXSplit =
    spec.columns[0]?.key === 'no' && spec.columns.length >= 3 ? 2 : 0;
  ws.views = [
    {
      state: 'frozen',
      ySplit: headerRowNumber,
      xSplit: freezeXSplit,
      activeCell: `A${firstDataRowNumber}`,
      showGridLines: true,
    },
  ];

  // Setup cetak lanskap agar rapi saat di-print
  ws.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9, // A4
  };

  return ws;
}

export interface PanduanSection {
  title: string;
  headers: readonly string[];
  rows: readonly (readonly (string | number | { formula: string; result?: number | string })[])[];
  colWidths?: readonly number[];
}

export function addPanduanWorksheet(
  workbook: import('exceljs').Workbook,
  sheetName: string,
  title: string,
  subtitle: string,
  sections: readonly PanduanSection[],
): import('exceljs').Worksheet {
  const ws = workbook.addWorksheet(toSafeExcelSheetName(sheetName), {
    properties: { tabColor: { argb: GMG_EXCEL_THEME.headerAccent } },
    views: [{ showGridLines: true }],
  });

  const maxCols = Math.max(
    4,
    ...sections.map((s) => s.headers.length),
  );

  // Judul utama
  ws.getRow(1).height = 30;
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = {
    name: 'Calibri',
    size: 14,
    bold: true,
    color: { argb: GMG_EXCEL_THEME.headerAccent },
  };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: GMG_EXCEL_THEME.headerBg },
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.mergeCells(1, 1, 1, maxCols);

  ws.getRow(2).height = 20;
  const subCell = ws.getCell(2, 1);
  subCell.value = subtitle;
  subCell.font = {
    name: 'Calibri',
    size: 10,
    italic: true,
    color: { argb: GMG_EXCEL_THEME.textMuted },
  };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.mergeCells(2, 1, 2, maxCols);

  let rowCursor = 4;
  for (const section of sections) {
    // Judul seksi
    ws.getRow(rowCursor).height = 22;
    const secCell = ws.getCell(rowCursor, 1);
    secCell.value = section.title;
    secCell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: GMG_EXCEL_THEME.headerText },
    };
    secCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: GMG_EXCEL_THEME.groupBgSlate },
    };
    secCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.mergeCells(rowCursor, 1, rowCursor, section.headers.length);
    rowCursor += 1;

    // Header tabel seksi
    ws.getRow(rowCursor).height = 22;
    section.headers.forEach((h, idx) => {
      const c = ws.getCell(rowCursor, idx + 1);
      c.value = h;
      c.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: GMG_EXCEL_THEME.textDark },
      };
      c.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE9EDF3' },
      };
      c.alignment = { vertical: 'middle', horizontal: 'left' };
      c.border = THIN_BORDER;
    });
    rowCursor += 1;

    // Isi seksi
    section.rows.forEach((r, rIdx) => {
      const excelRow = ws.getRow(rowCursor);
      excelRow.height = 20;
      r.forEach((val, cIdx) => {
        const c = ws.getCell(rowCursor, cIdx + 1);
        if (val && typeof val === 'object' && 'formula' in val) {
          c.value = val;
          c.numFmt = '#,##0';
          c.alignment = { vertical: 'middle', horizontal: 'right' };
        } else if (typeof val === 'number') {
          c.value = val;
          c.numFmt = '#,##0';
          c.alignment = { vertical: 'middle', horizontal: 'right' };
        } else {
          c.value = String(val ?? '');
          c.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        }
        c.font = {
          name: 'Calibri',
          size: 10,
          bold: cIdx === 0 && r.length === 2,
          color: { argb: GMG_EXCEL_THEME.textDark },
        };
        c.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: rIdx % 2 === 1 ? GMG_EXCEL_THEME.zebraBg : GMG_EXCEL_THEME.white },
        };
        c.border = THIN_BORDER;
      });
      rowCursor += 1;
    });

    rowCursor += 1;
  }

  // Atur lebar kolom panduan
  const defaultWidths = [28, 34, 48, 28];
  for (let i = 0; i < maxCols; i += 1) {
    ws.getColumn(i + 1).width =
      sections[0]?.colWidths?.[i] ?? defaultWidths[i] ?? 24;
  }
  return ws;
}

/**
 * Mengubah nilai sel ExcelJS apa pun (formula result, hyperlink, richText, Date)
 * menjadi string bersih untuk parser impor.
 */
export function extractExcelCellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    return value.toISOString();
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined && obj.result !== null) {
      return extractExcelCellText(obj.result);
    }
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => (part && typeof part === 'object' ? String((part as { text?: unknown }).text ?? '') : ''))
        .join('')
        .trim();
    }
    if ('text' in obj && typeof obj.text === 'string') {
      return obj.text.trim();
    }
    if ('hyperlink' in obj && typeof obj.hyperlink === 'string') {
      return obj.hyperlink.trim();
    }
  }
  return String(value).trim();
}

/**
 * Membaca sebuah worksheet ExcelJS menjadi array objek berdasarkan baris header.
 * Mendeteksi otomatis apakah baris 1 adalah banner grup kolom atau langsung header.
 */
export function readWorksheetAsObjects(
  ws: import('exceljs').Worksheet,
): Array<Record<string, string>> {
  const rawRows: string[][] = [];
  const colCount = Math.max(ws.actualColumnCount, ws.columnCount, 0);

  ws.eachRow({ includeEmpty: false }, (row) => {
    const cols: string[] = [];
    for (let c = 1; c <= colCount; c += 1) {
      cols.push(extractExcelCellText(row.getCell(c).value));
    }
    if (cols.some((val) => val.length > 0)) {
      rawRows.push(cols);
    }
  });

  if (rawRows.length === 0) return [];

  // Deteksi apakah baris 0 adalah banner grup (memiliki sel yang di-merge horizontal)
  let headerIdx = 0;
  if (rawRows.length >= 2) {
    const firstNonEmpty = rawRows[0]!.filter(Boolean).length;
    const secondNonEmpty = rawRows[1]!.filter(Boolean).length;
    const hasMergedRow1 = ws.model.merges?.some((ref) => /^([A-Z]+)1:([A-Z]+)1$/i.test(ref)) ?? false;
    if (hasMergedRow1 || secondNonEmpty > firstNonEmpty + 2) {
      headerIdx = 1;
    }
  }

  const headers = rawRows[headerIdx] ?? [];
  const results: Array<Record<string, string>> = [];

  for (let i = headerIdx + 1; i < rawRows.length; i += 1) {
    const cols = rawRows[i]!;
    // Lewati baris contoh template (bertanda CONTOH)
    const rowObj: Record<string, string> = {};
    let hasMeaningfulValue = false;
    headers.forEach((h, cIdx) => {
      if (!h) return;
      const val = cols[cIdx] ?? '';
      rowObj[h] = val;
      if (val && h.toLowerCase() !== 'no') {
        hasMeaningfulValue = true;
      }
    });
    if (!hasMeaningfulValue) continue;
    const sampleMarker =
      rowObj['Nama Klien'] || rowObj['Nama Mitra'] || rowObj['Nama Pelanggan'] || '';
    if (/^\[?CONTOH\]?\s*[-–]/i.test(sampleMarker)) continue;
    results.push(rowObj);
  }

  return results;
}

/**
 * Membaca worksheet pertama sebuah file .xlsx/.csv menjadi grid string[][] untuk editor sheet lokal.
 */
export async function parseGenericSheetXlsxBuffer(
  buffer: ArrayBuffer,
): Promise<{ ok: true; rows: string[][]; sheetName: string } | { ok: false; message: string }> {
  try {
    const ExcelJS = await loadExcelJs();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const ws = workbook.worksheets[0];
    if (!ws) {
      return { ok: false, message: 'Workbook Excel tidak memiliki sheet.' };
    }
    const maxCols = Math.max(1, ws.actualColumnCount, ws.columnCount);
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: true }, (row) => {
      const cols: string[] = [];
      for (let c = 1; c <= maxCols; c += 1) {
        cols.push(extractExcelCellText(row.getCell(c).value));
      }
      rows.push(cols);
    });
    // Trim trailing completely empty rows
    while (rows.length > 1 && rows[rows.length - 1]!.every((c) => !c)) {
      rows.pop();
    }
    return { ok: true, rows: rows.length > 0 ? rows : [['']], sheetName: ws.name };
  } catch {
    return {
      ok: false,
      message: 'Berkas Excel (.xlsx) tidak dapat dibaca atau rusak.',
    };
  }
}

/**
 * Mengekspor grid string[][] dari LocalSheetEditor ke file .xlsx yang rapi & siap cetak.
 */
export async function buildGenericSheetWorkbookBuffer(
  title: string,
  rows: readonly (readonly string[])[],
): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJs();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PT Galaksi Mitra Gemilang (GMG)';
  workbook.created = new Date();

  const nonEmptyRows = rows.filter((r) => r.some((c) => (c ?? '').trim().length > 0));
  const safeRows = nonEmptyRows.length > 0 ? nonEmptyRows : rows.slice(0, 1);
  const colCount = Math.max(1, ...safeRows.map((r) => r.length));

  const headerRowValues = safeRows[0] ?? [];
  const columns: ExcelColumnSpec[] = Array.from({ length: colCount }, (_, idx) => {
    const label = (headerRowValues[idx] ?? '').trim() || `Kolom ${columnIndexToExcelLetter(idx + 1)}`;
    return {
      header: label,
      key: `c${idx}`,
      kind: 'text',
      minWidth: 14,
      maxWidth: 46,
      wrap: true,
    };
  });

  const dataRows = safeRows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < colCount; i += 1) {
      obj[`c${i}`] = r[i] ?? '';
    }
    return obj;
  });

  addStyledWorksheet(workbook, {
    name: title || 'Data',
    tabColor: GMG_EXCEL_THEME.headerAccent,
    columns,
    rows: dataRows,
    extraEditableRows: 20,
    showGroupBanner: false,
  });

  const out = await workbook.xlsx.writeBuffer();
  return out instanceof ArrayBuffer
    ? out
    : (out as Uint8Array).slice().buffer;
}
