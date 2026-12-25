import assert from 'node:assert/strict';
import test from 'node:test';
import { extractConcisePreview } from '../../src/lib/utilitas/ringkasan.ts';

test('extractConcisePreview mengembalikan teks utuh bila panjang berada di bawah batas', () => {
  const short = 'Layanan pemasaran digital dan direct sales untuk perusahaan.';
  const res = extractConcisePreview(short, 120);
  assert.equal(res.preview, short);
  assert.equal(res.hasMore, false);
});

test('extractConcisePreview memotong rapi pada kalimat pertama jika masih panjang keseluruhan', () => {
  const multiSentence =
    'GMG menghubungkan kebutuhan bisnis dengan tenaga penjualan berpengalaman dan kanal iklan terukur. Selanjutnya kami memantau laporan kinerja secara berkala sesuai kontrak kerja sama yang disepakati bersama klien.';
  const res = extractConcisePreview(multiSentence, 120);
  assert.equal(
    res.preview,
    'GMG menghubungkan kebutuhan bisnis dengan tenaga penjualan berpengalaman dan kanal iklan terukur.',
  );
  assert.equal(res.hasMore, true);
});

test('extractConcisePreview memotong di batas kata tanpa kata terpotong untuk kalimat tunggal sangat panjang', () => {
  const longSingle =
    'Pengembangan perangkat lunak kustom dan otomasi alur kerja perusahaan yang dibangun secara bertahap bersama tim operasional klien agar seluruh proses berjalan rapi tanpa ketergantungan dokumen manual';
  const res = extractConcisePreview(longSingle, 95);
  assert.equal(res.hasMore, true);
  assert.ok(res.preview.endsWith('…'));
  assert.ok(res.preview.length <= 97);
});
