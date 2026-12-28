import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  DEFAULT_GDRIVE_VIEW_PREFS,
  clampFabPosition,
  clampPreviewPan,
  clampPreviewZoom,
  computePinchZoomScale,
  computeWheelZoomScale,
  formatFilenameKeepExtension,
  formatPreviewZoomPercent,
  getDefaultFabPosition,
  getDocumentCardCategory,
  getDocumentCardTheme,
  getDocumentDisplayName,
  getFabMenuPlacement,
  getPreviewSurfaceClasses,
  getSafePreviewSpec,
  groupDocsByFolder,
  hasExceededDragThreshold,
  isGoogleDriveFilePreviewUrl,
  isImageDocument,
  isPdfDocument,
  isSpreadsheetDocument,
  parseFabPosition,
  parseGdriveViewPrefs,
  resolveGdriveThumbnailUrl,
  sanitizeGoogleThumbnailUrl,
  splitFilenameExtension,
  stepPreviewZoom,
} from '@/lib/utilitas/dokumen-view';
import {
  buildGoogleLh3ThumbnailUrl,
  buildThumbnailCandidateUrls,
  extractLocalContentPreview,
  isSafeThumbnailDataUrl,
  isValidLoadedThumbnailDimensions,
  normalizeThumbnailPreviewRows,
  normalizeThumbnailPreviewText,
  parseCsvPreviewRows,
  shouldUseTopCropForThumbnail,
} from '@/lib/utilitas/dokumen-thumbnail';
import { buildGoogleThumbnailUrl } from '@/lib/utilitas/google-workspace';
import type { DokumenFilingRecord } from '@/types/blueprint';

function makeDoc(
  overrides: Partial<DokumenFilingRecord> = {},
): DokumenFilingRecord {
  return {
    id: 'doc_test_1',
    judul: 'Dokumen Uji',
    kategoriRak: 'Umum',
    nomorDokumen: '-',
    tanggalDokumen: '2026-12-19',
    divisi: 'korporat',
    ringkasan: '',
    namaFile: 'dokumen-uji.pdf',
    ukuranByte: 12345,
    mimeType: 'application/pdf',
    mediaId: null,
    urlBerkas: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view',
    statusFiling: 'aktif',
    diarsipOlehNama: 'Harry',
    tipe: 'file',
    googleFileId: '1AbCdEfGhIjKlMnOpQr',
    googleEmbedUrl:
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/preview',
    sumber: 'google_apps_script',
    createdAtIso: '2026-12-19T00:00:00.000Z',
    updatedAtIso: '2026-12-19T00:00:00.000Z',
    ...overrides,
  };
}

test('splitFilenameExtension dan formatFilenameKeepExtension selalu mempertahankan ekstensi', () => {
  assert.deepEqual(splitFilenameExtension('Laporan Keuangan 2026.pdf'), {
    base: 'Laporan Keuangan 2026',
    ext: '.pdf',
  });
  assert.deepEqual(splitFilenameExtension('archive.tar.gz'), {
    base: 'archive',
    ext: '.tar.gz',
  });
  assert.deepEqual(splitFilenameExtension('.env'), {
    base: '.env',
    ext: '',
  });
  assert.deepEqual(splitFilenameExtension('Tanpa Ekstensi'), {
    base: 'Tanpa Ekstensi',
    ext: '',
  });

  const shortened = formatFilenameKeepExtension(
    'Laporan Keuangan Tahunan Konsolidasi PT GMG 2026 Final.pdf',
    28,
  );
  assert.ok(shortened.endsWith('.pdf'), `Harus diakhiri .pdf, dapat: ${shortened}`);
  assert.ok(shortened.includes('...'), `Harus mengandung ..., dapat: ${shortened}`);
  assert.ok(shortened.length <= 28, `Panjang tidak boleh melebihi batas: ${shortened.length}`);

  assert.equal(formatFilenameKeepExtension('pendek.pdf', 28), 'pendek.pdf');
});

