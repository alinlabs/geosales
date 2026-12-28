import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampNumericValue,
  computeCaretPositionFromDigitCount,
  formatGroupedNumber,
  parseGroupedNumber,
  sanitizeDigits,
  stepNumericValue,
} from '../../src/lib/utilitas/number-input';

test('sanitizeDigits strips symbols and trims leading zeros cleanly', () => {
  assert.equal(sanitizeDigits(''), '');
  assert.equal(sanitizeDigits('abc'), '');
  assert.equal(sanitizeDigits('0'), '0');
  assert.equal(sanitizeDigits('000'), '0');
  assert.equal(sanitizeDigits('0012500'), '12500');
  assert.equal(sanitizeDigits('Rp 12.500.000'), '12500000');
});

test('formatGroupedNumber formats Rupiah values with dot thousand separators', () => {
  assert.equal(formatGroupedNumber(''), '');
  assert.equal(formatGroupedNumber(null), '');
  assert.equal(formatGroupedNumber(undefined), '');
  assert.equal(formatGroupedNumber(0), '0');
  assert.equal(formatGroupedNumber('1000'), '1.000');
  assert.equal(formatGroupedNumber(12500000), '12.500.000');
  assert.equal(formatGroupedNumber('1234567890'), '1.234.567.890');
  assert.equal(formatGroupedNumber('1250000', ','), '1,250,000');
});

test('parseGroupedNumber returns clean numeric integers', () => {
  assert.equal(parseGroupedNumber(''), 0);
  assert.equal(parseGroupedNumber('12.500.000'), 12500000);
  assert.equal(parseGroupedNumber('1,250,000'), 1250000);
});

test('clampNumericValue and stepNumericValue enforce bounds cleanly', () => {
  assert.equal(clampNumericValue(-5, 0, 100), 0);
  assert.equal(clampNumericValue(125, 0, 100), 100);
  assert.equal(clampNumericValue(42, 0, 100), 42);

  assert.equal(stepNumericValue(0, -1, { step: 1, min: 0, max: 100 }), 0);
  assert.equal(stepNumericValue(0, 1, { step: 1, min: 0, max: 100 }), 1);
  assert.equal(stepNumericValue(95, 1, { step: 10, min: 0, max: 100 }), 100);
  assert.equal(stepNumericValue(5, -1, { step: 10, min: 0, max: 100 }), 0);
  assert.equal(stepNumericValue(0.1, 1, { step: 0.2, min: 0, max: 1 }), 0.3);
});

test('computeCaretPositionFromDigitCount preserves cursor across separators', () => {
  assert.equal(computeCaretPositionFromDigitCount('1.234.567', 0), 0);
  assert.equal(computeCaretPositionFromDigitCount('1.234.567', 1), 1);
  assert.equal(computeCaretPositionFromDigitCount('1.234.567', 2), 3);
  assert.equal(computeCaretPositionFromDigitCount('1.234.567', 4), 5);
  assert.equal(computeCaretPositionFromDigitCount('1.234.567', 7), 9);
});
