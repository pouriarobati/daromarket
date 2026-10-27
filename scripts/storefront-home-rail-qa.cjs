// Browser regression for full-bleed, freely scrollable Home product collections.
// Optional DARO_HOME_RAIL_CSS_OVERRIDE previews a candidate CSS file before release.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require(require.resolve('@playwright/test', { paths: [process.cwd()] }));

const widths = [375, 510, 768, 1440];
const url = process.env.DARO_HOME_RAIL_URL || 'http://127.0.0.1:3000/';
const override = process.env.DARO_HOME_RAIL_CSS_OVERRIDE;
const candidateCss = override ? readFileSync(override, 'utf8') : null;

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of widths) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      try {
        // Route the same-origin stylesheet to simulate a candidate build, without
        // injecting inline CSS or relaxing the application's CSP.
        if (candidateCss) {
          await page.route('**/*.css*', async (route) => {
            const response = await route.fetch();
            const body = await response.text();
            await route.fulfill({ response, body: body + '\n' + candidateCss });
          });
        }
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.locator('.home-products__grid').first().waitFor();
        const rails = await page.evaluate(() =>
          [...document.querySelectorAll('.home-products__grid')].map((rail) => {
            const items = [...rail.querySelectorAll(':scope > li')];
            const first = items[0]?.getBoundingClientRect();
            const visiblePartial = items.slice(1).some((item) => {
              const rect = item.getBoundingClientRect();
              return rect.left < 0 && rect.right > 0;
            });
            const photoOverflow = items.reduce((largest, item) => {
              const picture = item.querySelector('.product-card__picture');
              const img = picture?.querySelector('img');
              return picture && img
                ? Math.max(
                    largest,
                    img.getBoundingClientRect().height - picture.getBoundingClientRect().height,
                  )
                : largest;
            }, 0);
            const gaps = items.map((item) => {
              const identity = item.querySelector('.product-card__identity');
              const commercial = item.querySelector('.product-card__commercial');
              return identity && commercial
                ? commercial.getBoundingClientRect().top - identity.getBoundingClientRect().bottom
                : 0;
            });
            return {
              firstRightGap: first ? innerWidth - first.right : null,
              partialVisible: visiblePartial,
              photoOverflow,
              largestContentGap: Math.max(0, ...gaps),
              scrollSnapType: getComputedStyle(rail).scrollSnapType,
              scrollBehavior: getComputedStyle(rail).scrollBehavior,
              railWidth: rail.getBoundingClientRect().width,
            };
          }),
        );
        assert.ok(rails.length, 'Home should have product collections');
        const pageOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        assert.ok(pageOverflow <= 1, `unexpected page overflow at ${width}: ${pageOverflow}`);
        for (const [index, rail] of rails.entries()) {
          assert.ok(Math.abs(rail.firstRightGap) <= 1, `rail ${index}: side inset at ${width}`);
          assert.ok(
            Math.abs(rail.railWidth - width) <= 1,
            `rail ${index}: not full bleed at ${width}`,
          );
          assert.ok(rail.partialVisible, `rail ${index}: next-card preview missing at ${width}`);
          assert.ok(rail.photoOverflow <= 1, `rail ${index}: product image cropped at ${width}`);
          assert.ok(rail.largestContentGap < 55, `rail ${index}: card overstretched at ${width}`);
          assert.equal(rail.scrollSnapType, 'none', `rail ${index}: forced snap at ${width}`);
          assert.equal(
            rail.scrollBehavior,
            'auto',
            `rail ${index}: unwanted forced smooth scroll at ${width}`,
          );
        }
        console.log(
          `PASS width=${width}, productRails=${rails.length}, pageOverflow=${pageOverflow}`,
        );
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
