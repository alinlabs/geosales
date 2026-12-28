import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGoogleEmbedUrl,
  buildGoogleViewUrl,
  createDefaultSheetData,
  extractGoogleFileId,
  getDokumenTipeLabel,
  getSheetColumnLabel,
  normalizeSheetData,
  sheetDataToCsv,
  validateGoogleAppsScriptUrl,
  validateGoogleWorkspaceEmbedUrl,
} from '../../src/lib/utilitas/google-workspace';
import {
  formatUploadSize,
  MAX_GDRIVE_FILE_BYTES,
  stripFileExtension,
  validateGdriveUploadFile,
} from '../../src/pages/admin/dokumen/lib/pending-upload-files';

test('validateGoogleAppsScriptUrl allows only https script.google.com and script.googleusercontent.com', () => {
  assert.equal(
    validateGoogleAppsScriptUrl(
      'https://script.google.com/macros/s/AKfycbx123456/exec',
    ),
    'https://script.google.com/macros/s/AKfycbx123456/exec',
  );
  assert.equal(
    validateGoogleAppsScriptUrl(
      'https://script.googleusercontent.com/macros/echo?user_content_key=abc',
    ),
    'https://script.googleusercontent.com/macros/echo?user_content_key=abc',
  );
  assert.equal(
    validateGoogleAppsScriptUrl('http://script.google.com/macros/s/abc/exec'),
    '',
  );
  assert.equal(
    validateGoogleAppsScriptUrl('https://evil.example.com/macros/s/abc/exec'),
    '',
  );
  assert.equal(validateGoogleAppsScriptUrl('javascript:alert(1)'), '');
  assert.equal(validateGoogleAppsScriptUrl(''), '');
  assert.equal(validateGoogleAppsScriptUrl(undefined), '');
});

test('extractGoogleFileId extracts valid IDs from Docs, Sheets, and Drive URLs', () => {
  assert.equal(
    extractGoogleFileId(
      'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123/edit',
    ),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz123',
  );
  assert.equal(
    extractGoogleFileId(
      'https://docs.google.com/spreadsheets/d/1SheetId_9876543210/edit#gid=0',
    ),
    '1SheetId_9876543210',
  );
  assert.equal(
    extractGoogleFileId(
      'https://drive.google.com/file/d/1DriveFileId-ABCDEF1234/view',
    ),
    '1DriveFileId-ABCDEF1234',
  );
  assert.equal(
    extractGoogleFileId('https://drive.google.com/open?id=1OpenParamId12345'),
    '1OpenParamId12345',
  );
  assert.equal(
    extractGoogleFileId('https://evil.example.com/document/d/1AbCdEfGhIjKl123'),
    null,
  );
  assert.equal(extractGoogleFileId('http://docs.google.com/document/d/1234567890'), null);
});

test('validateGoogleWorkspaceEmbedUrl enforces host, protocol, path, and expected kind', () => {
  const docRes = validateGoogleWorkspaceEmbedUrl(
    'https://docs.google.com/document/d/1DocTestId_123456/edit',
    'docs',
  );
  assert.equal(docRes.ok, true);
  if (docRes.ok) {
    assert.equal(docRes.kind, 'docs');
    assert.equal(
      docRes.embedUrl,
      'https://docs.google.com/document/d/1DocTestId_123456/edit',
    );
    assert.equal(
      docRes.url,
      'https://docs.google.com/document/d/1DocTestId_123456/edit',
    );
  }

  const sheetRes = validateGoogleWorkspaceEmbedUrl(
    'https://docs.google.com/spreadsheets/d/1SheetTestId_123456/edit?usp=sharing',
    'sheets',
  );
  assert.equal(sheetRes.ok, true);
  if (sheetRes.ok) {
    assert.equal(sheetRes.kind, 'sheets');
    assert.equal(
      sheetRes.embedUrl,
      'https://docs.google.com/spreadsheets/d/1SheetTestId_123456/edit',
    );
  }

  const mismatch = validateGoogleWorkspaceEmbedUrl(
    'https://docs.google.com/document/d/1DocTestId_123456/edit',
    'sheets',
  );
  assert.equal(mismatch.ok, false);

  const nonGoogle = validateGoogleWorkspaceEmbedUrl(
    'https://evil.example.com/document/d/1DocTestId_123456/edit',
    'docs',
  );
  assert.equal(nonGoogle.ok, false);

  const jsUrl = validateGoogleWorkspaceEmbedUrl('javascript:alert(1)', 'docs');
  assert.equal(jsUrl.ok, false);

  const dataUrl = validateGoogleWorkspaceEmbedUrl('data:text/html,<h1>x</h1>', 'docs');
  assert.equal(dataUrl.ok, false);
});

