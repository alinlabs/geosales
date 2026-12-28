import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarMonthGrid,
  dateInputToIsoTimestamp,
  formatDisplayDateId,
  isoTimestampToDateInput,
  parseFlexibleDateInput,
  shiftCalendarMonth,
} from '../../src/lib/utilitas/date-input';

test('parseFlexibleDateInput supports all required Indonesian and numeric formats', () => {
  assert.equal(parseFlexibleDateInput('01012026'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('01/01/2026'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('1/1/2026'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('1 januari 2026'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('01 Januari 2026'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('01 Jan 2026'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('01-01-2026'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('010126'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('01.01.2026'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('2026-01-01'), '2026-01-01');
  assert.equal(parseFlexibleDateInput('15 agustus 2026'), '2026-08-15');
  assert.equal(parseFlexibleDateInput('5 mei 26'), '2026-05-05');
  assert.equal(parseFlexibleDateInput('20 des 2026'), '2026-12-20');
  assert.equal(parseFlexibleDateInput('12 okt 26'), '2026-10-12');
});

test('parseFlexibleDateInput rejects impossible dates and handles leap years', () => {
  assert.equal(parseFlexibleDateInput('29/02/2024'), '2024-02-29');
  assert.equal(parseFlexibleDateInput('29/02/2025'), null);
  assert.equal(parseFlexibleDateInput('31/02/2026'), null);
  assert.equal(parseFlexibleDateInput('32012026'), null);
  assert.equal(parseFlexibleDateInput('13/13/2026'), null);
  assert.equal(parseFlexibleDateInput('bukan tanggal'), null);
  assert.equal(parseFlexibleDateInput(''), null);
});

test('formatDisplayDateId outputs DD MMM YYYY in Indonesian short month names', () => {
  assert.equal(formatDisplayDateId('2026-01-01'), '01 Jan 2026');
  assert.equal(formatDisplayDateId('2026-05-09'), '09 Mei 2026');
  assert.equal(formatDisplayDateId('2026-08-17'), '17 Agu 2026');
  assert.equal(formatDisplayDateId('2026-10-28'), '28 Okt 2026');
  assert.equal(formatDisplayDateId('2026-12-31'), '31 Des 2026');
  assert.equal(formatDisplayDateId('invalid'), '');
});

test('buildCalendarMonthGrid builds a 42-cell Monday-first month grid and shiftCalendarMonth rolls years', () => {
  const jan2026 = buildCalendarMonthGrid(2026, 1);
  assert.equal(jan2026.length, 42);
  // 2026-01-01 is Thursday, so Monday-first grid starts on Mon 2025-12-29.
  assert.equal(jan2026[0]?.iso, '2025-12-29');
  assert.equal(jan2026[0]?.inCurrentMonth, false);
  assert.equal(jan2026[3]?.iso, '2026-01-01');
  assert.equal(jan2026[3]?.inCurrentMonth, true);

  assert.deepEqual(shiftCalendarMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(shiftCalendarMonth(2026, 12, 1), { year: 2027, month: 1 });
});

test('isoTimestampToDateInput and dateInputToIsoTimestamp round-trip cleanly in WIB', () => {
  assert.equal(isoTimestampToDateInput('2026-01-01'), '2026-01-01');
  // 2026-12-18T18:30:00Z is 2026-12-19 01:30 WIB
  assert.equal(isoTimestampToDateInput('2026-12-18T18:30:00.000Z'), '2026-12-19');
  assert.equal(isoTimestampToDateInput('invalid'), '');

  // Unchanged date preserves exact original timestamp
  assert.equal(
    dateInputToIsoTimestamp('2026-12-19', '2026-12-18T18:30:00.000Z'),
    '2026-12-18T18:30:00.000Z',
  );

  // Changed date preserves WIB time-of-day (01:30:00 WIB -> 18:30:00Z previous day)
  const changed = dateInputToIsoTimestamp('2026-01-05', '2026-12-18T18:30:00.000Z');
  assert.equal(isoTimestampToDateInput(changed), '2026-01-05');
  assert.equal(changed, '2026-01-04T18:30:00.000Z');
});
