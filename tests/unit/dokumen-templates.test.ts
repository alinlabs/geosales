import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  ALL_DOCUMENT_TEMPLATES,
  BERITA_ACARA_TEMPLATES,
  KOMERSIAL_TEMPLATES,
  PROPOSAL_TEMPLATES,
  SURAT_TEMPLATES,
  buildDocumentMarkdown,
  buildPrintableDocumentHtml,
  buildStructuredDocument,
  createDefaultFormState,
  escapeHtml,
  generateNomorDokumen,
  getTemplatesByCategory,
  switchFormTemplate,
  terbilangRupiah,
} from '../../src/pages/admin/penawaran/templates';

test('folder /src/pages/admin/penawaran memiliki modul .ts untuk proposal, surat, komersial, dan berita acara', () => {
  const requiredFiles = [
    'src/pages/admin/penawaran/templates/types.ts',
    'src/pages/admin/penawaran/templates/nomor-dan-format.ts',
    'src/pages/admin/penawaran/templates/proposal.ts',
    'src/pages/admin/penawaran/templates/surat.ts',
    'src/pages/admin/penawaran/templates/komersial.ts',
    'src/pages/admin/penawaran/templates/berita-acara.ts',
    'src/pages/admin/penawaran/templates/index.ts',
    'src/pages/admin/penawaran/lib/draft-storage.ts',
  ];

  for (const file of requiredFiles) {
    assert.equal(fs.existsSync(file), true, `${file} wajib ada`);
  }

  assert.ok(PROPOSAL_TEMPLATES.length >= 2);
  assert.ok(SURAT_TEMPLATES.length >= 5);
  assert.ok(KOMERSIAL_TEMPLATES.length === 4);
  assert.ok(BERITA_ACARA_TEMPLATES.length >= 3);
  assert.equal(getTemplatesByCategory('proposal').length, PROPOSAL_TEMPLATES.length);
  assert.equal(getTemplatesByCategory('surat').length, SURAT_TEMPLATES.length);
  assert.equal(ALL_DOCUMENT_TEMPLATES.length, 14);
});

test('generateNomorDokumen dan terbilangRupiah memformat nomor Romawi & teks Rupiah dengan akurat', () => {
  assert.equal(generateNomorDokumen('PROP', '2026-12-19', 1), 'GMG/PROP/XII/2026/001');
  assert.equal(generateNomorDokumen('sph', '2027-01-05', 12), 'GMG/SPH/I/2027/012');
  assert.equal(generateNomorDokumen('bast', '2026-08-17', 7), 'GMG/BAST/VIII/2026/007');

  assert.equal(terbilangRupiah(0), 'Nol Rupiah');
  assert.equal(terbilangRupiah(1500000), 'Satu Juta Lima Ratus Ribu Rupiah');
  assert.equal(terbilangRupiah(11100000), 'Sebelas Juta Seratus Ribu Rupiah');
  assert.equal(terbilangRupiah(2500), 'Dua Ribu Lima Ratus Rupiah');
});

