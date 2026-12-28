import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterComboboxOptions,
  findComboboxOptionByValue,
  resolveComboboxHighlightIndex,
  type ComboboxOption,
} from '../../src/lib/utilitas/combobox';

const SAMPLE_OPTIONS: ComboboxOption[] = [
  { value: 'semua', label: 'Semua Status' },
  { value: 'belum', label: 'Belum Mulai' },
  { value: 'proses', label: 'Sedang Berjalan' },
  { value: 'tercapai', label: 'Tercapai' },
];

test('filterComboboxOptions returns all options for empty or whitespace query', () => {
  assert.equal(filterComboboxOptions(SAMPLE_OPTIONS, '').length, 4);
  assert.equal(filterComboboxOptions(SAMPLE_OPTIONS, '   ').length, 4);
});

test('filterComboboxOptions filters case-insensitively by label and value', () => {
  const byLabel = filterComboboxOptions(SAMPLE_OPTIONS, 'berjalan');
  assert.deepEqual(
    byLabel.map((o) => o.value),
    ['proses'],
  );

  const byValue = filterComboboxOptions(SAMPLE_OPTIONS, 'belum');
  assert.deepEqual(
    byValue.map((o) => o.value),
    ['belum'],
  );
});

test('findComboboxOptionByValue finds matching option or undefined', () => {
  assert.equal(
    findComboboxOptionByValue(SAMPLE_OPTIONS, 'proses')?.label,
    'Sedang Berjalan',
  );
  assert.equal(findComboboxOptionByValue(SAMPLE_OPTIONS, 'unknown'), undefined);
  assert.equal(findComboboxOptionByValue(SAMPLE_OPTIONS, undefined), undefined);
});

test('resolveComboboxHighlightIndex wraps cleanly on next/prev/first/last', () => {
  assert.equal(resolveComboboxHighlightIndex(-1, 4, 'next'), 0);
  assert.equal(resolveComboboxHighlightIndex(3, 4, 'next'), 0);
  assert.equal(resolveComboboxHighlightIndex(0, 4, 'prev'), 3);
  assert.equal(resolveComboboxHighlightIndex(2, 4, 'prev'), 1);
  assert.equal(resolveComboboxHighlightIndex(2, 4, 'first'), 0);
  assert.equal(resolveComboboxHighlightIndex(0, 4, 'last'), 3);
  assert.equal(resolveComboboxHighlightIndex(0, 0, 'next'), -1);
});