test('getDocumentDisplayName menjaga ekstensi file dari namaFile saat judul tidak memilikinya', () => {
  assert.equal(
    getDocumentDisplayName(
      makeDoc({ judul: 'Laporan Q4 2026', namaFile: 'Laporan Q4 2026.pdf', tipe: 'file' }),
    ),
    'Laporan Q4 2026.pdf',
  );
  assert.equal(
    getDocumentDisplayName(
      makeDoc({ judul: 'Sudah Ada.xlsx', namaFile: 'lain.pdf', tipe: 'file' }),
    ),
    'Sudah Ada.xlsx',
  );
  assert.equal(
    getDocumentDisplayName(
      makeDoc({ judul: 'Rencana Kerja', namaFile: null, tipe: 'docs' }),
    ),
    'Rencana Kerja.docs',
  );
  assert.equal(
    getDocumentDisplayName(
      makeDoc({ judul: 'Anggaran 2026', namaFile: null, tipe: 'sheets' }),
    ),
    'Anggaran 2026.sheet',
  );
  assert.equal(
    getDocumentDisplayName(
      makeDoc({ judul: 'Rekap Q4.xlsx', namaFile: null, tipe: 'sheets' }),
    ),
    'Rekap Q4.xlsx',
  );
  assert.equal(
    getDocumentDisplayName(
      makeDoc({ judul: 'Surat Resmi.docx', namaFile: null, tipe: 'docs' }),
    ),
    'Surat Resmi.docx',
  );
});

test('parseGdriveViewPrefs memvalidasi mode (semua/folder) dan tata letak (grid/list) dengan default aman', () => {
  assert.deepEqual(parseGdriveViewPrefs(null), DEFAULT_GDRIVE_VIEW_PREFS);
  assert.deepEqual(parseGdriveViewPrefs('{invalid'), DEFAULT_GDRIVE_VIEW_PREFS);
  assert.deepEqual(
    parseGdriveViewPrefs(JSON.stringify({ mode: 'folder', layout: 'list' })),
    { mode: 'folder', layout: 'list' },
  );
  assert.deepEqual(
    parseGdriveViewPrefs({ mode: 'asing', layout: 'list' }),
    { mode: 'semua', layout: 'list' },
  );
});

test('buildGoogleThumbnailUrl dan resolveGdriveThumbnailUrl hanya mengizinkan host Google HTTPS aman', () => {
  const thumb = buildGoogleThumbnailUrl('1AbCdEfGhIjKlMnOpQr', 600);
  assert.equal(
    thumb,
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w600',
  );
  assert.equal(buildGoogleThumbnailUrl('pendek', 600), '');
  assert.equal(sanitizeGoogleThumbnailUrl('http://drive.google.com/thumbnail?id=1'), null);
  assert.equal(sanitizeGoogleThumbnailUrl('https://evil.example/x.png'), null);
  assert.equal(
    resolveGdriveThumbnailUrl(makeDoc({ thumbnailUrl: null })),
    thumb,
  );
  assert.equal(
    resolveGdriveThumbnailUrl(
      makeDoc({
        thumbnailUrl: 'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQr=s600',
      }),
    ),
    'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQr=s600',
  );
});

