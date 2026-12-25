import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_IMAGE_MAX_DIMENSION,
  DEFAULT_IMAGE_WEBP_QUALITY,
  MAX_IMAGE_WEBP_QUALITY,
  MIN_IMAGE_WEBP_QUALITY,
  buildWebpFileName,
  calculateResizedDimensions,
  clampCompressionPrefs,
  estimateCompressionSavings,
  formatCompressionSummary,
  isCompressibleImageMime,
} from '../../src/lib/utilitas/image-compression';

test('calculateResizedDimensions menjaga rasio aspek dan membatasi sisi terpanjang ke 1080px', () => {
  const landscape = calculateResizedDimensions(4000, 3000, DEFAULT_IMAGE_MAX_DIMENSION);
  assert.deepEqual(landscape, { width: 1080, height: 810, resized: true });
  assert.ok(Math.abs(landscape.width / landscape.height - 4 / 3) < 0.01);

  const portrait = calculateResizedDimensions(2160, 3840, DEFAULT_IMAGE_MAX_DIMENSION);
  assert.deepEqual(portrait, { width: 608, height: 1080, resized: true });
  assert.ok(Math.abs(portrait.width / portrait.height - 9 / 16) < 0.01);

  const square = calculateResizedDimensions(2500, 2500, 1080);
  assert.deepEqual(square, { width: 1080, height: 1080, resized: true });
});

test('calculateResizedDimensions tidak memperbesar gambar kecil (no upscale)', () => {
  const small = calculateResizedDimensions(800, 600, 1080);
  assert.deepEqual(small, { width: 800, height: 600, resized: false });

  const exact = calculateResizedDimensions(1080, 720, 1080);
  assert.deepEqual(exact, { width: 1080, height: 720, resized: false });
});

test('clampCompressionPrefs membatasi rentang kualitas seekbar dan default aman', () => {
  assert.deepEqual(clampCompressionPrefs(null), {
    enabled: true,
    maxDimensionPx: DEFAULT_IMAGE_MAX_DIMENSION,
    qualityPercent: DEFAULT_IMAGE_WEBP_QUALITY,
  });

  const low = clampCompressionPrefs({ enabled: false, qualityPercent: 10, maxDimensionPx: 100 });
  assert.equal(low.enabled, false);
  assert.equal(low.qualityPercent, MIN_IMAGE_WEBP_QUALITY);
  assert.equal(low.maxDimensionPx, 480);

  const high = clampCompressionPrefs({ enabled: true, qualityPercent: 99, maxDimensionPx: 5000 });
  assert.equal(high.qualityPercent, MAX_IMAGE_WEBP_QUALITY);
  assert.equal(high.maxDimensionPx, 1920);
});

test('isCompressibleImageMime mendukung jpeg/png/webp dan melewati gif animasi', () => {
  assert.equal(isCompressibleImageMime('image/jpeg'), true);
  assert.equal(isCompressibleImageMime('image/png'), true);
  assert.equal(isCompressibleImageMime('image/webp'), true);
  assert.equal(isCompressibleImageMime('image/gif'), false);
  assert.equal(isCompressibleImageMime('application/pdf'), false);
});

test('buildWebpFileName menormalisasi nama berkas dan ekstensi ke .webp', () => {
  assert.equal(buildWebpFileName('Foto Lapangan #1.JPG'), 'Foto_Lapangan_1.webp');
  assert.equal(buildWebpFileName('../dir/nota pembelian.png'), 'nota_pembelian.webp');
  assert.match(buildWebpFileName(''), /^gambar_\d+\.webp$/);
});

test('estimateCompressionSavings dan formatCompressionSummary memberi informasi akurat', () => {
  assert.deepEqual(estimateCompressionSavings(1000, 250), {
    savedBytes: 750,
    savedPercent: 75,
  });
  assert.deepEqual(estimateCompressionSavings(500, 600), {
    savedBytes: 0,
    savedPercent: 0,
  });

  const summary = formatCompressionSummary({
    compressed: true,
    originalWidth: 4000,
    originalHeight: 3000,
    outputWidth: 1080,
    outputHeight: 810,
    originalBytes: 2_000_000,
    outputBytes: 180_000,
    savedBytes: 1_820_000,
    savedPercent: 91,
    outputMimeType: 'image/webp',
    outputFileName: 'foto.webp',
  });
  assert.match(summary, /Optimal WebP/);
  assert.match(summary, /hemat 91%/);
  assert.match(summary, /1080×810px/);
});
