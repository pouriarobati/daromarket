// Live browser regression for the local homepage after banner-media migration/backfill.
// Run with: node scripts/qa/banner-storefront-smoke.mjs
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const origin = process.env.DARO_STOREFRONT_URL ?? 'http://127.0.0.1:3000/';
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [390, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 20_000 });
      await page.locator('.home-banners--mega_banner .home-banner__media img').first().waitFor();
      await page.waitForFunction(
        () => {
          const image = document.querySelector(
            '.home-banners--mega_banner .home-banner__media img',
          );
          return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
        },
        null,
        { timeout: 16_000 },
      );
      const result = await page.evaluate(() => {
        const img = document.querySelector('.home-banners--mega_banner .home-banner__media img');
        const media = img?.closest('.home-banner__media');
        const banner = img?.closest('.home-banner');
        const carousel = document.querySelector('.home-hero-carousel__viewport');
        if (!(img instanceof HTMLImageElement) || !media || !banner) {
          throw new Error('Missing homepage hero image');
        }
        const ratio = banner.className.match(/home-banner--ratio-(\d+)-(\d+)/);
        const dimensions = media.getBoundingClientRect();
        return {
          source: img.currentSrc,
          expectedRatio: ratio ? Number(ratio[1]) / Number(ratio[2]) : 0,
          imageRatio: img.naturalWidth / img.naturalHeight,
          frameRatio: dimensions.width / dimensions.height,
          objectFit: getComputedStyle(img).objectFit,
          snap: carousel ? getComputedStyle(carousel).scrollSnapType : null,
          horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      assert.match(
        result.source,
        /home-wide-(webp|jpeg)-/,
        'Hero must use aspect-preserving media',
      );
      assert.ok(result.expectedRatio > 0);
      assert.ok(Math.abs(result.imageRatio - result.expectedRatio) < 0.09);
      assert.ok(Math.abs(result.frameRatio - result.expectedRatio) < 0.1);
      assert.equal(result.objectFit, 'cover');
      if (result.snap) assert.equal(result.snap, 'x mandatory');
      assert.equal(result.horizontalOverflow, 0);
      console.log(JSON.stringify({ width, ...result, status: 'PASS' }));
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
