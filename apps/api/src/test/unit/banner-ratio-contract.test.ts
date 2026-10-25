import assert from 'node:assert/strict';
import test from 'node:test';
import { document } from '@daromarket/api-contracts';

await test('banner ratios agree across create, patch, Admin and list contracts', () => {
  const expected = [
    '1:5',
    '1:3',
    '1:2',
    '3:4',
    '1:1',
    '16:9',
    '2:1',
    '21:9',
    '3:1',
    '4:3',
    '4:1',
    '5:1',
  ];
  for (const name of [
    'MerchandisingBannerCreate',
    'MerchandisingBannerPatch',
    'MerchandisingBannerAdmin',
    'MerchandisingBannerListItem',
  ] as const) {
    assert.deepEqual(document.components.schemas[name].properties.ratio.enum, expected);
  }
});
