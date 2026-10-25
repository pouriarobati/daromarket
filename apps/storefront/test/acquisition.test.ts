import test from 'node:test';
import assert from 'node:assert/strict';
import { acquisitionProperties } from '../src/analytics/acquisition.ts';

await test('UTM source, medium and campaign override referral inference', () => {
  assert.deepEqual(
    acquisitionProperties(
      'https://daromarket.com/p?utm_source=Instagram&utm_medium=Paid_Social&utm_campaign=Mehr_1405&torob_clid=abc_123',
      'https://google.com/search?q=private',
    ),
    {
      source: 'instagram',
      medium: 'paid_social',
      campaign: 'mehr_1405',
      referrerHost: 'google.com',
      torobClid: 'abc_123',
    },
  );
});

await test('Torob crawler referral and verified click id can be measured without an API', () => {
  assert.deepEqual(acquisitionProperties('https://daromarket.com/product/a?torob_clid=t-987', ''), {
    source: 'torob',
    medium: 'referral',
    torobClid: 't-987',
  });
  assert.deepEqual(
    acquisitionProperties('https://daromarket.com/', 'https://torob.com/p/anything?query=private'),
    { source: 'torob', medium: 'referral', referrerHost: 'torob.com' },
  );
});

await test('organic, direct and internal referrers are classified without URL paths', () => {
  assert.deepEqual(
    acquisitionProperties('https://daromarket.com/', 'https://www.google.com/search?q=sensitive'),
    { source: 'google', medium: 'organic', referrerHost: 'google.com' },
  );
  assert.deepEqual(acquisitionProperties('https://daromarket.com/', ''), {
    source: 'direct',
    medium: 'none',
  });
  assert.deepEqual(
    acquisitionProperties('https://daromarket.com/cart', 'https://www.daromarket.com/p?p=1'),
    { source: 'direct', medium: 'none' },
  );
});

await test('unsafe campaign and click identifiers are dropped', () => {
  assert.deepEqual(
    acquisitionProperties(
      'https://daromarket.com/?utm_source=%3Cscript%3E&utm_campaign=secret%40email.com&torob_clid=evil%2Fid',
      'https://other.example.com/?customer=secret',
    ),
    {
      source: 'other.example.com',
      medium: 'referral',
      referrerHost: 'other.example.com',
    },
  );
});