test('buildStructuredDocument menghitung PPN 11% dan menyusun blok Proposal, Surat, DO, dan BAST dengan tepat', () => {
  const proposalState = createDefaultFormState('proposal_penawaran', {
    klienTujuan: 'PT Nusantara Maju',
    tanggalIso: '2026-12-19',
    sequenceNumber: 3,
    items: [
      { id: '1', uraian: 'Server Rackmount', qty: 2, satuan: 'unit', hargaSatuanRp: 10000000 },
      { id: '2', uraian: 'Instalasi', qty: 1, satuan: 'lot', hargaSatuanRp: 5000000 },
    ],
  });
  const proposalDoc = buildStructuredDocument(proposalState);
  assert.equal(proposalDoc.nomorDokumen, 'GMG/PROP/XII/2026/003');
  assert.equal(proposalDoc.subtotalRp, 25000000);
  assert.equal(proposalDoc.ppn11Rp, 2750000);
  assert.equal(proposalDoc.totalRp, 27750000);
  assert.equal(proposalDoc.showPricesInTable, true);
  assert.ok(proposalDoc.terbilang?.includes('Dua Puluh Tujuh Juta'));

  // Delivery order wajib tanpa harga/PPN dan memiliki 2 tanda tangan
  const doState = switchFormTemplate(proposalState, 'delivery_order');
  const doDoc = buildStructuredDocument(doState);
  assert.equal(doDoc.showPricingTable, true);
  assert.equal(doDoc.showPricesInTable, false);
  assert.equal(doDoc.ppn11Rp, 0);
  assert.equal(doDoc.signatures.length, 2);

  // Surat tugas tanpa tabel harga
  const stgState = createDefaultFormState('surat_tugas', {
    klienTujuan: 'Kantor Cabang Bekasi',
  });
  const stgDoc = buildStructuredDocument(stgState);
  assert.equal(stgDoc.showPricingTable, false);
  assert.ok(stgDoc.sections.some((s) => s.heading.includes('Personil')));

  // BAST memiliki 2 kolom tanda tangan
  const bastDoc = buildStructuredDocument(createDefaultFormState('bast'));
  assert.equal(bastDoc.signatures.length, 2);
});

test('buildPrintableDocumentHtml melakukan escaping XSS dan buildDocumentMarkdown membentuk ringkasan rapi', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');

  const doc = buildStructuredDocument(
    createDefaultFormState('quotation', {
      klienTujuan: '<img src=x onerror=alert(1)>',
      judulProyek: 'Pengadaan "Smart Office" & IT',
      items: [
        { id: '1', uraian: 'Unit <b>IFP</b>', qty: 1, satuan: 'unit', hargaSatuanRp: 1000000 },
      ],
    }),
  );

  const html = buildPrintableDocumentHtml(doc);
  assert.equal(html.includes('<img src=x'), false);
  assert.equal(html.includes('<b>IFP</b>'), false);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&lt;b&gt;IFP&lt;/b&gt;'));

  const md = buildDocumentMarkdown(doc);
  assert.ok(md.includes('SURAT PENAWARAN HARGA (QUOTATION)'));
  assert.ok(md.includes('Rp 1.110.000'));
});

