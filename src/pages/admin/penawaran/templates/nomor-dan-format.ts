import { BLUEPRINT_COMPANY_PROFILE } from '@/data/blueprint-catalog';
import type { BlueprintDivisiId } from '@/types/blueprint';
import {
  DEFAULT_KOP_BG_HEX,
  getFontCssStack,
  normalizeKopBgHex,
  type DocumentGlobalSettings,
} from '../lib/document-settings';
import type { StructuredDocument } from './types';

const BULAN_ROMAWI = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
] as const;

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const ANGKA_DASAR = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
] as const;

export interface DocumentNumberFormatOptions {
  orgPrefix?: string;
  pattern?: string;
  padDigits?: number;
}

export function formatNomorUrut(seq: number, padDigits = 3): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(seq) ? seq : 1));
  const safePad = Math.min(5, Math.max(2, Math.floor(Number.isFinite(padDigits) ? padDigits : 3)));
  return String(safe).padStart(safePad, '0');
}

export function generateNomorDokumen(
  prefix: string,
  tanggalIso: string,
  seq = 1,
  options?: DocumentNumberFormatOptions,
): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(tanggalIso.trim());
  const now = new Date();
  const year = parts ? Number(parts[1]) : now.getUTCFullYear();
  const monthIdx = parts ? Math.min(11, Math.max(0, Number(parts[2]) - 1)) : now.getUTCMonth();
  const monthNum = String(monthIdx + 1).padStart(2, '0');
  const romawi = BULAN_ROMAWI[monthIdx] ?? 'I';
  const cleanPrefix = prefix.trim().toUpperCase() || 'DOC';
  const org = (options?.orgPrefix ?? 'GMG').trim().toUpperCase() || 'GMG';
  const urut = formatNomorUrut(seq, options?.padDigits ?? 3);
  const pattern =
    options?.pattern && options.pattern.trim().length > 0
      ? options.pattern.trim()
      : '{ORG}/{KODE}/{ROMAWI}/{TAHUN}/{URUT}';

  return pattern
    .replaceAll('{ORG}', org)
    .replaceAll('{KODE}', cleanPrefix)
    .replaceAll('{ROMAWI}', romawi)
    .replaceAll('{BULAN}', monthNum)
    .replaceAll('{TAHUN}', String(year))
    .replaceAll('{URUT}', urut);
}

export function formatTanggalPanjangId(tanggalIso: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(tanggalIso.trim());
  if (!parts) return tanggalIso.trim() || '-';
  const year = Number(parts[1]);
  const monthIdx = Math.min(11, Math.max(0, Number(parts[2]) - 1));
  const day = Number(parts[3]);
  return `${day} ${BULAN_ID[monthIdx] ?? 'Januari'} ${year}`;
}

export function formatRupiah(value: number): string {
  const safe = Math.round(Number.isFinite(value) ? value : 0);
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

function terbilangPositif(n: number): string {
  if (n < 12) return ANGKA_DASAR[n] ?? '';
  if (n < 20) return `${terbilangPositif(n - 10)} Belas`.trim();
  if (n < 100) {
    return `${terbilangPositif(Math.floor(n / 10))} Puluh ${terbilangPositif(n % 10)}`.trim();
  }
  if (n < 200) return `Seratus ${terbilangPositif(n - 100)}`.trim();
  if (n < 1000) {
    return `${terbilangPositif(Math.floor(n / 100))} Ratus ${terbilangPositif(n % 100)}`.trim();
  }
  if (n < 2000) return `Seribu ${terbilangPositif(n - 1000)}`.trim();
  if (n < 1_000_000) {
    return `${terbilangPositif(Math.floor(n / 1000))} Ribu ${terbilangPositif(n % 1000)}`.trim();
  }
  if (n < 1_000_000_000) {
    return `${terbilangPositif(Math.floor(n / 1_000_000))} Juta ${terbilangPositif(n % 1_000_000)}`.trim();
  }
  if (n < 1_000_000_000_000) {
    return `${terbilangPositif(Math.floor(n / 1_000_000_000))} Miliar ${terbilangPositif(n % 1_000_000_000)}`.trim();
  }
  return `${terbilangPositif(Math.floor(n / 1_000_000_000_000))} Triliun ${terbilangPositif(n % 1_000_000_000_000)}`.trim();
}

export function terbilangRupiah(amount: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  if (safe === 0) return 'Nol Rupiah';
  return `${terbilangPositif(safe).replace(/\s+/g, ' ').trim()} Rupiah`;
}

export function parseBulletLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((line) => line.length > 0);
}

