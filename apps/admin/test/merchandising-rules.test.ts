import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMerchandisingRules } from '../src/merchandising/merchandising-rules-input.js';

await test('merchandising rule parser maps pin and boost without score blending', () => {
  const parsed = parseMerchandisingRules(
    [
      '00000000-0000-4000-8000-000000000001,pin,2',
      '00000000-0000-4000-8000-000000000002,boost,150',
    ].join('\n'),
  );
  assert.deepEqual(parsed, [
    {
      productId: '00000000-0000-4000-8000-000000000001',
      action: 'pin',
      position: 2,
      priority: 0,
    },
    {
      productId: '00000000-0000-4000-8000-000000000002',
      action: 'boost',
      position: null,
      priority: 150,
    },
  ]);
});

await test('merchandising rule parser rejects duplicate products and pin positions', () => {
  assert.throws(() =>
    parseMerchandisingRules(
      [
        '00000000-0000-4000-8000-000000000001,pin,1',
        '00000000-0000-4000-8000-000000000001,boost,2',
      ].join('\n'),
    ),
  );
  assert.throws(() =>
    parseMerchandisingRules(
      [
        '00000000-0000-4000-8000-000000000001,pin,1',
        '00000000-0000-4000-8000-000000000002,pin,1',
      ].join('\n'),
    ),
  );
});
