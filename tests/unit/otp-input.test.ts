import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyOtp,
  isOtpComplete,
  isValidOtpEmail,
  joinOtpDigits,
  OTP_LENGTH,
  pasteOtpValue,
  updateOtpDigit,
} from '@/lib/keamanan/otp-input';

test('isValidOtpEmail memvalidasi format email dasar dengan benar', () => {
  assert.equal(isValidOtpEmail('user@geosales.my.id'), true);
  assert.equal(isValidOtpEmail('  nama.lengkap@gmail.com  '), true);
  assert.equal(isValidOtpEmail(''), false);
  assert.equal(isValidOtpEmail('bukan-email'), false);
  assert.equal(isValidOtpEmail('tanpa@domain'), false);
  assert.equal(isValidOtpEmail('spasi di@email.com'), false);
});

test('updateOtpDigit memfilter non-angka, mengisi kotak, dan memindahkan fokus ke kotak berikutnya', () => {
  const empty = createEmptyOtp();
  assert.equal(empty.length, OTP_LENGTH);

  const first = updateOtpDigit(empty, 0, 'a5');
  assert.deepEqual(first.digits, ['5', '', '', '']);
  assert.equal(first.nextFocusIndex, 1);

  const second = updateOtpDigit(first.digits, 1, '8');
  assert.deepEqual(second.digits, ['5', '8', '', '']);
  assert.equal(second.nextFocusIndex, 2);

  const clear = updateOtpDigit(second.digits, 1, '');
  assert.deepEqual(clear.digits, ['5', '', '', '']);
  assert.equal(clear.nextFocusIndex, 1);
});

test('pasteOtpValue menyebarkan 4 digit ke semua kotak dan isOtpComplete memeriksa kelengkapan', () => {
  const empty = createEmptyOtp();
  const pasted = pasteOtpValue(empty, 2, '12-34');
  assert.deepEqual(pasted.digits, ['1', '2', '3', '4']);
  assert.equal(pasted.nextFocusIndex, 3);
  assert.equal(joinOtpDigits(pasted.digits), '1234');
  assert.equal(isOtpComplete(pasted.digits), true);

  const partial = pasteOtpValue(empty, 1, '90');
  assert.deepEqual(partial.digits, ['', '9', '0', '']);
  assert.equal(partial.nextFocusIndex, 3);
  assert.equal(isOtpComplete(partial.digits), false);

  const ignored = pasteOtpValue(partial.digits, 1, 'abcd');
  assert.deepEqual(ignored.digits, ['', '9', '0', '']);
});