export function getDivisionKop(
  divisi: BlueprintDivisiId,
  settings?: Partial<DocumentGlobalSettings>,
): {
  kopEntitas: string;
  kopSubDivisi: string;
  kopTagline: string;
  kopKontak: string;
  divisiSingkat: string;
} {
  const isTech = divisi === 'gmg_technology';
  const custom = settings?.kopByDivisi?.[divisi];
  return {
    kopEntitas:
      settings?.kopEntitas?.trim() ||
      `${BLUEPRINT_COMPANY_PROFILE.namaResmi} (${BLUEPRINT_COMPANY_PROFILE.namaSingkat})`,
    kopSubDivisi:
      custom?.kopSubDivisi?.trim() ||
      (isTech
        ? 'GMG Technology — IT System Integrator & Solusi Perangkat Lunak'
        : 'RuangKarya by GMG — Workspace, Interior, Signage & Print'),
    kopTagline:
      custom?.kopTagline !== undefined
        ? custom.kopTagline.trim()
        : isTech
          ? 'DMS · SMS Hybrid · HRIS · PC All In One & IFP (TKDN/OEM) · Printing & Toner'
          : 'Desain Interior · Pembuatan Workspace · Signage Custom · Layanan Cetakan',
    kopKontak:
      custom?.kopKontak !== undefined
        ? custom.kopKontak.trim()
        : BLUEPRINT_COMPANY_PROFILE.rencanaKanalEmail.join(' · '),
    divisiSingkat: isTech ? 'GMG Technology' : 'RuangKarya by GMG',
  };
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildDocumentMarkdown(doc: StructuredDocument): string {
  const lines: string[] = [];
  lines.push(`# ${doc.kopEntitas}`);
  lines.push(`**${doc.kopSubDivisi}**`);
  lines.push(doc.kopTagline);
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(`## ${doc.judulDokumen}`);
  if (doc.subJudulDokumen) lines.push(`*${doc.subJudulDokumen}*`);
  lines.push('');
  lines.push(`- **Nomor:** ${doc.nomorDokumen}`);
  lines.push(`- **Tanggal:** ${doc.tempatTanggal}`);
  for (const row of doc.metaRows) {
    lines.push(`- **${row.label}:** ${row.value}`);
  }
  lines.push('');

  if (doc.tujuanBlock) {
    lines.push(`**${doc.tujuanBlock.label}**`);
    lines.push(doc.tujuanBlock.nama);
    if (doc.tujuanBlock.upNama) lines.push(`Up. ${doc.tujuanBlock.upNama}`);
    if (doc.tujuanBlock.alamat) lines.push(doc.tujuanBlock.alamat);
    lines.push('');
  }

  if (doc.salamPembuka) {
    lines.push(doc.salamPembuka);
    lines.push('');
  }

  for (const section of doc.sections) {
    lines.push(`### ${section.heading}`);
    if (section.body.trim()) {
      lines.push(section.body.trim());
    }
    if (section.bullets && section.bullets.length > 0) {
      for (const b of section.bullets) {
        lines.push(`- ${b}`);
      }
    }
    lines.push('');
  }

  if (doc.showPricingTable && doc.items.length > 0) {
    lines.push('### Rincian Item');
    if (doc.showPricesInTable) {
      lines.push('| No | Uraian | Qty | Satuan | Harga Satuan | Jumlah |');
      lines.push('| --- | --- | ---: | --- | ---: | ---: |');
      doc.items.forEach((item, idx) => {
        lines.push(
          `| ${idx + 1} | ${item.uraian} | ${item.qty} | ${item.satuan} | ${formatRupiah(item.hargaSatuanRp)} | ${formatRupiah(item.jumlahRp)} |`,
        );
      });
      lines.push('');
      lines.push(`- **Subtotal:** ${formatRupiah(doc.subtotalRp)}`);
      if (doc.ppn11Rp > 0) {
        lines.push(`- **PPN 11% (PKP):** ${formatRupiah(doc.ppn11Rp)}`);
      }
      lines.push(`- **Total:** ${formatRupiah(doc.totalRp)}`);
      if (doc.terbilang) lines.push(`- **Terbilang:** *${doc.terbilang}*`);
    } else {
      lines.push('| No | Uraian | Qty | Satuan |');
      lines.push('| --- | --- | ---: | --- |');
      doc.items.forEach((item, idx) => {
        lines.push(`| ${idx + 1} | ${item.uraian} | ${item.qty} | ${item.satuan} |`);
      });
    }
    lines.push('');
  }

  if (doc.salamPenutup) {
    lines.push(doc.salamPenutup);
    lines.push('');
  }

  lines.push('### Tanda Tangan');
  for (const sig of doc.signatures) {
    lines.push(`- **${sig.roleLabel}** — ${sig.companyLabel}: ${sig.nama} (${sig.jabatan})`);
  }
  lines.push('');

  if (doc.tembusan && doc.tembusan.length > 0) {
    lines.push('**Tembusan:**');
    doc.tembusan.forEach((t, idx) => lines.push(`${idx + 1}. ${t}`));
    lines.push('');
  }

  lines.push(`> ${doc.catatanLegal}`);
  return lines.join('\n');
}

export function buildPrintableDocumentHtml(doc: StructuredDocument): string {
  const metaHtml = doc.metaRows
    .map(
      (row) =>
        `<tr><td class="meta-label">${escapeHtml(row.label)}</td><td class="meta-sep">:</td><td>${escapeHtml(row.value)}</td></tr>`,
    )
    .join('');

  const tujuanHtml = doc.tujuanBlock
    ? `<div class="block">
        <div class="muted">${escapeHtml(doc.tujuanBlock.label)}</div>
        <div class="bold">${escapeHtml(doc.tujuanBlock.nama)}</div>
        ${doc.tujuanBlock.upNama ? `<div>Up. ${escapeHtml(doc.tujuanBlock.upNama)}</div>` : ''}
        ${doc.tujuanBlock.alamat ? `<div class="pre">${escapeHtml(doc.tujuanBlock.alamat)}</div>` : ''}
      </div>`
    : '';

  const sectionsHtml = doc.sections
    .map((sec) => {
      const bulletsHtml =
        sec.bullets && sec.bullets.length > 0
          ? `<ul class="list">${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
      return `<section class="section">
        <h3>${escapeHtml(sec.heading)}</h3>
        ${sec.body.trim() ? `<p class="pre">${escapeHtml(sec.body.trim())}</p>` : ''}
        ${bulletsHtml}
      </section>`;
    })
    .join('');

  const tableHtml =
    doc.showPricingTable && doc.items.length > 0
      ? `<section class="section">
          <h3>${doc.showPricesInTable ? 'Rincian Nilai & Item' : 'Daftar Barang / Pekerjaan'}</h3>
          <table class="items">
            <thead>
              <tr>
                <th class="w-no">No</th>
                <th>Uraian</th>
                <th class="num w-qty">Qty</th>
                <th class="w-unit">Satuan</th>
                ${doc.showPricesInTable ? '<th class="num w-price">Harga Satuan</th><th class="num w-price">Jumlah</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${doc.items
                .map(
                  (item, idx) => `<tr>
                    <td class="center">${idx + 1}</td>
                    <td>${escapeHtml(item.uraian || '-')}</td>
                    <td class="num">${escapeHtml(String(item.qty))}</td>
                    <td>${escapeHtml(item.satuan || 'unit')}</td>
                    ${
                      doc.showPricesInTable
                        ? `<td class="num">${escapeHtml(formatRupiah(item.hargaSatuanRp))}</td><td class="num">${escapeHtml(formatRupiah(item.jumlahRp))}</td>`
                        : ''
                    }
                  </tr>`,
                )
                .join('')}
            </tbody>
          </table>
          ${
            doc.showPricesInTable
              ? `<div class="totals">
                  <div class="total-row"><span>Subtotal</span><strong>${escapeHtml(formatRupiah(doc.subtotalRp))}</strong></div>
                  ${doc.ppn11Rp > 0 ? `<div class="total-row"><span>${escapeHtml(doc.ppnLabel ?? 'PPN 11% (PKP)')}</span><strong>${escapeHtml(formatRupiah(doc.ppn11Rp))}</strong></div>` : ''}
                  <div class="total-row grand"><span>Total</span><strong>${escapeHtml(formatRupiah(doc.totalRp))}</strong></div>
                </div>
                ${doc.terbilang ? `<div class="terbilang">Terbilang: <em>${escapeHtml(doc.terbilang)}</em></div>` : ''}`
              : ''
          }
        </section>`
      : '';

  const sigHtml = `<div class="signatures cols-${doc.signatures.length > 1 ? 2 : 1}">
    ${doc.signatures
      .map(
        (sig) => `<div class="sig">
          <div class="muted">${escapeHtml(sig.roleLabel)}</div>
          <div class="bold">${escapeHtml(sig.companyLabel)}</div>
          <div class="sig-space"></div>
          <div class="sig-name">${escapeHtml(sig.nama)}</div>
          <div class="muted">${escapeHtml(sig.jabatan)}</div>
        </div>`,
      )
      .join('')}
  </div>`;

  const tembusanHtml =
    doc.tembusan && doc.tembusan.length > 0
      ? `<div class="tembusan"><div class="bold">Tembusan:</div><ol>${doc.tembusan.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ol></div>`
      : '';

  const kopBg = normalizeKopBgHex(doc.layout?.kopBgHex ?? DEFAULT_KOP_BG_HEX);
  const marginTop = doc.layout?.marginTopMm ?? 14;
  const marginBottom = doc.layout?.marginBottomMm ?? 18;
  const marginLeft = doc.layout?.marginLeftMm ?? 18;
  const marginRight = doc.layout?.marginRightMm ?? 18;
  const fontStack = getFontCssStack(doc.layout?.fontFamily);
  const baseFontPx = Math.round(((doc.layout?.baseFontSizePt ?? 8.6) / 8.6) * 11 * 10) / 10;
  const titleFontPx = Math.round(((doc.layout?.titleFontSizePt ?? 12) / 12) * 14 * 10) / 10;
  const ppnLabel = doc.ppnLabel ?? 'PPN 11% (PKP)';
  const lineJoin = [doc.kopTagline, doc.kopKontak].filter(Boolean).join(' · ');

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.judulDokumen)} — ${escapeHtml(doc.nomorDokumen)}</title>
  <style>
    @page { size: A4; margin: 0 ${marginRight}mm ${marginBottom}mm ${marginLeft}mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ${fontStack}; font-size: ${baseFontPx}px; line-height: 1.5; color: #18181b; background: #fff; }
    .kop { background: ${kopBg}; color: #f5f6f8; padding: ${Math.max(12, marginTop)}px ${marginRight}mm ${Math.max(12, marginTop)}px ${marginLeft}mm; text-align: center; margin-bottom: 18px; }
    .kop-title { font-size: 16px; font-weight: 700; letter-spacing: 0.04em; color: #f5f6f8; margin: 0; }
    .kop-sub { font-size: 11px; font-weight: 600; color: #d9b463; margin: 2px 0 0; }
    .kop-tag { font-size: 9.5px; color: #cbd2db; margin: 2px 0 0; }
    .content { padding: 0 ${marginRight}mm ${marginBottom}mm ${marginLeft}mm; }
    .doc-head { text-align: center; margin-bottom: 14px; }
    .doc-title { display: inline-block; font-size: ${titleFontPx}px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: 0.03em; text-decoration: underline; text-underline-offset: 3px; color: #18181b; }
    .doc-nomor { font-size: 11px; font-weight: 700; color: #27272a; margin: 4px 0 0; }
    .doc-subtitle { font-size: 10.5px; color: #52525b; margin: 3px 0 0; }
    .doc-date { font-size: 10.5px; color: #3f3f46; text-align: right; white-space: nowrap; margin-bottom: 10px; }
    .meta { border-collapse: collapse; margin-bottom: 14px; font-size: 10.5px; }
    .meta td { padding: 1.5px 0; vertical-align: top; }
    .meta-label { color: #52525b; padding-right: 10px; white-space: nowrap; }
    .meta-sep { padding-right: 8px; }
    .block { margin-bottom: 12px; font-size: 11px; }
    .muted { color: #52525b; font-size: 10px; }
    .bold { font-weight: 700; }
    .pre { white-space: pre-line; margin: 4px 0 0; }
    .section { margin-bottom: 12px; }
    .section h3 { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #18181b; border-bottom: 1px solid #e4e4e7; padding-bottom: 3px; margin: 0 0 6px; }
    .list { margin: 4px 0 0; padding-left: 18px; }
    .list li { margin-bottom: 2px; }
    table.items { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10px; }
    table.items th, table.items td { border: 1px solid #d4d4d8; padding: 5px 6px; vertical-align: top; }
    table.items th { background: #f4f4f5; text-align: left; font-weight: 700; }
    .w-no { width: 32px; text-align: center; }
    .w-qty { width: 52px; }
    .w-unit { width: 64px; }
    .w-price { width: 102px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .center { text-align: center; }
    .totals { margin-top: 8px; margin-left: auto; width: 250px; font-size: 10.5px; }
    .total-row { display: flex; justify-content: space-between; padding: 2px 0; font-variant-numeric: tabular-nums; }
    .total-row.grand { border-top: 1.5px solid #18181b; margin-top: 4px; padding-top: 4px; font-size: 11.5px; color: #9a7426; }
    .terbilang { margin-top: 8px; padding: 6px 8px; background: #fafafa; border: 1px solid #e4e4e7; font-size: 10px; }
    .signatures { display: grid; gap: 24px; margin-top: 26px; page-break-inside: avoid; }
    .signatures.cols-2 { grid-template-columns: 1fr 1fr; }
    .sig { font-size: 10.5px; }
    .sig-space { height: 56px; }
    .sig-name { font-weight: 700; text-decoration: underline; }
    .tembusan { margin-top: 16px; font-size: 10px; color: #3f3f46; }
    .tembusan ol { margin: 2px 0 0; padding-left: 18px; }
    .footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #e4e4e7; font-size: 9px; color: #71717a; }
  </style>
</head>
<body>
  <div class="kop">
    <p class="kop-title">${escapeHtml(doc.kopEntitas)}</p>
    <p class="kop-sub">${escapeHtml(doc.kopSubDivisi)}</p>
    ${lineJoin ? `<p class="kop-tag">${escapeHtml(lineJoin)}</p>` : ''}
  </div>
  <div class="content">
    <div class="doc-head">
      <h1 class="doc-title">${escapeHtml(doc.judulDokumen)}</h1>
      <p class="doc-nomor">Nomor: ${escapeHtml(doc.nomorDokumen)}</p>
      ${doc.subJudulDokumen ? `<p class="doc-subtitle">${escapeHtml(doc.subJudulDokumen)}</p>` : ''}
    </div>
    <div class="doc-date">${escapeHtml(doc.tempatTanggal)}</div>
    <table class="meta">${metaHtml}</table>
    ${tujuanHtml}
    ${doc.salamPembuka ? `<p>${escapeHtml(doc.salamPembuka)}</p>` : ''}
    ${sectionsHtml}
    ${tableHtml}
    ${doc.salamPenutup ? `<p class="pre">${escapeHtml(doc.salamPenutup)}</p>` : ''}
    ${sigHtml}
    ${tembusanHtml}
    <div class="footer">${escapeHtml(doc.catatanLegal)}</div>
  </div>
</body>
</html>`;
}