test('sidebar menampilkan nama Dokumen saja dan CSS menyembunyikan indikator scrollbar horizontal', () => {
  const layoutSrc = fs.readFileSync('src/components/layout/admin-layout.tsx', 'utf8');
  assert.match(layoutSrc, /label:\s*'Dokumen',\s*\n\s*href:\s*'\/admin\/penawaran'/);
  assert.doesNotMatch(layoutSrc, /label:\s*'Penawaran & Dokumen'/);

  const globalCss = fs.readFileSync('src/styles/global.css', 'utf8');
  const indexCss = fs.readFileSync('src/index.css', 'utf8');
  for (const [name, css] of [
    ['global.css', globalCss],
    ['index.css', indexCss],
  ] as const) {
    assert.match(css, /\.no-scrollbar\s*\{/, `${name} harus mendefinisikan .no-scrollbar`);
    assert.match(css, /::-webkit-scrollbar:horizontal/, `${name} harus menyembunyikan scrollbar horizontal`);
    assert.match(css, /scrollbar-width:\s*none/, `${name} harus mengatur scrollbar-width: none`);
  }

  const routeSrc = fs.readFileSync('src/pages/admin/penawaran/route.tsx', 'utf8');
  const studioSrc = fs.readFileSync(
    'src/pages/admin/penawaran/components/dokumen-studio-view.tsx',
    'utf8',
  );
  const previewSrc = fs.readFileSync('src/pages/admin/penawaran/components/retina-pdf-preview.tsx', 'utf8');
  const pdfGenSrc = fs.readFileSync('src/pages/admin/penawaran/lib/pdf-generator.ts', 'utf8');
  const settingsPageSrc = fs.readFileSync('src/pages/admin/penawaran/components/dokumen-settings-page.tsx', 'utf8');
  for (const [name, src] of [
    ['route.tsx', routeSrc],
    ['dokumen-studio-view.tsx', studioSrc],
    ['retina-pdf-preview.tsx', previewSrc],
    ['pdf-generator.ts', pdfGenSrc],
    ['dokumen-settings-page.tsx', settingsPageSrc],
  ] as const) {
    assert.doesNotMatch(src, /style=\{\{/, `${name} tidak boleh memakai inline style`);
    assert.doesNotMatch(src, /dangerouslySetInnerHTML/, `${name} tidak boleh memakai dangerouslySetInnerHTML`);
    assert.doesNotMatch(src, />\s*Batal\s*</, `${name} tidak boleh memakai tombol Batal`);
    assert.doesNotMatch(src, /window\.open\(/, `${name} tidak boleh memakai window.open`);
  }

  assert.match(routeSrc, /DokumenStudioView/);
  assert.match(studioSrc, /data-testid="dokumen-split-form"/);
  assert.match(studioSrc, /data-testid="dokumen-split-preview"/);
  assert.match(studioSrc, /RetinaPdfPreview/);
  assert.match(studioSrc, /DokumenSettingsPage/);
  assert.match(studioSrc, /generateStructuredPdfBytes/);
  assert.match(studioSrc, /flushContent/);
  assert.match(settingsPageSrc, /data-testid="dokumen-settings-page"/);

  // Pastikan halaman Pengajuan Harga dan tab telah dihapus sepenuhnya
  assert.doesNotMatch(studioSrc, /Pengajuan Harga/);
  assert.doesNotMatch(studioSrc, /pricing:approve/);
  assert.doesNotMatch(studioSrc, /useFetcher/);
  assert.doesNotMatch(studioSrc, /role="tablist"/);

  // Pastikan tidak ada tombol card kategori dan tidak ada tombol Salin / .md / Reset di form
  assert.doesNotMatch(studioSrc, /DOCUMENT_TEMPLATE_CATEGORIES\.map/);
  assert.doesNotMatch(studioSrc, /getTemplatesByCategory/);
  assert.doesNotMatch(studioSrc, /handleCopyMarkdown/);
  assert.doesNotMatch(studioSrc, /title="Unduh \.md"/);
  assert.doesNotMatch(studioSrc, /RotateCcw/);
  assert.match(studioSrc, /if \(!q\) return ALL_DOCUMENT_TEMPLATES/);

  // Default langsung masuk ke tampilan buat dokumen dan urutan header: Search -> History -> Pengaturan (full halaman) -> Print Menu
  assert.match(studioSrc, /useState<'buat'\s*\|\s*'draf'\s*\|\s*'pengaturan'>\('buat'\)/);
  assert.doesNotMatch(studioSrc, /headerBeforeSearch=/);
  assert.match(studioSrc, /headerSearch=/);
  assert.doesNotMatch(studioSrc, /data-testid="dokumen-header-download-btn"/);

  const historyIdx = studioSrc.indexOf('data-testid="dokumen-header-history-btn"');
  const settingsIdx = studioSrc.indexOf('<DokumenSettingsButton');
  const printIdx = studioSrc.indexOf('<DokumenPrintMenu');
  assert.ok(historyIdx > 0, 'Tombol History wajib ada di header');
  assert.ok(settingsIdx > historyIdx, 'Tombol Pengaturan wajib berada di kanan History');
  assert.ok(printIdx > settingsIdx, 'Tombol Print Menu wajib berada di kanan Pengaturan');

  const menusSrc = fs.readFileSync(
    'src/pages/admin/penawaran/components/header-action-menus.tsx',
    'utf8',
  );
  const dataIoSrc = fs.readFileSync(
    'src/components/shared/data-io-menu.tsx',
    'utf8',
  );
  assert.match(menusSrc, /<DataIoMenu/);
  assert.match(menusSrc, /kind="image"/);
  assert.match(menusSrc, /testId="dokumen-header-print-btn"/);
  assert.match(menusSrc, /data-testid="dokumen-header-settings-btn"/);
  assert.doesNotMatch(menusSrc, /data-testid="dokumen-header-settings-menu"/);
  assert.match(dataIoSrc, /Cetak \(Print\)/);
  assert.match(dataIoSrc, /Ekspor PDF \(\.pdf\)/);
  assert.match(dataIoSrc, /Ekspor Gambar \(\.png\)/);
  assert.match(dataIoSrc, /createPortal\(/);
  assert.match(dataIoSrc, /zIndex:\s*1100/);
  assert.match(dataIoSrc, /data-floating-popup="true"/);
  assert.match(dataIoSrc, /FLOATING_POPUP_OPEN_EVENT/);

  // Kontrol zoom in / zoom out berada mengambang di kanan bawah preview PDF tanpa toolbarExtras dan tanpa label jumlah halaman
  assert.match(previewSrc, /data-testid="pdf-floating-zoom-controls"/);
  assert.match(previewSrc, /right-4 bottom-4/);
  assert.doesNotMatch(previewSrc, /toolbarExtras/);
  assert.doesNotMatch(previewSrc, /displayPageTotal/);
  assert.doesNotMatch(previewSrc, /}\s*Hal\s*</);
});

test('generateStructuredPdfBytes menghasilkan berkas %PDF valid, mendukung multi-halaman, dan DPR Retina 2x-3x', async () => {
  const { generateStructuredPdfBytes } = await import('../../src/pages/admin/penawaran/lib/pdf-generator');
  const { getEffectiveRetinaDpr } = await import('../../src/pages/admin/penawaran/components/retina-pdf-preview');

  assert.equal(getEffectiveRetinaDpr(1), 2);
  assert.equal(getEffectiveRetinaDpr(1.5), 2);
  assert.equal(getEffectiveRetinaDpr(2), 2);
  assert.equal(getEffectiveRetinaDpr(3), 3);
  assert.equal(getEffectiveRetinaDpr(4), 3);

  const singleDoc = buildStructuredDocument(
    createDefaultFormState('quotation', {
      klienTujuan: 'PT Mitra Sejahtera',
      items: [
        { id: '1', uraian: 'Unit PC All In One TKDN', qty: 4, satuan: 'unit', hargaSatuanRp: 12500000 },
      ],
    }),
  );
  const singlePdf = generateStructuredPdfBytes(singleDoc);
  const headerText = new TextDecoder().decode(singlePdf.bytes.slice(0, 5));
  assert.equal(headerText, '%PDF-');
  assert.equal(singlePdf.pageCount, 1);
  assert.ok(singlePdf.bytes.byteLength > 2000);

  // Proposal panjang dengan banyak item wajib otomatis terpecah ke multi-halaman
  const longDoc = buildStructuredDocument(
    createDefaultFormState('proposal_penawaran', {
      klienTujuan: 'Kementerian Contoh',
      isiUtama: Array.from({ length: 12 }, (_, i) => `Paragraf ${i + 1}: Penjelasan detail implementasi solusi terpadu PT Galaksi Mitra Gemilang untuk seluruh unit kerja dan cabang operasional.`).join('\n\n'),
      items: Array.from({ length: 24 }, (_, i) => ({
        id: `it-${i}`,
        uraian: `Paket Perangkat & Jasa Implementasi Modul ${i + 1}`,
        qty: i + 1,
        satuan: 'unit',
        hargaSatuanRp: 1500000,
      })),
    }),
  );
  const longPdf = generateStructuredPdfBytes(longDoc);
  assert.ok(longPdf.pageCount >= 2, `Expected >= 2 pages, got ${longPdf.pageCount}`);
});

test('pengaturan global dokumen mengatur format nomor, teks/warna kop abu gelap, margin, font, dan tata letak judul/nomor', async () => {
  const {
    DEFAULT_KOP_BG_HEX,
    createDefaultDocumentSettings,
    normalizeDocumentSettings,
    normalizeKopBgHex,
  } = await import('../../src/pages/admin/penawaran/lib/document-settings');
  const { generateStructuredPdfBytes } = await import('../../src/pages/admin/penawaran/lib/pdf-generator');

  // Warna #000000 wajib dihindari agar kop tetap abu gelap elegan
  assert.equal(normalizeKopBgHex('#000000'), DEFAULT_KOP_BG_HEX);
  assert.equal(normalizeKopBgHex('#334155'), '#334155');
  assert.equal(normalizeKopBgHex('bukan-warna'), DEFAULT_KOP_BG_HEX);

  // Format nomor surat kustom + digit padding
  assert.equal(
    generateNomorDokumen('SPH', '2026-12-19', 7, {
      orgPrefix: 'GMG',
      pattern: '{URUT}/{ORG}-{KODE}/{ROMAWI}/{TAHUN}',
      padDigits: 4,
    }),
    '0007/GMG-SPH/XII/2026',
  );
  assert.equal(
    generateNomorDokumen('INV', '2027-03-05', 12, {
      pattern: '{URUT}/{KODE}/{BULAN}/{TAHUN}',
      padDigits: 3,
    }),
    '012/INV/03/2027',
  );

  const customSettings = normalizeDocumentSettings({
    ...createDefaultDocumentSettings(),
    nomorOrgPrefix: 'PTGMG',
    nomorPattern: '{URUT}/{ORG}/{KODE}/{BULAN}/{TAHUN}',
    nomorPadDigits: 4,
    kopEntitas: 'PT GALAKSI MITRA GEMILANG KUSTOM',
    kopBgHex: '#334155',
    marginLeftMm: 22,
    marginRightMm: 20,
    marginTopMm: 16,
    marginBottomMm: 20,
    fontFamily: 'times',
    baseFontSizePt: 9.2,
    titleFontSizePt: 14,
    lineHeightMultiplier: 1.15,
    defaultPpnPersen: 12,
    catatanLegal: 'Catatan legal footer khusus.',
  });

  const state = createDefaultFormState('quotation', {
    tanggalIso: '2026-12-20',
    sequenceNumber: 9,
    items: [{ id: '1', uraian: 'Perangkat Server', qty: 1, satuan: 'unit', hargaSatuanRp: 10000000 }],
  }, customSettings);
  const doc = buildStructuredDocument(state, customSettings);

  assert.equal(doc.nomorDokumen, '0009/PTGMG/QT/12/2026');
  assert.equal(doc.kopEntitas, 'PT GALAKSI MITRA GEMILANG KUSTOM');
  assert.equal(doc.ppn11Rp, 1200000);
  assert.equal(doc.ppnLabel, 'PPN 12% (PKP)');
  assert.equal(doc.layout?.fontFamily, 'times');
  assert.equal(doc.layout?.marginLeftMm, 22);
  assert.equal(doc.layout?.kopBgHex, '#334155');
  assert.equal(doc.catatanLegal, 'Catatan legal footer khusus.');

  // HTML cetak memakai kop abu gelap tanpa border-bottom, judul rata tengah underline, dan nomor bold di bawahnya
  const html = buildPrintableDocumentHtml(doc);
  assert.match(html, /\.kop\s*\{[^}]*background:\s*#334155/);
  assert.doesNotMatch(html, /\.kop\s*\{[^}]*border-bottom/);
  assert.match(html, /\.doc-head\s*\{[^}]*text-align:\s*center/);
  assert.match(html, /\.doc-title\s*\{[^}]*text-decoration:\s*underline/);
  assert.match(html, /<p class="doc-nomor">Nomor:\s*0009\/PTGMG\/QT\/12\/2026<\/p>/);
  assert.match(html, /font-family:\s*"Times New Roman"/);
  assert.match(html, /PPN 12% \(PKP\)/);

  // PDF valid dengan font times & margin kustom
  const pdf = generateStructuredPdfBytes(doc);
  assert.equal(new TextDecoder().decode(pdf.bytes.slice(0, 5)), '%PDF-');
  assert.ok(pdf.bytes.byteLength > 2000);
});
