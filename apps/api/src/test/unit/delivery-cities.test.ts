import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryCities } from '../../modules/geo/delivery-cities.js';
const city = (id: string, name_fa: string, district_id = 'd') => ({
  id,
  name_fa,
  province_id: 'p',
  county_id: 'c',
  district_id,
});
await test('delivery city list omits proven numbered zones without removing genuine cities or ambiguous names', () => {
  const rows = [
    city('1', 'اسلامشهر'),
    city('2', 'اسلام‌شهر1'),
    city('3', 'اسلام‌شهر۲'),
    city('4', 'شهر جدید ۱'),
    city('5', 'اسلامشهر3', 'other'),
  ];
  assert.deepEqual(
    deliveryCities(rows).map((x) => x.id),
    ['1', '4', '5'],
  );
  assert.equal(rows.length, 5);
  assert.deepEqual(
    deliveryCities([city('1', 'اسلامشهر'), city('2', 'اسلام شهر'), city('3', 'اسلامشهر1')]).map(
      (x) => x.id,
    ),
    ['1', '2', '3'],
  );
});