test('buildGoogleEmbedUrl and buildGoogleViewUrl reject invalid IDs', () => {
  assert.equal(buildGoogleEmbedUrl('bad', 'docs'), '');
  assert.equal(buildGoogleViewUrl('bad', 'sheets'), '');
  assert.equal(
    buildGoogleEmbedUrl('1ValidFileId_12345', 'file'),
    'https://drive.google.com/file/d/1ValidFileId_12345/preview',
  );
  assert.equal(
    buildGoogleViewUrl('1ValidFileId_12345', 'file'),
    'https://drive.google.com/file/d/1ValidFileId_12345/view',
  );
});

test('getDokumenTipeLabel returns user-friendly Indonesian labels', () => {
  assert.equal(getDokumenTipeLabel('docs'), 'Google Docs');
  assert.equal(getDokumenTipeLabel('sheets'), 'Google Sheets');
  assert.equal(getDokumenTipeLabel('file'), 'File');
  assert.equal(getDokumenTipeLabel(undefined), 'File');
});

test('getSheetColumnLabel generates Excel/Sheets style column headers', () => {
  assert.equal(getSheetColumnLabel(0), 'A');
  assert.equal(getSheetColumnLabel(25), 'Z');
  assert.equal(getSheetColumnLabel(26), 'AA');
  assert.equal(getSheetColumnLabel(27), 'AB');
});

test('createDefaultSheetData and normalizeSheetData enforce rectangular grid bounds', () => {
  const def = createDefaultSheetData(4, 3);
  assert.equal(def.length, 4);
  assert.equal(def[0]?.length, 3);

  const norm = normalizeSheetData([['A', 123], ['B', null, 'C', 'D']], 3, 2);
  assert.equal(norm.length, 3);
  assert.equal(norm[0]?.length, 4);
  assert.deepEqual(norm[0], ['A', '123', '', '']);
  assert.deepEqual(norm[1], ['B', '', 'C', 'D']);
  assert.deepEqual(norm[2], ['', '', '', '']);
});

test('sheetDataToCsv escapes commas, quotes, and newlines properly', () => {
  const csv = sheetDataToCsv([
    ['Item', 'Catatan', 'Harga'],
    ['Printer "Pro"', 'A, B', '1500000'],
    ['Kertas', 'Baris 1\nBaris 2', '50000'],
  ]);
  assert.equal(
    csv,
    'Item,Catatan,Harga\r\n"Printer ""Pro""","A, B",1500000\r\nKertas,"Baris 1\nBaris 2",50000',
  );
});

test('stripFileExtension, formatUploadSize, and validateGdriveUploadFile handle single and bulk uploads', () => {
  assert.equal(stripFileExtension('Akta Perubahan PT GMG.pdf'), 'Akta Perubahan PT GMG');
  assert.equal(stripFileExtension('archive.tar.gz'), 'archive.tar');
  assert.equal(stripFileExtension('README'), 'README');
  assert.equal(stripFileExtension('.env'), '.env');

  assert.equal(formatUploadSize(0), '0 KB');
  assert.equal(formatUploadSize(512), '512 B');
  assert.equal(formatUploadSize(2048), '2.0 KB');
  assert.equal(formatUploadSize(2 * 1024 * 1024), '2.00 MB');

  assert.deepEqual(validateGdriveUploadFile({ name: 'a.pdf', size: 1024 }), {
    ok: true,
  });
  assert.equal(validateGdriveUploadFile({ name: 'empty.pdf', size: 0 }).ok, false);
  assert.equal(
    validateGdriveUploadFile({ name: 'huge.pdf', size: MAX_GDRIVE_FILE_BYTES + 1 }).ok,
    false,
  );
});
