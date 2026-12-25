import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATATAN_IMAGE_MAX_BYTES,
  formatFileSizeCompact,
  getNoteImageCount,
  hasValidImageMagicBytes,
  normalizeNoteImages,
  sanitizeImageFileName,
  validateNoteImageFileMeta,
} from '../../src/lib/utilitas/catatan-gambar.ts';
import { formatTanggalSingkatWib } from '../../src/lib/utilitas/tanggal.ts';

test('hasValidImageMagicBytes memverifikasi header biner PNG, JPEG, GIF, dan WebP', () => {
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  assert.equal(hasValidImageMagicBytes(pngBytes, 'image/png'), true);
  assert.equal(hasValidImageMagicBytes(pngBytes, 'image/jpeg'), false);

  const jpegBytes = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  ]);
  assert.equal(hasValidImageMagicBytes(jpegBytes, 'image/jpeg'), true);
  assert.equal(hasValidImageMagicBytes(jpegBytes, 'image/png'), false);

  const gifBytes = new Uint8Array([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00,
  ]);
  assert.equal(hasValidImageMagicBytes(gifBytes, 'image/gif'), true);

  const webpBytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  assert.equal(hasValidImageMagicBytes(webpBytes, 'image/webp'), true);
  assert.equal(hasValidImageMagicBytes(new Uint8Array([1, 2, 3]), 'image/png'), false);
});

test('validateNoteImageFileMeta dan sanitizeImageFileName menolak berkas tidak valid', () => {
  const ok = validateNoteImageFileMeta({
    name: '../../rapat tim!@#.png',
    type: 'image/png',
    size: 1200,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.mimeType, 'image/png');
    assert.equal(ok.safeName.includes('..'), false);
    assert.equal(ok.safeName.includes('/'), false);
    assert.equal(ok.safeName.includes('_'), false);
    assert.equal(ok.safeName, ok.safeName.toLowerCase());
    assert.equal(ok.safeName, 'rapat-tim.png');
  }

  const badType = validateNoteImageFileMeta({
    name: 'script.svg',
    type: 'image/svg+xml',
    size: 500,
  });
  assert.equal(badType.ok, false);

  const tooBig = validateNoteImageFileMeta({
    name: 'foto.jpg',
    type: 'image/jpeg',
    size: CATATAN_IMAGE_MAX_BYTES + 1,
  });
  assert.equal(tooBig.ok, false);

  const empty = validateNoteImageFileMeta({
    name: 'kosong.png',
    type: 'image/png',
    size: 0,
  });
  assert.equal(empty.ok, false);

  const fallbackName = sanitizeImageFileName('..', 'image/webp');
  assert.equal(fallbackName.endsWith('.webp'), true);
  assert.equal(fallbackName.includes('_'), false);
  assert.equal(fallbackName, fallbackName.toLowerCase());
});

test('normalizeNoteImages, getNoteImageCount, dan formatFileSizeCompact bekerja konsisten', () => {
  const normalized = normalizeNoteImages([
    {
      id: 'nimg_1',
      fileName: 'dokumentasi.png',
      mimeType: 'image/png',
      sizeBytes: 2048,
      mediaId: 'note_img_1',
      uploadedAtIso: '2027-01-19T06:00:00.000Z',
    },
    { id: 'invalid_no_source', fileName: 'kosong.png' },
    null,
    {
      id: 'nimg_2',
      fileName: 'eksternal.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1500000,
      url: 'https://ik.imagekit.io/demo/eksternal.jpg',
      uploadedAtIso: '2027-01-19T06:05:00.000Z',
    },
  ]);

  assert.equal(normalized.length, 2);
  assert.equal(getNoteImageCount({ gambar: normalized }), 2);
  assert.equal(getNoteImageCount({}), 0);
  assert.equal(formatFileSizeCompact(2048), '2.0 KB');
  assert.equal(formatFileSizeCompact(1572864), '1.5 MB');
  assert.equal(formatFileSizeCompact(512), '512 B');
});

test('formatTanggalSingkatWib memformat tanggal YYYY-MM-DD dan ISO menjadi format ringkas seperti 19 Jan 2027', () => {
  assert.equal(formatTanggalSingkatWib('2027-01-19'), '19 Jan 2027');
  assert.equal(formatTanggalSingkatWib('2026-12-19'), '19 Des 2026');
  assert.equal(
    formatTanggalSingkatWib('2027-01-19T06:53:00.000Z'),
    '19 Jan 2027',
  );
  assert.equal(formatTanggalSingkatWib(''), '-');
  assert.equal(formatTanggalSingkatWib(null), '-');
});
