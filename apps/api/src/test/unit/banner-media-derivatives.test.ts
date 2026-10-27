import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import {
  renderBannerDerivative,
  renderSquareDerivative,
} from '../../modules/media/image-derivatives.js';

const bannerRatios = [
  ['1:1', 800, 800],
  ['4:3', 1200, 900],
  ['16:9', 1280, 720],
  ['2:1', 1200, 600],
  ['21:9', 1680, 720],
  ['3:1', 1500, 500],
  ['4:1', 1600, 400],
  ['5:1', 1500, 300],
] as const;

for (const [name, width, height] of bannerRatios) {
  void test(`banner media keeps full-bleed source composition at ${name}`, async () => {
    const source = await sharp({
      create: { width, height, channels: 3, background: '#dc273b' },
    })
      .png()
      .toBuffer();
    for (const format of ['webp', 'jpeg'] as const) {
      const result = await renderBannerDerivative(source, 960, format);
      const meta = await sharp(result.data).metadata();
      assert.equal(meta.width, Math.min(width, 960));
      assert.ok(meta.height);
      assert.ok(Math.abs(meta.width / meta.height - width / height) <= 0.03);
      // White product-card padding must never appear in banner corners.
      const pixel = await sharp(result.data)
        .extract({ left: 0, top: 0, width: 1, height: 1 })
        .raw()
        .toBuffer();
      assert.ok(pixel[0]! > 150 && pixel[1]! < 90 && pixel[2]! < 120);
    }
  });
}

void test('product cards keep their established square derivative profile', async () => {
  const source = await sharp({
    create: { width: 1500, height: 500, channels: 3, background: '#dc273b' },
  })
    .png()
    .toBuffer();
  const result = await renderSquareDerivative(source, 960, 'webp', true);
  assert.equal(result.info.width, 960);
  assert.equal(result.info.height, 960);
});
