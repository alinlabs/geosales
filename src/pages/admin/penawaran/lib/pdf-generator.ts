import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DEFAULT_KOP_BG_HEX,
  hexToRgbTuple,
  type DocumentFontFamily,
} from './document-settings';
import { formatRupiah, type StructuredDocument } from '../templates';

const PAGE_W = 210; // A4 width mm
const PAGE_H = 297; // A4 height mm

const COLOR_DARK: [number, number, number] = [31, 36, 44];
const COLOR_TEXT: [number, number, number] = [39, 39, 42];
const COLOR_MUTED: [number, number, number] = [100, 116, 139];
const COLOR_GOLD: [number, number, number] = [154, 116, 38];
const COLOR_GOLD_LIGHT: [number, number, number] = [217, 180, 99];
const COLOR_GOLD_LINE: [number, number, number] = [181, 141, 61];
const COLOR_BORDER: [number, number, number] = [228, 228, 231];
const COLOR_SURFACE: [number, number, number] = [248, 248, 249];
const COLOR_KOP_TITLE: [number, number, number] = [245, 246, 248];
const COLOR_KOP_TEXT: [number, number, number] = [203, 210, 219];

let cachedLogoPromise: Promise<string | null> | null = null;

function sanitizePdfText(input: string): string {
  // jsPDF Standard 14 fonts use WinAnsi; normalize rare glyphs cleanly so PDF never garbles.
  return input
    .replaceAll('\u2014', ' - ')
    .replaceAll('\u2013', '-')
    .replaceAll('\u2018', "'")
    .replaceAll('\u2019', "'")
    .replaceAll('\u201c', '"')
    .replaceAll('\u201d', '"')
    .replaceAll('\u2026', '...')
    .replaceAll('\u00a0', ' ')
    .replaceAll('\u00b7', '|')
    .replaceAll('\u2022', '-')
    .trim();
}

export function loadGmgLogoPngDataUrl(): Promise<string | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  if (cachedLogoPromise) return cachedLogoPromise;

  cachedLogoPromise = new Promise<string | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 512;
        const ratio = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
        const drawW = ratio >= 1 ? size : Math.round(size * ratio);
        const drawH = ratio >= 1 ? Math.round(size / ratio) : size;
        const canvas = document.createElement('canvas');
        canvas.width = drawW;
        canvas.height = drawH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = '/gambar/logo/official-red.webp';
  });

  return cachedLogoPromise;
}

export interface GeneratePdfResult {
  bytes: Uint8Array;
  pageCount: number;
}

interface JsPdfWithAutoTable extends jsPDF {
  lastAutoTable?: { finalY: number };
}

