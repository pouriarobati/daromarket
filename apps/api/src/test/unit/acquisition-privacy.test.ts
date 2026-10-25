import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsProperties } from '../../modules/analytics/privacy.js';

await test('first-party acquisition only retains bounded source dimensions', () => {
  assert.deepEqual(
    analyticsProperties({
      source: 'Torob',
      medium: 'Referral',
      campaign: 'Autumn_1405',
      campaignContent: 'Banner_3',
      referrerHost: 'torob.com',
      torobClid: 'Abc-123',
      fullReferrer: 'https://torob.com/search?q=medical-private',
      normalizedQuery: 'private medical details',
    }),
    {
      source: 'torob',
      medium: 'referral',
      campaign: 'autumn_1405',
      campaignContent: 'banner_3',
      referrerHost: 'torob.com',
      torobClid: 'Abc-123',
    },
  );
});

await test('source attribution rejects unsafe values and never persists a raw URL', () => {
  assert.deepEqual(
    analyticsProperties({
      source: '<script>',
      medium: 'A'.repeat(100),
      campaign: 'email@example.com',
      referrerHost: 'site.example.com/p?private=yes',
      torobClid: 'bad/id',
      path: '/product/private',
    }),
    {},
  );
});
