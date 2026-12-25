import { downloadBlobFile } from './spreadsheet-io';

export interface PdfTableSection {
  title: string;
  headers: readonly string[];
  rows: readonly (readonly (string | number | boolean | null | undefined)[])[];
}

export interface ExportPdfTableOptions {
  title: string;
  subtitle?: string;
  fileName: string;
  sections: readonly PdfTableSection[];
  orientation?: 'portrait' | 'landscape';
}

export function triggerJsonDownload(data: unknown, fileName: string): void {
  const safeName = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
  const payload = JSON.stringify(data, null, 2);
  const blob = new Blob([payload], {
    type: 'application/json;charset=utf-8;',
  });
  downloadBlobFile(blob, safeName);
}

/**
 * Mengekspor satu atau beberapa tabel data ke dokumen PDF rapi menggunakan jsPDF + autoTable.
 */
export async function exportTablesToPdf(
  options: ExportPdfTableOptions,
): Promise<void> {
  const [{ jsPDF }, autoTableMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable =
    (autoTableMod as { default?: typeof import('jspdf-autotable').default })
      .default ?? (autoTableMod as unknown as (doc: unknown, opts: unknown) => void);

  const doc = new jsPDF({
    orientation: options.orientation ?? 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 36;
  let cursorY = 40;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 23, 26);
  doc.text(options.title, marginX, cursorY);
  cursorY += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  const stamp = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
  const metaLine = options.subtitle
    ? `${options.subtitle} · Diekspor ${stamp} WIB`
    : `PT Galaksi Mitra Gemilang · Diekspor ${stamp} WIB`;
  doc.text(metaLine, marginX, cursorY);
  cursorY += 10;

  doc.setDrawColor(220, 0, 3);
  doc.setLineWidth(1.5);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 16;

  for (let i = 0; i < options.sections.length; i += 1) {
    const section = options.sections[i]!;
    if (i > 0 && cursorY > doc.internal.pageSize.getHeight() - 120) {
      doc.addPage();
      cursorY = 40;
    }

    if (options.sections.length > 1 || section.title) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(20, 23, 26);
      doc.text(section.title, marginX, cursorY);
      cursorY += 8;
    }

    const bodyRows = section.rows.map((row) =>
      row.map((cell) =>
        cell === null || cell === undefined ? '-' : String(cell),
      ),
    );

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [Array.from(section.headers)],
      body:
        bodyRows.length > 0
          ? bodyRows
          : [Array.from({ length: section.headers.length }, (_, idx) => (idx === 0 ? 'Tidak ada data' : ''))],
      styles: {
        fontSize: 7.5,
        cellPadding: 4,
        textColor: [20, 23, 26],
        lineColor: [229, 231, 235],
        lineWidth: 0.5,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [220, 0, 3],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      alternateRowStyles: {
        fillColor: [249, 250, 251],
      },
      theme: 'grid',
    });

    const lastAutoTable = (doc as unknown as { lastAutoTable?: { finalY?: number } })
      .lastAutoTable;
    cursorY = (lastAutoTable?.finalY ?? cursorY) + 22;
  }

  const safeName = options.fileName.endsWith('.pdf')
    ? options.fileName
    : `${options.fileName}.pdf`;
  doc.save(safeName);
}