export function generateStructuredPdfBytes(
  docData: StructuredDocument,
  options?: { logoDataUrl?: string | null },
): GeneratePdfResult {
  const layout = docData.layout;
  const marginLeft = layout?.marginLeftMm ?? 18;
  const marginRight = layout?.marginRightMm ?? 18;
  const marginTop = layout?.marginTopMm ?? 14;
  const marginBottom = layout?.marginBottomMm ?? 18;
  const contentW = Math.max(80, PAGE_W - marginLeft - marginRight);
  const footerSafeY = PAGE_H - Math.max(14, marginBottom);

  const fontFamily: DocumentFontFamily = layout?.fontFamily ?? 'helvetica';
  const baseFont = layout?.baseFontSizePt ?? 8.6;
  const titleFont = layout?.titleFontSizePt ?? 12;
  const lhMul = layout?.lineHeightMultiplier ?? 1.0;
  const lh = (mm: number) => mm * lhMul;
  const kopBgRgb = hexToRgbTuple(layout?.kopBgHex ?? DEFAULT_KOP_BG_HEX);
  const ppnLabel = docData.ppnLabel ?? 'PPN 11% (PKP)';

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  }) as JsPdfWithAutoTable;

  pdf.setProperties({
    title: sanitizePdfText(`${docData.judulDokumen} - ${docData.nomorDokumen}`),
    author: sanitizePdfText(docData.kopEntitas),
    subject: sanitizePdfText(docData.subJudulDokumen || docData.judulDokumen),
    creator: 'Portal Internal PT Galaksi Mitra Gemilang',
  });

  const drawContinuationHeader = () => {
    pdf.setFillColor(...kopBgRgb);
    pdf.rect(0, 0, PAGE_W, 11.5, 'F');
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(7.6);
    pdf.setTextColor(...COLOR_KOP_TITLE);
    pdf.text(sanitizePdfText(docData.kopEntitas), marginLeft, 7.2);
    pdf.setFont(fontFamily, 'normal');
    pdf.setTextColor(...COLOR_KOP_TEXT);
    pdf.text(sanitizePdfText(docData.nomorDokumen), PAGE_W - marginRight, 7.2, {
      align: 'right',
    });
  };

  let cursorY = 0;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > footerSafeY) {
      pdf.addPage();
      drawContinuationHeader();
      cursorY = Math.max(18, marginTop + 5);
    }
  };

  const drawWrappedParagraph = (
    text: string,
    x: number,
    maxW: number,
    lineHeight: number,
    fontSize: number,
    color: [number, number, number] = COLOR_TEXT,
    style: 'normal' | 'bold' | 'italic' = 'normal',
  ) => {
    const paragraphs = text.split(/\r?\n/);
    pdf.setFont(fontFamily, style);
    pdf.setFontSize(fontSize);
    pdf.setTextColor(...color);

    for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
      const rawLine = paragraphs[pIdx] ?? '';
      if (!rawLine.trim()) {
        cursorY += lineHeight * 0.55;
        continue;
      }
      const lines = pdf.splitTextToSize(sanitizePdfText(rawLine), maxW) as string[];
      for (const line of lines) {
        ensureSpace(lineHeight + 1);
        pdf.text(line, x, cursorY);
        cursorY += lineHeight;
      }
      if (pIdx < paragraphs.length - 1) {
        cursorY += 1.2 * lhMul;
      }
    }
  };

  // === KOP SURAT ABU GELAP PENUH (TANPA GARIS BAWAH), LOGO DI KIRI & TEKS RATA TENGAH ===
  const hasLogo = Boolean(options?.logoDataUrl);
  const logoSize = 14.5;
  const centerX = PAGE_W / 2;
  const kopTextMaxW = hasLogo
    ? Math.max(82, PAGE_W - (marginLeft + logoSize + 5) * 2)
    : contentW;

  const kopPaddingTop = Math.max(5.5, marginTop * 0.45);
  const contactText = sanitizePdfText(
    [docData.kopTagline, docData.kopKontak].filter(Boolean).join('  |  '),
  );

  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(12.2);
  const entitasLines = pdf.splitTextToSize(
    sanitizePdfText(docData.kopEntitas),
    kopTextMaxW,
  ) as string[];

  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(8.2);
  const subLines = docData.kopSubDivisi.trim()
    ? (pdf.splitTextToSize(sanitizePdfText(docData.kopSubDivisi), kopTextMaxW) as string[])
    : [];

  pdf.setFont(fontFamily, 'normal');
  pdf.setFontSize(6.7);
  const contactLines = contactText
    ? (pdf.splitTextToSize(contactText, kopTextMaxW) as string[])
    : [];

  const textBlockH =
    entitasLines.length * 4.6 +
    (subLines.length > 0 ? Math.min(2, subLines.length) * 3.8 + 0.6 : 0) +
    (contactLines.length > 0 ? Math.min(2, contactLines.length) * 3.1 + 0.6 : 0);

  const kopBandH = Math.max(logoSize + kopPaddingTop * 2, textBlockH + kopPaddingTop * 2 + 1);

  // Blok latar belakang kop abu gelap penuh (edge-to-edge, tanpa garis pemisah di bawah)
  pdf.setFillColor(...kopBgRgb);
  pdf.rect(0, 0, PAGE_W, kopBandH, 'F');

  if (options?.logoDataUrl) {
    try {
      const logoY = (kopBandH - logoSize) / 2;
      pdf.addImage(
        options.logoDataUrl,
        'PNG',
        marginLeft,
        logoY,
        logoSize,
        logoSize,
        'gmg-logo',
        'FAST',
      );
    } catch {
      // Abaikan jika logo gagal disisipkan
    }
  }

  // Vertikal center teks kop di dalam band abu gelap, rata tengah terhadap lebar halaman
  let kopY = (kopBandH - textBlockH) / 2 + 3.6;

  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(12.2);
  pdf.setTextColor(...COLOR_KOP_TITLE);
  for (const line of entitasLines.slice(0, 2)) {
    pdf.text(line, centerX, kopY, { align: 'center' });
    kopY += 4.6;
  }

  if (subLines.length > 0) {
    kopY += 0.3;
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(8.2);
    pdf.setTextColor(...COLOR_GOLD_LIGHT);
    for (const line of subLines.slice(0, 2)) {
      pdf.text(line, centerX, kopY, { align: 'center' });
      kopY += 3.8;
    }
  }

  if (contactLines.length > 0) {
    kopY += 0.3;
    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(6.7);
    pdf.setTextColor(...COLOR_KOP_TEXT);
    for (const line of contactLines.slice(0, 2)) {
      pdf.text(line, centerX, kopY, { align: 'center' });
      kopY += 3.1;
    }
  }

  cursorY = kopBandH + Math.max(8, marginTop * 0.55);

  // === JUDUL DOKUMEN (RATA TENGAH, BOLD, UNDERLINE) ===
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(titleFont);
  pdf.setTextColor(...COLOR_DARK);
  const titleLines = pdf.splitTextToSize(
    sanitizePdfText(docData.judulDokumen.toUpperCase()),
    contentW,
  ) as string[];
  const titleLineStep = Math.max(4.8, titleFont * 0.44) * lhMul;

  for (const line of titleLines) {
    pdf.text(line, centerX, cursorY, { align: 'center' });
    const lineW = pdf.getTextWidth(line);
    pdf.setDrawColor(...COLOR_DARK);
    pdf.setLineWidth(0.38);
    pdf.line(centerX - lineW / 2, cursorY + 0.9, centerX + lineW / 2, cursorY + 0.9);
    cursorY += titleLineStep;
  }

  // === NOMOR DOKUMEN DI BAWAH JUDUL (RATA TENGAH, BOLD, TANPA UNDERLINE) ===
  const nomorFont = Math.max(baseFont + 0.4, Math.min(titleFont - 1, 9.6));
  cursorY += 0.6;
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(nomorFont);
  pdf.setTextColor(...COLOR_TEXT);
  pdf.text(
    sanitizePdfText(`Nomor: ${docData.nomorDokumen}`),
    centerX,
    cursorY,
    { align: 'center' },
  );
  cursorY += Math.max(4.2, nomorFont * 0.48);

  if (docData.subJudulDokumen) {
    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(Math.max(7.5, baseFont - 0.1));
    pdf.setTextColor(...COLOR_MUTED);
    const subDocLines = pdf.splitTextToSize(
      sanitizePdfText(docData.subJudulDokumen),
      contentW,
    ) as string[];
    for (const line of subDocLines) {
      pdf.text(line, centerX, cursorY, { align: 'center' });
      cursorY += lh(3.9);
    }
  }

  cursorY += 3.5;

  // === TANGGAL DOKUMEN (RATA KANAN) ===
  pdf.setFont(fontFamily, 'normal');
  pdf.setFontSize(baseFont);
  pdf.setTextColor(...COLOR_TEXT);
  pdf.text(sanitizePdfText(docData.tempatTanggal), PAGE_W - marginRight, cursorY, {
    align: 'right',
  });
  cursorY += lh(4.8);

  // === BLOK METADATA (Lampiran, Perihal/Judul Proyek, Referensi) ===
  if (docData.metaRows.length > 0) {
    pdf.setFontSize(baseFont);
    const labelColW = 28;
    for (const row of docData.metaRows) {
      const valLines = pdf.splitTextToSize(
        sanitizePdfText(row.value),
        contentW - labelColW - 4,
      ) as string[];
      ensureSpace(valLines.length * lh(4) + 1);
      pdf.setFont(fontFamily, 'normal');
      pdf.setTextColor(...COLOR_MUTED);
      pdf.text(sanitizePdfText(row.label), marginLeft, cursorY);
      pdf.setFont(fontFamily, 'bold');
      pdf.setTextColor(...COLOR_DARK);
      pdf.text(':', marginLeft + labelColW - 2.5, cursorY);
      pdf.setFont(fontFamily, 'normal');
      pdf.text(valLines, marginLeft + labelColW + 1, cursorY);
      cursorY += valLines.length * lh(4.1) + 0.5;
    }
    cursorY += 3.2;
  }

  // === BLOK TUJUAN (KARTU AKSEN EMAS HALUS) ===
  if (docData.tujuanBlock) {
    const linesCount =
      2 +
      (docData.tujuanBlock.upNama ? 1 : 0) +
      (docData.tujuanBlock.alamat
        ? (pdf.splitTextToSize(sanitizePdfText(docData.tujuanBlock.alamat), contentW - 10) as string[]).length
        : 0);
    const boxH = Math.max(13, linesCount * lh(4.1) + 4.5);
    ensureSpace(boxH + 4);

    pdf.setFillColor(...COLOR_SURFACE);
    pdf.rect(marginLeft, cursorY - 2, contentW, boxH, 'F');
    pdf.setFillColor(...COLOR_GOLD_LINE);
    pdf.rect(marginLeft, cursorY - 2, 1.1, boxH, 'F');

    let innerY = cursorY + 2;
    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(Math.max(6.8, baseFont - 1.1));
    pdf.setTextColor(...COLOR_MUTED);
    pdf.text(sanitizePdfText(docData.tujuanBlock.label), marginLeft + 4.5, innerY);
    innerY += lh(4.2);

    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(baseFont + 0.4);
    pdf.setTextColor(...COLOR_DARK);
    pdf.text(sanitizePdfText(docData.tujuanBlock.nama), marginLeft + 4.5, innerY);
    innerY += lh(4.1);

    if (docData.tujuanBlock.upNama) {
      pdf.setFont(fontFamily, 'normal');
      pdf.setFontSize(Math.max(7.2, baseFont - 0.4));
      pdf.setTextColor(...COLOR_TEXT);
      pdf.text(
        sanitizePdfText(`Up. ${docData.tujuanBlock.upNama}`),
        marginLeft + 4.5,
        innerY,
      );
      innerY += lh(3.9);
    }

    if (docData.tujuanBlock.alamat) {
      pdf.setFont(fontFamily, 'normal');
      pdf.setFontSize(Math.max(7.0, baseFont - 0.6));
      pdf.setTextColor(...COLOR_MUTED);
      const addrLines = pdf.splitTextToSize(
        sanitizePdfText(docData.tujuanBlock.alamat),
        contentW - 10,
      ) as string[];
      pdf.text(addrLines, marginLeft + 4.5, innerY);
    }

    cursorY += boxH + 4;
  }

  // === SALAM PEMBUKA ===
  if (docData.salamPembuka) {
    drawWrappedParagraph(
      docData.salamPembuka,
      marginLeft,
      contentW,
      lh(4.4),
      baseFont + 0.2,
      COLOR_TEXT,
    );
    cursorY += 2;
  }

  // === BAGIAN ISI DOKUMEN ===
  for (const section of docData.sections) {
    ensureSpace(14);
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(Math.max(7.6, baseFont - 0.1));
    pdf.setTextColor(...COLOR_DARK);
    pdf.text(sanitizePdfText(section.heading.toUpperCase()), marginLeft, cursorY);
    pdf.setDrawColor(...COLOR_BORDER);
    pdf.setLineWidth(0.3);
    pdf.line(marginLeft, cursorY + 1.4, PAGE_W - marginRight, cursorY + 1.4);
    cursorY += lh(5.4);

    if (section.body.trim()) {
      drawWrappedParagraph(section.body, marginLeft, contentW, lh(4.25), baseFont, COLOR_TEXT);
    }

    if (section.bullets && section.bullets.length > 0) {
      for (const bullet of section.bullets) {
        const bLines = pdf.splitTextToSize(
          sanitizePdfText(bullet),
          contentW - 6,
        ) as string[];
        ensureSpace(bLines.length * lh(4.2) + 1);
        pdf.setFont(fontFamily, 'bold');
        pdf.setFontSize(baseFont);
        pdf.setTextColor(...COLOR_GOLD);
        pdf.text('-', marginLeft + 1.5, cursorY);
        pdf.setFont(fontFamily, 'normal');
        pdf.setTextColor(...COLOR_TEXT);
        for (const line of bLines) {
          pdf.text(line, marginLeft + 5, cursorY);
          cursorY += lh(4.2);
        }
        cursorY += 0.6;
      }
    }

    cursorY += 2.6;
  }

  // === TABEL ITEM & NILAI (JSPDF-AUTOTABLE) ===
  if (docData.showPricingTable && docData.items.length > 0) {
    ensureSpace(24);
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(Math.max(7.6, baseFont - 0.1));
    pdf.setTextColor(...COLOR_DARK);
    pdf.text(
      docData.showPricesInTable ? 'RINCIAN NILAI & ITEM' : 'DAFTAR BARANG / PEKERJAAN',
      marginLeft,
      cursorY,
    );
    pdf.setDrawColor(...COLOR_BORDER);
    pdf.setLineWidth(0.3);
    pdf.line(marginLeft, cursorY + 1.4, PAGE_W - marginRight, cursorY + 1.4);
    cursorY += 3.5;

    const head = docData.showPricesInTable
      ? [['No', 'Uraian', 'Qty', 'Satuan', 'Harga Satuan', 'Jumlah']]
      : [['No', 'Uraian', 'Qty', 'Satuan']];

    const body = docData.items.map((item, idx) =>
      docData.showPricesInTable
        ? [
            String(idx + 1),
            sanitizePdfText(item.uraian || '-'),
            String(item.qty),
            sanitizePdfText(item.satuan),
            sanitizePdfText(formatRupiah(item.hargaSatuanRp)),
            sanitizePdfText(formatRupiah(item.jumlahRp)),
          ]
        : [
            String(idx + 1),
            sanitizePdfText(item.uraian || '-'),
            String(item.qty),
            sanitizePdfText(item.satuan),
          ],
    );

    autoTable(pdf, {
      startY: cursorY,
      margin: {
        left: marginLeft,
        right: marginRight,
        top: Math.max(18, marginTop + 5),
        bottom: Math.max(18, marginBottom + 2),
      },
      head,
      body,
      theme: 'grid',
      styles: {
        font: fontFamily,
        fontSize: Math.max(7, baseFont - 0.5),
        textColor: COLOR_TEXT,
        lineColor: COLOR_BORDER,
        lineWidth: 0.25,
        cellPadding: { top: 2.4, right: 2.6, bottom: 2.4, left: 2.6 },
        valign: 'top',
      },
      headStyles: {
        fillColor: kopBgRgb,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: Math.max(6.9, baseFont - 0.7),
        halign: 'left',
      },
      columnStyles: docData.showPricesInTable
        ? {
            0: { cellWidth: 10, halign: 'center' },
            1: { cellWidth: 'auto' },
            2: { cellWidth: 14, halign: 'right' },
            3: { cellWidth: 18 },
            4: { cellWidth: 32, halign: 'right' },
            5: { cellWidth: 34, halign: 'right' },
          }
        : {
            0: { cellWidth: 10, halign: 'center' },
            1: { cellWidth: 'auto' },
            2: { cellWidth: 18, halign: 'right' },
            3: { cellWidth: 26 },
          },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) {
          drawContinuationHeader();
        }
      },
    });

    cursorY = (pdf.lastAutoTable?.finalY ?? cursorY + 20) + 4.5;

    if (docData.showPricesInTable) {
      const boxW = Math.min(contentW, 78);
      const boxX = PAGE_W - marginRight - boxW;
      const rowsNeeded = docData.ppn11Rp > 0 ? 3 : 2;
      ensureSpace(rowsNeeded * 5.6 + (docData.terbilang ? 14 : 4));

      pdf.setFontSize(baseFont);
      pdf.setFont(fontFamily, 'normal');
      pdf.setTextColor(...COLOR_MUTED);
      pdf.text('Subtotal', boxX, cursorY);
      pdf.setFont(fontFamily, 'bold');
      pdf.setTextColor(...COLOR_DARK);
      pdf.text(sanitizePdfText(formatRupiah(docData.subtotalRp)), PAGE_W - marginRight, cursorY, {
        align: 'right',
      });
      cursorY += lh(5.2);

      if (docData.ppn11Rp > 0) {
        pdf.setFont(fontFamily, 'normal');
        pdf.setTextColor(...COLOR_MUTED);
        pdf.text(sanitizePdfText(ppnLabel), boxX, cursorY);
        pdf.setFont(fontFamily, 'bold');
        pdf.setTextColor(...COLOR_DARK);
        pdf.text(sanitizePdfText(formatRupiah(docData.ppn11Rp)), PAGE_W - marginRight, cursorY, {
          align: 'right',
        });
        cursorY += lh(5.2);
      }

      pdf.setDrawColor(...COLOR_DARK);
      pdf.setLineWidth(0.45);
      pdf.line(boxX, cursorY - 2.6, PAGE_W - marginRight, cursorY - 2.6);

      pdf.setFont(fontFamily, 'bold');
      pdf.setFontSize(baseFont + 1.2);
      pdf.setTextColor(...COLOR_GOLD);
      pdf.text('TOTAL', boxX, cursorY + 1.8);
      pdf.text(sanitizePdfText(formatRupiah(docData.totalRp)), PAGE_W - marginRight, cursorY + 1.8, {
        align: 'right',
      });
      cursorY += lh(7);

      if (docData.terbilang) {
        const terbText = sanitizePdfText(`Terbilang: ${docData.terbilang}`);
        const tLines = pdf.splitTextToSize(terbText, contentW - 8) as string[];
        const tBoxH = tLines.length * lh(4) + 4.5;
        ensureSpace(tBoxH + 2);
        pdf.setFillColor(...COLOR_SURFACE);
        pdf.setDrawColor(...COLOR_BORDER);
        pdf.setLineWidth(0.25);
        pdf.rect(marginLeft, cursorY - 1.5, contentW, tBoxH, 'FD');
        pdf.setFont(fontFamily, 'italic');
        pdf.setFontSize(Math.max(7, baseFont - 0.6));
        pdf.setTextColor(...COLOR_TEXT);
        pdf.text(tLines, marginLeft + 4, cursorY + 2.5);
        cursorY += tBoxH + 4;
      }
    }
  }

  // === SALAM PENUTUP ===
  if (docData.salamPenutup) {
    ensureSpace(14);
    drawWrappedParagraph(docData.salamPenutup, marginLeft, contentW, lh(4.25), baseFont, COLOR_TEXT);
    cursorY += 3;
  }

  // === TANDA TANGAN ===
  ensureSpace(38);
  cursorY += 4;
  const sigCount = docData.signatures.length;
  const colGap = 14;
  const colW = sigCount > 1 ? (contentW - colGap) / 2 : Math.min(contentW, 76);

  docData.signatures.forEach((sig, idx) => {
    const startX = marginLeft + idx * (colW + colGap);
    let sy = cursorY;

    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(Math.max(7.2, baseFont - 0.6));
    pdf.setTextColor(...COLOR_MUTED);
    pdf.text(sanitizePdfText(sig.roleLabel), startX, sy);
    sy += lh(4.2);

    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(baseFont);
    pdf.setTextColor(...COLOR_DARK);
    const compLines = pdf.splitTextToSize(sanitizePdfText(sig.companyLabel), colW) as string[];
    pdf.text(compLines.slice(0, 2), startX, sy);
    sy += Math.min(2, compLines.length) * lh(4) + 17;

    const cleanName = sanitizePdfText(sig.nama);
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(baseFont + 0.2);
    pdf.setTextColor(...COLOR_DARK);
    pdf.text(cleanName, startX, sy);
    const nameW = Math.min(colW, Math.max(32, pdf.getTextWidth(cleanName)));
    pdf.setDrawColor(...COLOR_DARK);
    pdf.setLineWidth(0.3);
    pdf.line(startX, sy + 0.9, startX + nameW, sy + 0.9);
    sy += lh(4.3);

    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(Math.max(7, baseFont - 0.8));
    pdf.setTextColor(...COLOR_MUTED);
    pdf.text(sanitizePdfText(sig.jabatan), startX, sy);
  });

  cursorY += 34;

  // === TEMBUSAN ===
  if (docData.tembusan && docData.tembusan.length > 0) {
    ensureSpace(8 + docData.tembusan.length * 4);
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(Math.max(7.2, baseFont - 0.6));
    pdf.setTextColor(...COLOR_DARK);
    pdf.text('Tembusan:', marginLeft, cursorY);
    cursorY += lh(4);
    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(Math.max(7, baseFont - 0.8));
    pdf.setTextColor(...COLOR_MUTED);
    docData.tembusan.forEach((item, idx) => {
      ensureSpace(4.2);
      pdf.text(sanitizePdfText(`${idx + 1}. ${item}`), marginLeft + 2, cursorY);
      cursorY += lh(3.9);
    });
  }

  // === RUNNING FOOTER & NOMOR HALAMAN ===
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    const footY = PAGE_H - Math.max(8, Math.min(12, marginBottom - 4));
    pdf.setDrawColor(...COLOR_BORDER);
    pdf.setLineWidth(0.25);
    pdf.line(marginLeft, footY - 3, PAGE_W - marginRight, footY - 3);

    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(6.6);
    pdf.setTextColor(...COLOR_MUTED);
    const legalLines = pdf.splitTextToSize(
      sanitizePdfText(docData.catatanLegal),
      Math.max(60, contentW - 28),
    ) as string[];
    pdf.text(legalLines.slice(0, 2), marginLeft, footY);

    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(7);
    pdf.setTextColor(...COLOR_MUTED);
    pdf.text(`Halaman ${p} dari ${totalPages}`, PAGE_W - marginRight, footY, {
      align: 'right',
    });
  }

  const arrayBuffer = pdf.output('arraybuffer');
  return {
    bytes: new Uint8Array(arrayBuffer),
    pageCount: totalPages,
  };
}
