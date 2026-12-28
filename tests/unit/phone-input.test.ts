import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractIndonesiaNationalDigits,
  formatIndonesiaPhoneDisplay,
  formatIndonesiaPhoneWithCode,
  normalizeIndonesiaPhoneForStorage,
} from '../../src/lib/utilitas/number-input';
import { normalizePhoneInput } from '../../src/lib/validasi/kontak';

test('extractIndonesiaNationalDigits menghapus +62, 62, 0 awal dan semua simbol non-angka', () => {
  assert.equal(extractIndonesiaNationalDigits('0812-3456-7890'), '81234567890');
  assert.equal(extractIndonesiaNationalDigits('+62 812 3456 7890'), '81234567890');
  assert.equal(extractIndonesiaNationalDigits('6281234567890'), '81234567890');
  assert.equal(extractIndonesiaNationalDigits('(021) 789-4410'), '217894410');
  assert.equal(extractIndonesiaNationalDigits('+62'), '');
  assert.equal(extractIndonesiaPhoneEmpty('0'), '');
});

function extractIndonesiaPhoneEmpty(raw: string): string {
  return extractIndonesiaNationalDigits(raw);
}

test('formatIndonesiaPhoneDisplay memakai 3 digit pertama lalu strip tiap 4 digit (8xx-xxxx-xxxx-...)', () => {
  assert.equal(formatIndonesiaPhoneDisplay('812'), '812');
  assert.equal(formatIndonesiaPhoneDisplay('8123'), '812-3');
  assert.equal(formatIndonesiaPhoneDisplay('81234567890'), '812-3456-7890');
  assert.equal(
    formatIndonesiaPhoneDisplay('081234567890123'),
    '812-3456-7890-123',
  );
  assert.equal(
    formatIndonesiaPhoneDisplay('+62 812 3456 7890 1234 5678'),
    '812-3456-7890-1234-5678',
  );
});

test('normalizeIndonesiaPhoneForStorage dan normalizePhoneInput menyimpan angka murni 62xxx tanpa strip atau simbol', () => {
  assert.equal(normalizeIndonesiaPhoneForStorage('0812-3456-7890'), '6281234567890');
  assert.equal(
    normalizeIndonesiaPhoneForStorage('+62 812-3456-7890'),
    '6281234567890',
  );
  assert.equal(normalizeIndonesiaPhoneForStorage('(021) 789-4410'), '62217894410');
  assert.equal(normalizeIndonesiaPhoneForStorage('6281190247700'), '6281190247700');
  assert.equal(normalizeIndonesiaPhoneForStorage(''), '');
  assert.equal(normalizePhoneInput('+62 812 3456 7890'), '6281234567890');
  assert.equal(formatIndonesiaPhoneWithCode('6281234567890'), '+62 812-3456-7890');
  assert.equal(formatIndonesiaPhoneWithCode(''), '');
});