test('isImageDocument, isPdfDocument, groupDocsByFolder, dan getSafePreviewSpec bekerja akurat', () => {
  const imgDoc = makeDoc({
    id: 'img1',
    judul: 'Foto Proyek',
    namaFile: 'foto-proyek.png',
    mimeType: 'image/png',
    kategoriRak: 'Proyek',
  });
  const pdfDoc = makeDoc({
    id: 'pdf1',
    judul: 'Kontrak.pdf',
    namaFile: 'Kontrak.pdf',
    mimeType: 'application/pdf',
    kategoriRak: 'Legalitas',
  });
  const sheetDoc = makeDoc({
    id: 'sh1',
    judul: 'RAB 2026',
    tipe: 'sheets',
    googleFileId: '2BcDeFgHiJkLmNoPqRs',
    kategoriRak: 'Legalitas',
  });

  assert.equal(isImageDocument(imgDoc), true);
  assert.equal(isPdfDocument(pdfDoc), true);
  assert.equal(isImageDocument(sheetDoc), false);

  const grouped = groupDocsByFolder([imgDoc, pdfDoc, sheetDoc], ['Arsip Lama']);
  assert.deepEqual(
    grouped.map((g) => ({ name: g.name, count: g.count })),
    [
      { name: 'Arsip Lama', count: 0 },
      { name: 'Legalitas', count: 2 },
      { name: 'Proyek', count: 1 },
    ],
  );

  const imgSpec = getSafePreviewSpec(imgDoc);
  assert.equal(imgSpec.mode, 'image');
  assert.match(imgSpec.src ?? '', /drive\.google\.com\/thumbnail/);
  assert.match(imgSpec.iframeFallbackSrc ?? '', /drive\.google\.com\/file\/d\/.*\/preview/);

  const pdfSpec = getSafePreviewSpec(pdfDoc);
  assert.equal(pdfSpec.mode, 'iframe');
  assert.match(pdfSpec.src ?? '', /drive\.google\.com\/file\/d\/.*\/preview/);

  const localDocs = makeDoc({
    id: 'ld1',
    tipe: 'docs',
    googleFileId: null,
    googleEmbedUrl: null,
    urlBerkas: null,
  });
  assert.equal(getSafePreviewSpec(localDocs).mode, 'workspace');

  const docsFile = makeDoc({
    id: 'gd1',
    judul: 'Memo Internal',
    tipe: 'docs',
    googleFileId: '3CdEfGhIjKlMnOpQrSt',
    googleEmbedUrl: null,
    urlBerkas: 'https://docs.google.com/document/d/3CdEfGhIjKlMnOpQrSt/edit',
  });
  assert.match(getSafePreviewSpec(docsFile).src ?? '', /\/preview$/);
  assert.match(getSafePreviewSpec(docsFile, 'preview').src ?? '', /\/preview$/);
  assert.match(getSafePreviewSpec(docsFile, 'edit').src ?? '', /\/edit$/);
  assert.match(getSafePreviewSpec(sheetDoc, 'preview').src ?? '', /\/preview$/);
  assert.match(getSafePreviewSpec(sheetDoc, 'edit').src ?? '', /\/edit$/);
});

test('getDocumentCardCategory dan getDocumentCardTheme memberi warna sesuai jenis berkas', () => {
  const pdfTheme = getDocumentCardTheme(
    makeDoc({ judul: 'Kontrak.pdf', mimeType: 'application/pdf', tipe: 'file' }),
  );
  assert.equal(pdfTheme.category, 'pdf');
  assert.match(pdfTheme.cardClass, /bg-red-500\/\[0\.07\]/);
  assert.match(pdfTheme.cardClass, /border-red-500\/45/);
  assert.equal(pdfTheme.textClass, 'text-[var(--warna-teks-utama)]');

  const sheetTheme = getDocumentCardTheme(
    makeDoc({ judul: 'RAB 2026', namaFile: null, mimeType: null, tipe: 'sheets' }),
  );
  assert.equal(sheetTheme.category, 'sheet');
  assert.match(sheetTheme.cardClass, /bg-emerald-500\/\[0\.07\]/);
  assert.match(sheetTheme.cardClass, /border-emerald-500\/45/);
  assert.equal(sheetTheme.textClass, 'text-[var(--warna-teks-utama)]');

  const docsTheme = getDocumentCardTheme(
    makeDoc({ judul: 'Memo', namaFile: null, mimeType: null, tipe: 'docs' }),
  );
  assert.equal(docsTheme.category, 'docs');
  assert.match(docsTheme.cardClass, /bg-blue-500\/\[0\.07\]/);
  assert.match(docsTheme.cardClass, /border-blue-500\/45/);
  assert.equal(docsTheme.textClass, 'text-[var(--warna-teks-utama)]');

  const slideTheme = getDocumentCardTheme(
    makeDoc({
      judul: 'Company Profile.pptx',
      namaFile: 'Company Profile.pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      tipe: 'file',
    }),
  );
  assert.equal(slideTheme.category, 'slide');
  assert.match(slideTheme.cardClass, /bg-amber-500\/\[0\.09\]/);
  assert.match(slideTheme.cardClass, /border-amber-500\/50/);
  assert.equal(slideTheme.textClass, 'text-[var(--warna-teks-utama)]');

  const imageTheme = getDocumentCardTheme(
    makeDoc({
      judul: 'Foto Lapangan.jpg',
      namaFile: 'Foto Lapangan.jpg',
      mimeType: 'image/jpeg',
      tipe: 'file',
    }),
  );
  assert.equal(imageTheme.category, 'image');
  assert.match(imageTheme.cardClass, /var\(--warna-border\)/);
  assert.match(imageTheme.cardClass, /var\(--warna-permukaan\)/);

  assert.equal(
    getDocumentCardCategory(
      makeDoc({ judul: 'Lampiran.zip', namaFile: 'Lampiran.zip', mimeType: 'application/zip', tipe: 'file' }),
    ),
    'default',
  );
});

