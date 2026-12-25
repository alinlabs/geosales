import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEntityHistoryNote,
  createSentDocumentRecord,
  formatDocumentByteSize,
  sanitizeExternalDocumentUrl,
  sanitizeSafeWebsiteUrl,
  sortSentDocumentsLatestFirst,
} from '../../src/pages/admin/database/lib/database-detail-helpers';

test('sanitizeExternalDocumentUrl hanya mengizinkan http dan https', () => {
  assert.equal(
    sanitizeExternalDocumentUrl('https://drive.google.com/file/d/123'),
    'https://drive.google.com/file/d/123',
  );
  assert.equal(sanitizeExternalDocumentUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalDocumentUrl('bukan-url'), '');
});

test('sanitizeSafeWebsiteUrl menormalkan domain valid dan menolak skema berbahaya', () => {
  assert.equal(
    sanitizeSafeWebsiteUrl('https://suryakarya.co.id'),
    'https://suryakarya.co.id/',
  );
  assert.equal(
    sanitizeSafeWebsiteUrl('suryakarya.co.id'),
    'https://suryakarya.co.id/',
  );
  assert.equal(sanitizeSafeWebsiteUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeWebsiteUrl('data:text/html,hi'), '');
});

test('formatDocumentByteSize memformat ukuran berkas dengan tepat', () => {
  assert.equal(formatDocumentByteSize(0), '');
  assert.equal(formatDocumentByteSize(512), '512 B');
  assert.equal(formatDocumentByteSize(2048), '2.0 KB');
  assert.equal(formatDocumentByteSize(1024 * 1024 * 2.5), '2.50 MB');
});

test('createSentDocumentRecord dan sortSentDocumentsLatestFirst bekerja akurat', () => {
  const invalid = createSentDocumentRecord({
    namaBerkas: 'a',
    kategoriDokumen: 'Penawaran',
    tanggalKirim: '2026-12-10',
    dikirimOlehNama: 'Admin',
  });
  assert.equal(invalid.ok, false);

  const badUrl = createSentDocumentRecord({
    namaBerkas: 'Proposal',
    kategoriDokumen: 'Penawaran',
    tanggalKirim: '2026-12-10',
    tautanEksternal: 'ftp://example.com/file.pdf',
    dikirimOlehNama: 'Admin',
  });
  assert.equal(badUrl.ok, false);

  const first = createSentDocumentRecord({
    namaBerkas: 'Penawaran Awal',
    kategoriDokumen: 'Penawaran',
    tanggalKirim: '2026-12-01',
    tautanEksternal: 'https://example.com/awal.pdf',
    dikirimOlehNama: 'Admin',
    nowIso: '2026-12-01T10:00:00.000Z',
  });
  const second = createSentDocumentRecord({
    namaBerkas: 'MOU Final',
    kategoriDokumen: 'MOU / Kontrak',
    tanggalKirim: '2026-12-12',
    tautanEksternal: 'https://example.com/mou.pdf',
    dikirimOlehNama: 'Admin',
    nowIso: '2026-12-12T10:00:00.000Z',
  });

  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (first.ok && second.ok) {
    const sorted = sortSentDocumentsLatestFirst([first.record, second.record]);
    assert.equal(sorted[0]?.namaBerkas, 'MOU Final');
    assert.equal(sorted[1]?.namaBerkas, 'Penawaran Awal');
  }
});

test('createEntityHistoryNote memvalidasi panjang judul dan detail', () => {
  assert.equal(
    createEntityHistoryNote({
      judul: 'Hi',
      detail: 'Keterangan cukup panjang',
      kategori: 'Follow-up',
      olehNama: 'Admin',
    }).ok,
    false,
  );
  const okRes = createEntityHistoryNote({
    judul: 'Follow-up Proposal',
    detail: 'Klien meminta revisi jadwal instalasi minggu depan.',
    kategori: 'Follow-up',
    olehNama: 'Admin',
  });
  assert.equal(okRes.ok, true);
});
