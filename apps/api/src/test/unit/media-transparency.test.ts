import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { renderSquareDerivative } from '../../modules/media/image-derivatives.js';
import { validEvent } from '../../foundation/records.js';

const iconSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
  <rect width="256" height="256" fill="transparent"/>
  <circle cx="128" cy="128" r="68" fill="#147655"/>
</svg>`);

void test('transparent source remains transparent in WebP-v3 derivative', async () => {
  const png = await sharp(iconSvg).png().toBuffer();
  const result = await renderSquareDerivative(png, 320, 'webp', true);
  const metadata = await sharp(result.data).metadata();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, 320);
  assert.equal(metadata.height, 320);
  assert.equal(metadata.hasAlpha, true);
  const corner = await sharp(result.data)
    .extract({ left: 0, top: 0, width: 1, height: 1 })
    .ensureAlpha()
    .raw()
    .toBuffer();
  assert.equal(corner[3], 0);
});

void test('480px derivative is square and WebP preserves transparency', async () => {
  const result = await renderSquareDerivative(
    await sharp(iconSvg).png().toBuffer(),
    480,
    'webp',
    true,
  );
  const info = await sharp(result.data).metadata();
  assert.equal(info.width, 480);
  assert.equal(info.height, 480);
  assert.equal(info.hasAlpha, true);
});

void test('JPEG fallback is opaque and pre-v3 WebP remains backwards compatible', async () => {
  const png = await sharp(iconSvg).png().toBuffer();
  const jpeg = await renderSquareDerivative(png, 320, 'jpeg', true);
  const oldWebp = await renderSquareDerivative(png, 320, 'webp', false);
  assert.equal((await sharp(jpeg.data).metadata()).hasAlpha, false);
  assert.equal((await sharp(oldWebp.data).metadata()).hasAlpha, false);
});

void test('outbox event validation accepts product and banner processing profiles', () => {
  for (const profileVersion of ['product-image-v3', 'product-image-v4', 'banner-image-v1']) {
    assert.equal(
      validEvent('media.processing.requested.v1', 1, {
        assetId: '51d1dd53-9be7-49fc-8973-fd5b5e6ab5b6',
        assetVersion: '2',
        pinnedSourceVersion: 'a'.repeat(64),
        profileVersion,
      }),
      true,
    );
  }
});