test('struktur halaman G-Drive memenuhi persyaratan thumbnail, setting kiri search, tanpa sync, tanpa nama pengunggah, dan pratinjau in-app', () => {
  const pageSrc = [
    'src/pages/admin/dokumen/route.tsx',
    'src/pages/admin/dokumen/components/dokumen-file-list-view.tsx',
    'src/pages/admin/dokumen/components/dokumen-folder-view.tsx',
  ]
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');
  assert.doesNotMatch(pageSrc, /btn-sinkron-gdrive/, 'Tombol Sinkronkan harus dihapus');
  assert.doesNotMatch(pageSrc, /Sinkronkan/, 'Label Sinkronkan tidak boleh muncul');
  assert.doesNotMatch(
    pageSrc,
    /\{doc\.diarsipOlehNama\}/,
    'Nama akun pengunggah tidak boleh ditampilkan di card/list',
  );
  assert.match(pageSrc, /headerBeforeSearch=\{[\s\S]*?<DokumenViewMenu/);
  assert.match(pageSrc, /hideHeader=\{isPreviewOpen\}/);
  assert.match(pageSrc, /hideSidebar=\{isPreviewOpen && sidebarHidden\}/);
  assert.match(pageSrc, /flushContent=\{isPreviewOpen\}/);
  assert.match(pageSrc, /onBack=\{headerOnBack\}/);
  assert.match(pageSrc, /<DokumenThumbnail/);
  assert.match(pageSrc, /<DokumenFilename/);
  assert.match(pageSrc, /<DokumenPreviewFullView/);
  assert.doesNotMatch(pageSrc, /<DokumenPreviewModal/);
  assert.match(pageSrc, /data-testid="gdrive-card-menu-slot"/);
  assert.match(pageSrc, /absolute top-1\.5 right-1\.5/);
  assert.match(pageSrc, /data-file-category=\{theme\.category\}/);
  assert.match(pageSrc, /Pratinjau \(Lihat\)/);
  assert.match(pageSrc, /Edit Spreadsheet/);

  const previewSrc = fs.readFileSync(
    'src/pages/admin/dokumen/components/dokumen-preview-modal.tsx',
    'utf8',
  );
  assert.match(previewSrc, /gdrive-preview-fab/);
  assert.match(previewSrc, /gdrive-preview-fab-drag-shield/);
  assert.match(previewSrc, /gdrive-preview-fab-toggle-sidebar/);
  assert.match(previewSrc, /Sembunyikan Sidebar/);
  assert.match(previewSrc, /Tampilkan Sidebar/);
  assert.match(previewSrc, /onPointerDown=\{handlePointerDown\}/);
  assert.match(previewSrc, /gdrive-preview-fab-toggle-mode/);
  assert.match(previewSrc, /Mode Pratinjau/);
  assert.match(previewSrc, /Mode Edit/);
  assert.match(previewSrc, /fixed right-4 bottom-4/);
  assert.match(previewSrc, /opacity-35 hover:opacity-100/);
  assert.match(previewSrc, /w-max/);
  assert.match(previewSrc, /Buka Tab Baru/);
  assert.doesNotMatch(previewSrc, /gdrive-preview-close/, 'Tidak boleh ada tombol X terpisah di header pratinjau');
  assert.doesNotMatch(previewSrc, /fixed inset-0 z-50/, 'Pratinjau tidak boleh berupa modal popup');

  const menuSrc = fs.readFileSync(
    'src/pages/admin/dokumen/components/dokumen-view-menu.tsx',
    'utf8',
  );
  assert.match(menuSrc, /w-max/);

  const adminLayoutSrc = fs.readFileSync(
    'src/components/layout/admin-layout.tsx',
    'utf8',
  );
  assert.match(adminLayoutSrc, /hideHeader = false/);
  assert.match(adminLayoutSrc, /hideSidebar = false/);
  assert.match(adminLayoutSrc, /\{!hideSidebar && \(\s*<Sidebar/);
  assert.match(
    adminLayoutSrc,
    /\{activeHeaderBeforeSearch\}\s*\{activeHeaderSearch && \(/,
    'headerBeforeSearch harus berada tepat di kiri tombol Search',
  );

  const detailSrc = fs.readFileSync(
    'src/pages/admin/dokumen/detail/route.tsx',
    'utf8',
  );
  assert.match(detailSrc, /: 'file';/, 'Detail route harus mendukung embed iframe untuk file biasa');
  assert.match(detailSrc, /hideHeader=\{isEmbedFullView\}/);
  assert.match(detailSrc, /hideSidebar=\{isEmbedFullView && sidebarHidden\}/);
  assert.match(detailSrc, /getSafeEmbedUrl\(doc,\s*embedMode\)/);
  assert.match(detailSrc, /<DokumenPreviewFab/);

  const gsSrc = fs.readFileSync('public/code/google.gs', 'utf8');
  assert.match(gsSrc, /thumbnailUrl:/);
  assert.match(gsSrc, /function handleThumbnail_/);
  assert.match(gsSrc, /file\.getThumbnail\(\)/);
  assert.match(gsSrc, /if \(action === 'thumbnail'\)/);
  assert.doesNotMatch(gsSrc, /rm=minimal|embedded=true/, 'google.gs harus mempertahankan header asli Google Sheets/Docs');

  const workerSrc = fs.readFileSync('public/code/cloudflare/worker.js', 'utf8');
  assert.match(workerSrc, /'get',\s*'thumbnail',\s*'read_doc'/);

  const apiSrc =
    fs.readFileSync('src/pages/api/admin/gdrive-apps-script/route.ts', 'utf8') +
    '\n' +
    fs.readFileSync('src/pages/api/admin/gdrive-apps-script/helpers.ts', 'utf8');
  assert.match(apiSrc, /thumbnailUrl:/);
  assert.match(apiSrc, /'thumbnail',/);
  assert.match(apiSrc, /actionName === 'thumbnail'/);

  const thumbSrc = fs.readFileSync(
    'src/pages/admin/dokumen/components/dokumen-thumbnail.tsx',
    'utf8',
  );
  assert.match(thumbSrc, /gdrive-thumb-sheet-preview/);
  assert.match(thumbSrc, /gdrive-thumb-text-preview/);
  assert.match(thumbSrc, /bg-white object-top/);
  assert.match(thumbSrc, /isValidLoadedThumbnailDimensions/);
  assert.match(thumbSrc, /fetchAuthenticatedDriveThumbnail/);
});

test('helper thumbnail multi-sumber mencegah gambar blank/tidak aman dan merender pratinjau isi Docs/Sheets/CSV', () => {
  const candidates = buildThumbnailCandidateUrls(
    makeDoc({ googleFileId: '1AbCdEfGhIjKlMnOpQr', thumbnailUrl: 'https://evil.example/x.png' }),
    600,
  );
  assert.deepEqual(candidates, [
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w600',
    buildGoogleLh3ThumbnailUrl('1AbCdEfGhIjKlMnOpQr', 600),
  ]);

  assert.equal(isSafeThumbnailDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeThumbnailDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeThumbnailDataUrl('https://evil.example/a.png'), false);

  assert.equal(isValidLoadedThumbnailDimensions(1, 1), false);
  assert.equal(isValidLoadedThumbnailDimensions(0, 200), false);
  assert.equal(isValidLoadedThumbnailDimensions(320, 240), true);

  assert.deepEqual(
    normalizeThumbnailPreviewRows([
      ['Pos', 'Nominal', '', ''],
      ['Server', '500.000', '', ''],
      ['', '', '', ''],
    ]),
    [
      ['Pos', 'Nominal'],
      ['Server', '500.000'],
    ],
  );
  assert.deepEqual(parseCsvPreviewRows('Nama,Qty\nBaut,"1,000"\n'), [
    ['Nama', 'Qty'],
    ['Baut', '1,000'],
  ]);
  assert.equal(
    normalizeThumbnailPreviewText('Halo   Dunia\n\n\n\nBaris 2'),
    'Halo Dunia\n\nBaris 2',
  );

  assert.equal(
    shouldUseTopCropForThumbnail(
      makeDoc({ judul: 'Kontrak.pdf', mimeType: 'application/pdf', tipe: 'file' }),
    ),
    true,
  );
  assert.equal(
    shouldUseTopCropForThumbnail(
      makeDoc({ judul: 'Foto.jpg', namaFile: 'Foto.jpg', mimeType: 'image/jpeg', tipe: 'file' }),
    ),
    false,
  );

  assert.deepEqual(
    extractLocalContentPreview({
      tipe: 'sheets',
      kontenDocs: undefined,
      kontenSheet: [['A', 'B'], ['1', '2']],
    }),
    { kind: 'sheet', rows: [['A', 'B'], ['1', '2']] },
  );
  assert.deepEqual(
    extractLocalContentPreview({
      tipe: 'docs',
      kontenDocs: '  Isi dokumen resmi PT GMG  ',
      kontenSheet: undefined,
    }),
    { kind: 'text', text: 'Isi dokumen resmi PT GMG' },
  );
});

test('helper posisi FAB draggable mengunci batas viewport, membedakan klik vs geser, dan memilih arah menu aman', () => {
  assert.deepEqual(clampFabPosition({ x: -50, y: 2000 }, 1000, 700), {
    x: 12,
    y: 644,
  });
  assert.deepEqual(clampFabPosition({ x: 5000, y: -10 }, 1000, 700), {
    x: 944,
    y: 12,
  });
  assert.deepEqual(getDefaultFabPosition(1000, 700), { x: 940, y: 640 });

  assert.equal(parseFabPosition(null), null);
  assert.equal(parseFabPosition('{rusak'), null);
  assert.equal(parseFabPosition({ x: NaN, y: 10 }), null);
  assert.deepEqual(parseFabPosition(JSON.stringify({ x: 120.4, y: 240.6 })), {
    x: 120,
    y: 241,
  });

  assert.equal(hasExceededDragThreshold(100, 100, 103, 102), false);
  assert.equal(hasExceededDragThreshold(100, 100, 108, 100), true);

  assert.deepEqual(getFabMenuPlacement({ x: 20, y: 20 }, 1000, 700), {
    vertical: 'bottom',
    horizontal: 'left',
  });
  assert.deepEqual(getFabMenuPlacement({ x: 920, y: 620 }, 1000, 700), {
    vertical: 'top',
    horizontal: 'right',
  });
});

test('modal konfirmasi hapus memakai tombol danger merah teks putih selebar penuh tanpa tombol Batal dan tetap ada ikon X', () => {
  const tokensSrc = fs.readFileSync('src/styles/tokens.css', 'utf8');
  assert.equal(
    (tokensSrc.match(/--warna-danger-bg:\s*#dc2626;/g) ?? []).length,
    2,
    'Token merah danger wajib ada di tema terang dan gelap',
  );
  assert.equal(
    (tokensSrc.match(/--warna-danger-teks-atas:\s*#ffffff;/g) ?? []).length,
    2,
    'Teks tombol danger wajib putih di tema terang dan gelap',
  );

  const buttonSrc = fs.readFileSync('src/components/ui/button.tsx', 'utf8');
  assert.match(buttonSrc, /danger:/);
  assert.match(buttonSrc, /var\(--warna-danger-bg\)/);
  assert.match(buttonSrc, /var\(--warna-danger-teks-atas\)/);

  const modalSrc = fs.readFileSync('src/components/ui/modal.tsx', 'utf8');
  assert.match(modalSrc, /showCloseButton = true/);
  assert.match(modalSrc, /closeOnBackdrop = true/);

  const fileGroups: Array<{ label: string; files: string[] }> = [
    {
      label: 'src/pages/admin/dokumen/route.tsx',
      files: [
        'src/pages/admin/dokumen/route.tsx',
        'src/pages/admin/dokumen/components/dokumen-folder-view.tsx',
      ],
    },
    { label: 'src/pages/admin/dokumen/detail/route.tsx', files: ['src/pages/admin/dokumen/detail/route.tsx'] },
    { label: 'src/pages/admin/catatan/route.tsx', files: ['src/pages/admin/catatan/route.tsx'] },
    { label: 'src/pages/admin/catatan/detail/route.tsx', files: ['src/pages/admin/catatan/detail/route.tsx'] },
    { label: 'src/pages/admin/milestone/route.tsx', files: ['src/pages/admin/milestone/route.tsx'] },
    { label: 'src/pages/admin/keuangan/route.tsx', files: ['src/pages/admin/keuangan/route.tsx'] },
    {
      label: 'src/pages/admin/database/route.tsx',
      files: [
        'src/pages/admin/database/route.tsx',
        'src/pages/admin/database/components/database-delete-modals.tsx',
      ],
    },
    { label: 'src/pages/admin/database/components/klien-services-section.tsx', files: ['src/pages/admin/database/components/klien-services-section.tsx'] },
    { label: 'src/pages/admin/database/klien/detail/route.tsx', files: ['src/pages/admin/database/klien/detail/route.tsx'] },
    {
      label: 'src/pages/admin/database/mitra/detail/route.tsx',
      files: [
        'src/pages/admin/database/mitra/detail/route.tsx',
        'src/pages/admin/database/mitra/detail/mitra-delete-modals.tsx',
      ],
    },
  ];

  for (const { label: file, files: groupFiles } of fileGroups) {
    const src = groupFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    const matches = [...src.matchAll(/<Modal[\s\S]*?<\/Modal>/g)];
    const deleteModals = matches.filter((m) => m[0].includes('Ya, Hapus'));
    assert.ok(deleteModals.length >= 1, `${file} harus memuat modal Ya, Hapus`);
    for (const dm of deleteModals) {
      const block = dm[0];
      assert.doesNotMatch(
        block,
        />\s*Batal\s*</,
        `Modal hapus di ${file} tidak boleh memiliki tombol Batal`,
      );
      assert.match(
        block,
        /variant="danger"/,
        `Modal hapus di ${file} wajib memakai variant="danger"`,
      );
      assert.match(
        block,
        /className="w-full"/,
        `Modal hapus di ${file} wajib full-width`,
      );
    }
  }
});

test('isSpreadsheetDocument dan getPreviewSurfaceClasses menerapkan full-bleed untuk Excel/Sheets/CSV serta jarak atas-bawah tanpa card untuk PDF/gambar/Docs', () => {
  assert.equal(
    isSpreadsheetDocument(makeDoc({ tipe: 'sheets', judul: 'Anggaran 2026' })),
    true,
  );
  assert.equal(
    isSpreadsheetDocument(
      makeDoc({
        tipe: 'file',
        judul: 'Laporan Penjualan',
        namaFile: 'laporan.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    ),
    true,
  );
  assert.equal(
    isSpreadsheetDocument(
      makeDoc({ tipe: 'file', judul: 'Data Mitra', namaFile: 'mitra.csv', mimeType: null }),
    ),
    true,
  );
  assert.equal(
    isSpreadsheetDocument(
      makeDoc({ tipe: 'file', judul: 'Arsip', namaFile: 'arsip', mimeType: null }),
      'text/csv',
    ),
    true,
  );
  assert.equal(
    isSpreadsheetDocument(
      makeDoc({ tipe: 'file', judul: 'Kontrak.pdf', mimeType: 'application/pdf' }),
    ),
    false,
  );
  assert.equal(
    isSpreadsheetDocument(
      makeDoc({ tipe: 'file', judul: 'Foto.webp', mimeType: 'image/webp' }),
    ),
    false,
  );
  assert.equal(
    isSpreadsheetDocument(makeDoc({ tipe: 'docs', judul: 'Memo Internal' })),
    false,
  );

  const sheetSurface = getPreviewSurfaceClasses(true);
  assert.equal(sheetSurface.layoutMode, 'full-bleed');
  assert.match(sheetSurface.containerClass, /\bp-0\b/);
  assert.doesNotMatch(sheetSurface.containerClass, /\bpy-[689]\b|var\(--warna-latar\)/);
  assert.doesNotMatch(sheetSurface.frameClass, /border|rounded|shadow|max-w-/);

  const pdfSurface = getPreviewSurfaceClasses(false, { isDriveFilePreview: true });
  assert.equal(pdfSurface.layoutMode, 'full-bleed');
  assert.match(pdfSurface.containerClass, /\bp-0\b/);
  assert.match(pdfSurface.containerClass, /\bitems-center\b/);
  assert.match(pdfSurface.containerClass, /\bjustify-center\b/);
  assert.match(pdfSurface.containerClass, /bg-\[#1d1e1f\]/);
  assert.doesNotMatch(pdfSurface.containerClass, /\bpy-[689]\b|var\(--warna-latar\)/);
  assert.doesNotMatch(pdfSurface.frameClass, /border|rounded|shadow|max-w-|bg-white/);
  assert.doesNotMatch(pdfSurface.imageClass, /border|rounded|shadow|bg-/);

  const docSurface = getPreviewSurfaceClasses(false);
  assert.equal(docSurface.layoutMode, 'full-bleed');
  assert.match(docSurface.containerClass, /\bp-0\b/);
  assert.match(docSurface.containerClass, /\bitems-center\b/);
  assert.match(docSurface.containerClass, /\bjustify-center\b/);
  assert.doesNotMatch(docSurface.containerClass, /\bpy-[689]\b|var\(--warna-latar\)/);
});

test('helper zoom, pinch, pan centering, dan shield popout Drive bekerja akurat untuk semua dokumen', () => {
  assert.equal(clampPreviewZoom(0.1), 0.5);
  assert.equal(clampPreviewZoom(5), 3);
  assert.equal(clampPreviewZoom(NaN), 1);
  assert.equal(stepPreviewZoom(1, 'in'), 1.25);
  assert.equal(stepPreviewZoom(1, 'out'), 0.75);
  assert.equal(stepPreviewZoom(0.5, 'out'), 0.5);
  assert.equal(stepPreviewZoom(3, 'in'), 3);
  assert.equal(computePinchZoomScale(100, 150, 1), 1.5);
  assert.equal(computePinchZoomScale(100, 50, 1), 0.5);
  assert.ok(computeWheelZoomScale(1, -100) > 1);
  assert.ok(computeWheelZoomScale(1, 100) < 1);
  assert.equal(formatPreviewZoomPercent(0.75), '75%');
  assert.equal(formatPreviewZoomPercent(1.5), '150%');

  // Saat zoom <= 1 (diperkecil/normal), pan selalu terkunci tepat di tengah (0, 0)
  assert.deepEqual(clampPreviewPan({ x: 240, y: -180 }, 0.75, 1000, 700), {
    x: 0,
    y: 0,
  });
  assert.deepEqual(clampPreviewPan({ x: 50, y: -50 }, 1, 1000, 700), {
    x: 0,
    y: 0,
  });
  // Saat zoom > 1, pan dibatasi agar konten tidak keluar layar
  assert.deepEqual(clampPreviewPan({ x: 1000, y: -1000 }, 2, 1000, 700), {
    x: 500,
    y: -350,
  });

  assert.equal(
    isGoogleDriveFilePreviewUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/preview'),
    true,
  );
  assert.equal(
    isGoogleDriveFilePreviewUrl('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQr/preview'),
    false,
  );
  assert.equal(
    isGoogleDriveFilePreviewUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view'),
    false,
  );

  const previewSrc =
    fs.readFileSync('src/pages/admin/dokumen/components/dokumen-preview-modal.tsx', 'utf8') +
    '\n' +
    fs.readFileSync('src/pages/admin/dokumen/components/dokumen-preview-stage.tsx', 'utf8');
  assert.match(previewSrc, /gdrive-preview-popout-shield/);
  assert.match(previewSrc, /gdrive-preview-fab-zoom-controls/);
  assert.match(previewSrc, /gdrive-preview-fab-zoom-in/);
  assert.match(previewSrc, /gdrive-preview-fab-zoom-out/);
  assert.match(previewSrc, /gdrive-preview-fab-zoom-reset/);
  assert.match(previewSrc, /addEventListener\('wheel',\s*handleWheel/);
  assert.match(previewSrc, /addEventListener\('touchmove',\s*handleTouchMove/);
  assert.match(previewSrc, /computePinchZoomScale/);
  assert.match(previewSrc, /computeWheelZoomScale/);

  const detailSrc = fs.readFileSync(
    'src/pages/admin/dokumen/detail/route.tsx',
    'utf8',
  );
  assert.match(detailSrc, /<DokumenPreviewZoomStage/);
  assert.match(detailSrc, /<GoogleDrivePopoutShield/);
  assert.match(detailSrc, /onZoomIn=\{zoomController\.zoomIn\}/);
});


