import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPersianDateTime,
  gregorianDateForPersian,
  persianDateTimeParts,
  persianDateTimeToIso,
  persianMonthLength,
  persianMonthStartWeekday,
  shiftPersianMonth,
} from '../src/date/persian.js';

await test('Jalali admin date round-trips through Tehran time and UTC', () => {
  const value = {
    year: 1405,
    month: 7,
    day: 2,
    hour: 12,
    minute: 0,
  };
  const iso = persianDateTimeToIso(value);
  assert.equal(iso, '2026-09-24T08:30:00.000Z');
  assert.deepEqual(persianDateTimeParts(iso), value);
});

await test('Jalali conversion covers Persian month boundaries and leap Esfand', () => {
  assert.equal(gregorianDateForPersian(1405, 1, 1).toISOString(), '2026-03-21T00:00:00.000Z');
  assert.equal(persianMonthLength(1405, 1), 31);
  assert.equal(persianMonthLength(1405, 7), 30);
  assert.equal(persianMonthLength(1404, 12), 29);
  assert.equal(persianMonthLength(1403, 12), 30);
  assert.throws(() => gregorianDateForPersian(1404, 12, 30), /Invalid Persian date/);
});

await test('Jalali month navigation stays correct around year boundaries', () => {
  assert.deepEqual(shiftPersianMonth(1405, 1, -1), { year: 1404, month: 12 });
  assert.deepEqual(shiftPersianMonth(1405, 12, 1), { year: 1406, month: 1 });
  assert.equal(persianMonthStartWeekday(1405, 1), 0);
});

await test('Jalali admin formatting is explicitly Persian calendar', () => {
  const formatted = formatPersianDateTime('2026-09-24T08:30:00.000Z');
  assert.match(formatted, /۱۴۰۵/);
  assert.match(formatted, /مهر/);
  assert.match(formatted, /۱۲:۰۰/);
});
