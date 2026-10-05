import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsPath, analyticsProperties } from '../../modules/analytics/privacy.js';

await test('analytics drops query/fragment and unapproved free-text properties', () => {
  assert.equal(analyticsPath('/search?q=09121234567#email'), '/search');
  assert.deepEqual(
    analyticsProperties({
      q: 'private query',
      label: 'personal information',
      route: '/search?q=private',
      itemCount: 2,
      quantity: -1,
      totalIrr: '12000',
      step: 'details_completed',
      note: 'private checkout note',
    }),
    { itemCount: 2, totalIrr: '12000', step: 'details_completed' },
  );
});
