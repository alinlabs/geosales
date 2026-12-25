import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImageKitFileName,
  buildImageKitSearchQuery,
  extractCanonicalImageKitPath,
  extractImageKitFolderAndName,
  getImageKitExtension,
  isImageKitUrl,
  normalizeImageKitDeleteBatch,
  normalizeImageKitDeleteTarget,
  slugifyImageKitSegment,
} from '../../src/lib/utilitas/imagekit-crud.ts';

describe('imagekit-crud helper', () => {
  it('mengenali URL ImageKit bawaan dan custom endpoint', () => {
    assert.equal(
      isImageKitUrl('https://ik.imagekit.io/gmg/catatan/foto.webp'),
      true,
    );
    assert.equal(
      isImageKitUrl('https://cdn.example.com/catatan/foto.webp'),
      false,
    );
    assert.equal(
      isImageKitUrl(
        'https://cdn.example.com/media/catatan/foto.webp',
        'https://cdn.example.com/media',
      ),
      true,
    );
    assert.equal(isImageKitUrl('javascript:alert(1)'), false);
    assert.equal(isImageKitUrl(''), false);
  });

  it('mengekstrak folder dan nama file sambil membuang transform dan query', () => {
    assert.deepEqual(
      extractImageKitFolderAndName(
        'https://ik.imagekit.io/gmg/tr:w-800,f-webp/catatan/2026/foto%20uji.webp?updatedAt=123',
      ),
      { folder: '/catatan/2026', fileName: 'foto uji.webp' },
    );

    assert.deepEqual(
      extractImageKitFolderAndName(
        'https://cdn.example.com/media/bukti/nota.jpg?v=2',
        'https://cdn.example.com/media',
      ),
      { folder: '/bukti', fileName: 'nota.jpg' },
    );

    assert.deepEqual(
      extractImageKitFolderAndName('https://ik.imagekit.io/gmg/root-file.png'),
      { folder: '/', fileName: 'root-file.png' },
    );

    assert.equal(
      extractImageKitFolderAndName('https://other.example.com/a/b.png'),
      null,
    );
  });

  it('membuat searchQuery ImageKit dengan escaping aman', () => {
    assert.equal(
      buildImageKitSearchQuery('foto "uji"\\1.webp', '/catatan/2026/'),
      'name = "foto \\"uji\\"\\\\1.webp" AND path = "/catatan/2026"',
    );
    assert.equal(
      buildImageKitSearchQuery('root.png', '/'),
      'name = "root.png"',
    );
  });

  it('menormalisasi dan menduplikasi target hapus ImageKit', () => {
    assert.deepEqual(
      normalizeImageKitDeleteTarget({
        fileId: 'abc123456',
        url: 'https://ik.imagekit.io/gmg/a/b.webp',
      }),
      {
        fileId: 'abc123456',
        url: 'https://ik.imagekit.io/gmg/a/b.webp',
      },
    );

    // Non-ImageKit URL tanpa fileId dibuang
    assert.equal(
      normalizeImageKitDeleteTarget({
        url: 'https://evil.example.com/img.png',
      }),
      null,
    );

    // URL ImageKit tetap valid meskipun fileId kosong
    assert.deepEqual(
      normalizeImageKitDeleteTarget({
        fileId: 'bad',
        url: 'https://ik.imagekit.io/gmg/keuangan/bukti.jpg',
      }),
      { url: 'https://ik.imagekit.io/gmg/keuangan/bukti.jpg' },
    );

    const batch = normalizeImageKitDeleteBatch([
      { fileId: 'file_123456', url: 'https://ik.imagekit.io/gmg/a.webp' },
      { fileId: 'file_123456', url: 'https://ik.imagekit.io/gmg/a.webp' },
      { url: 'https://other.example.com/skip.png' },
      { url: 'https://ik.imagekit.io/gmg/b.webp' },
    ]);

    assert.equal(batch.length, 2);
    assert.deepEqual(batch[0], {
      fileId: 'file_123456',
      url: 'https://ik.imagekit.io/gmg/a.webp',
    });
    assert.deepEqual(batch[1], {
      url: 'https://ik.imagekit.io/gmg/b.webp',
    });
  });

  it('mengekstrak canonical path tanpa query dan transform', () => {
    assert.equal(
      extractCanonicalImageKitPath(
        'https://ik.imagekit.io/gmg/tr:w-400/Catatan/Foto%201.webp?updatedAt=9',
      ),
      '/gmg/catatan/foto 1.webp',
    );
    assert.equal(extractCanonicalImageKitPath('not-a-url'), '');
  });

  it('menormalisasi slug dan ekstensi ImageKit ke huruf kecil dengan pemisah "-"', () => {
    assert.equal(
      slugifyImageKitSegment('Bukti_Keuangan: DP Proyek #1 (PT GMG)!'),
      'bukti-keuangan-dp-proyek-1-pt-gmg',
    );
    assert.equal(slugifyImageKitSegment('Café & Résumé___2026'), 'cafe-resume-2026');
    assert.equal(getImageKitExtension('image/webp', 'FOTO.JPG'), 'webp');
    assert.equal(getImageKitExtension('image/jpeg', 'IMG_01.JPEG'), 'jpg');
    assert.equal(getImageKitExtension('', 'nota.PNG'), 'png');
    assert.equal(getImageKitExtension('application/octet-stream', 'file.gif'), 'gif');
  });

  it('membuat nama file ImageKit lowercase bertanda "-" sesuai konteks unggahan tanpa "_"', () => {
    const fixedDate = new Date('2026-12-20T06:00:00.000Z');

    const financeNoCtx = buildImageKitFileName({
      ruang: 'keuangan',
      originalName: 'IMG_20261219_WA0001.JPG',
      mimeType: 'image/webp',
      now: fixedDate,
      uniqueSuffix: 'AB_12c',
    });
    assert.equal(financeNoCtx, 'bukti-keuangan-20261220-ab-12c.webp');
    assert.equal(financeNoCtx.includes('_'), false);
    assert.equal(financeNoCtx, financeNoCtx.toLowerCase());

    const financeWithCtx = buildImageKitFileName({
      ruang: 'keuangan',
      contextText: 'DP Proyek Interior Studio!',
      originalName: 'WhatsApp_Image_123.jpeg',
      mimeType: 'image/jpeg',
      now: fixedDate,
      uniqueSuffix: 'x9k2m1',
    });
    assert.equal(
      financeWithCtx,
      'bukti-keuangan-dp-proyek-interior-studio-20261220-x9k2m1.jpg',
    );

    const financeNoDoublePrefix = buildImageKitFileName({
      ruang: 'keuangan',
      contextText: 'Bukti_Keuangan Sewa Kantor',
      mimeType: 'image/png',
      now: fixedDate,
      uniqueSuffix: 'k1m2n3',
    });
    assert.equal(
      financeNoDoublePrefix,
      'bukti-keuangan-sewa-kantor-20261220-k1m2n3.png',
    );

    const noteWithCtx = buildImageKitFileName({
      ruang: 'catatan',
      contextText: 'Notulensi Rapat_Q1',
      mimeType: 'image/webp',
      now: fixedDate,
      uniqueSuffix: 'z0q1w2',
    });
    assert.equal(
      noteWithCtx,
      'lampiran-catatan-notulensi-rapat-q1-20261220-z0q1w2.webp',
    );

    const autoSuffix = buildImageKitFileName({
      ruang: 'catatan',
      mimeType: 'image/webp',
      now: fixedDate,
    });
    assert.match(autoSuffix, /^lampiran-catatan-20261220-[a-z0-9]{6}\.webp$/);
  });
});
