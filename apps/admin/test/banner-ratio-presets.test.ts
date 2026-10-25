import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bannerRatioOptions,
  isBannerRatioPreset,
  previewMaxWidth,
} from '../src/merchandising/banner-ratios.js';

await test('Admin offers width-to-height banner ratios and hides inverted legacy presets', () => {
  assert.deepEqual(
    bannerRatioOptions.map((option) => option.value),
    ['3:1', '4:1', '5:1', '21:9', '2:1', '16:9', '4:3', '1:1'],
  );
  for (const option of bannerRatioOptions) {
    const [width, height] = option.value.split(':').map(Number);
    assert.ok(width! >= height!, option.value + ' must be landscape or square');
  }
  assert.equal(isBannerRatioPreset('3:1'), true);
  assert.equal(isBannerRatioPreset('1:3'), false);
  assert.equal(previewMaxWidth('3:1'), 840);
  assert.equal(previewMaxWidth('1:3'), 160);
});
