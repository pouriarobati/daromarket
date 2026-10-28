import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { Homepage } from '../src/home/Homepage.js';
import { ResponsiveMedia } from '../src/ui/ResponsiveMedia.js';

type HomePageView = components['schemas']['HomePageView'];
type HomeSection = HomePageView['sections'][number];
await test('responsive home media uses width candidates and reserves image geometry', () => {
  const html = renderToStaticMarkup(
    createElement(ResponsiveMedia, {
      sizes: '50vw',
      media: {
        assetId: 'asset',
        manifestVersion: '1',
        alt: 'banner',
        derivatives: [
          {
            profile: 'small',
            width: 320,
            height: 160,
            mimeType: 'image/webp',
            url: 'https://media.example.test/small.webp',
          },
          {
            profile: 'large',
            width: 1280,
            height: 640,
            mimeType: 'image/webp',
            url: 'https://media.example.test/large.webp',
          },
        ],
      },
    }),
  );
  assert.match(html, /320w/);
  assert.match(html, /1280w/);
  assert.match(html, /sizes="50vw"/);
  assert.match(html, /width="320" height="160"/);
  assert.match(html, /loading="lazy"/);
  assert.doesNotMatch(html, /fetchPriority="high"/);
});

const emptySection = {
  products: [],
  banners: [],
  landings: [],
  brands: [],
  categories: [],
  articles: [],
  collectionVisual: null,
} satisfies Omit<HomeSection, 'sectionType' | 'title'>;

function render(home: HomePageView) {
  return renderToStaticMarkup(createElement(Homepage, { home }));
}

await test('Homepage renders only template sections and preserves API order', () => {
  const home: HomePageView = {
    evaluatedAt: '2026-09-24T12:00:00.000Z',
    sections: [
      {
        ...emptySection,
        sectionType: 'brand_row',
        title: 'برندهای منتخب',
        brands: [{ id: 'brand-1', name: 'برند اول', path: '/brand/brand-1/', media: null }],
      },
      {
        ...emptySection,
        sectionType: 'category_row',
        title: 'کتگوری‌ها',
        categories: [
          {
            id: 'category-1',
            name: 'کتگوری اول',
            path: '/product-category/category-1/',
            parentId: null,
            media: null,
          },
        ],
      },
    ],
  };
  const html = render(home);
  assert.equal((html.match(/data-section-type=/g) ?? []).length, 2);
  assert.ok(html.indexOf('برندهای منتخب') < html.indexOf('کتگوری‌ها'));
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /دارومارکت؛ فروشگاه آنلاین محصولات سلامت و مراقبت شخصی/);
  assert.match(html, /href="\/brand\/brand-1\/"/);
  assert.match(html, /href="\/product-category\/category-1\/"/);
});

await test('Homepage does not inject fallback content when no template is published', () => {
  const html = render({ evaluatedAt: '2026-09-24T12:00:00.000Z', sections: [] });
  assert.match(html, /صفحه اصلی هنوز منتشر نشده است/);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.doesNotMatch(html, /home__category-link|home__brand-link|product-card|home-banner/);
});

await test('responsive media deduplicates and orders candidates while keeping lazy decoding explicit', () => {
  const html = renderToStaticMarkup(
    createElement(ResponsiveMedia, {
      sizes: '(min-width: 64rem) 50vw, 100vw',
      media: {
        assetId: 'asset-ordered',
        manifestVersion: '2',
        alt: 'تصویر پاسخگو',
        derivatives: [
          {
            profile: 'jpeg-1280',
            width: 1280,
            height: 640,
            mimeType: 'image/jpeg',
            url: 'https://media.example.test/1280.jpg',
          },
          {
            profile: 'webp-640',
            width: 640,
            height: 320,
            mimeType: 'image/webp',
            url: 'https://media.example.test/640.webp',
          },
          {
            profile: 'jpeg-320',
            width: 320,
            height: 160,
            mimeType: 'image/jpeg',
            url: 'https://media.example.test/320.jpg',
          },
          {
            profile: 'jpeg-320-duplicate',
            width: 320,
            height: 160,
            mimeType: 'image/jpeg',
            url: 'https://media.example.test/320-duplicate.jpg',
          },
        ],
      },
    }),
  );
  assert.match(html, /320\.jpg 320w, https:\/\/media\.example\.test\/1280\.jpg 1280w/);
  assert.doesNotMatch(html, /320-duplicate\.jpg/);
  assert.match(html, /640\.webp 640w/);
  assert.match(html, /decoding="async"/);
  assert.match(html, /loading="lazy"/);
  assert.match(html, /width="320" height="160"/);
});

function renderBanners(
  sectionType: HomeSection['sectionType'],
  count: number,
  withMobileArtwork = false,
) {
  const banners = Array.from({ length: count }, (_, index) => ({
    id: `banner-${index + 1}`,
    title: `بنر شماره ${index + 1}`,
    ratio: '3:1',
    targetPath: `/offer/${index + 1}/`,
    mobileMedia: withMobileArtwork
      ? {
          assetId: `mobile-${index + 1}`,
          manifestVersion: '2',
          alt: 'mobile artwork',
          derivatives: [
            {
              profile: 'home-wide-webp-640',
              width: 640,
              height: 640,
              mimeType: 'image/webp',
              url: `https://media.example.test/mobile-${index + 1}.webp`,
            },
          ],
        }
      : null,
    media: {
      assetId: `media-${index + 1}`,
      manifestVersion: '1',
      alt: `بنر شماره ${index + 1}`,
      derivatives: [
        {
          profile: 'home-wide-640',
          width: 960,
          height: 320,
          mimeType: 'image/webp',
          url: `https://media.example.test/hero-${index + 1}.webp`,
        },
      ],
    },
  })) as HomeSection['banners'];
  return render({
    evaluatedAt: '2026-10-24T12:00:00.000Z',
    sections: [{ ...emptySection, sectionType, title: 'بنرهای اصلی', banners }],
  });
}

await test('mobile artwork changes the responsive banner aspect while keeping the desktop source', () => {
  const html = renderBanners('mega_banner', 1, true);
  assert.match(html, /media="\(max-width: 767px\)"/);
  assert.match(html, /mobile-1\.webp/);
  assert.match(html, /hero-1\.webp/);
  assert.match(html, /--mobile-banner-ratio:640 \/ 640/);
  assert.match(html, /--desktop-banner-ratio:3 \/ 1/);
  const fallback = renderBanners('mega_banner', 1);
  assert.doesNotMatch(fallback, /max-width: 767px/);
});

await test('multiple mega banners render SSR slides and dots without visible arrows or pause controls', () => {
  const html = renderBanners('mega_banner', 3);
  assert.match(html, /aria-roledescription="carousel"/);
  assert.match(html, /aria-label="بنرهای اصلی"/);
  assert.equal((html.match(/class="home-hero-carousel__dot"/g) ?? []).length, 3);
  assert.match(html, /aria-label="بنر 1 از 3"/);
  assert.match(html, /aria-label="بنر 3 از 3"/);
  assert.doesNotMatch(html, /home-hero-carousel__arrow|home-hero-carousel__rotation/);
  assert.match(html, /aria-current="true"/);
  assert.match(html, /loading="eager"/);
});

await test('single mega banner and banner lists keep their original, non-carousel structure', () => {
  const single = renderBanners('mega_banner', 1);
  assert.doesNotMatch(single, /home-hero-carousel|aria-roledescription="carousel"/);
  assert.match(single, /home-banners__single/);

  const list = renderBanners('banner_list', 3);
  assert.match(list, /home-banners__list/);
  assert.doesNotMatch(list, /home-hero-carousel|aria-roledescription="carousel"/);
  assert.equal((list.match(/data-analytics-resource-id="banner-/g) ?? []).length, 3);
});

await test('phone banner lists present full-width images and request sharp responsive sources', () => {
  const html = renderBanners('banner_list', 2);
  assert.match(html, /calc\(100vw - 2rem\)/);
  const styles = readFileSync('src/home/homepage.css', 'utf8');
  assert.match(
    styles,
    /\.home-banners__list\s*\{\s*\/\* Full-width artwork[^}]*grid-template-columns: minmax\(0, 1fr\);/,
  );
});

await test('Hero-specific image coverage removes letterboxing without changing Banner List imagery', () => {
  const styles = readFileSync('src/home/homepage.css', 'utf8');
  assert.match(
    styles,
    /\.home-banners--mega_banner \.home-hero-carousel__viewport \.home-banner__media img\s*\{\s*object-fit: cover/,
  );
  assert.match(
    styles,
    /\.home-hero-carousel__viewport\s*\{[^}]*padding-inline: max\(var\(--hero-peek\), calc\(\(100vw - var\(--hero-slide-width\)\) \/ 2\)\)/,
  );
  assert.match(
    styles,
    /\.home-banners--mega_banner\s*\{\s*inline-size: 100vw;\s*margin-inline: calc\(50% - 50vw\)/,
  );
  assert.match(
    styles,
    /@media \(max-width: 39\.99rem\)\s*\{\s*\.home-hero-carousel\s*\{[^}]*margin-inline: 0/,
  );
  assert.match(
    styles,
    /\.home-banners \.home-banner__media img\s*\{\s*max-block-size: none;\s*object-fit: contain/,
  );
  assert.doesNotMatch(styles, /\.home-hero-carousel__arrow|\.home-hero-carousel__rotation/);
});

await test('goal landing tiles stay compact and scroll freely on smaller screens', () => {
  const styles = readFileSync('src/home/homepage.css', 'utf8');
  assert.match(
    styles,
    /\.home-landings--goal_grid \.home-landing-card\s*\{[^}]*min-block-size: 4rem;/,
  );
  assert.match(
    styles,
    /\.home-landings--goal_grid \.home-landing-card img\s*\{[^}]*inline-size: 2\.75rem;\s*block-size: 2\.75rem;/,
  );
  assert.match(
    styles,
    /@media \(min-width: 64rem\)[\s\S]*?\.home-landings--goal_grid \.home-landing-grid\s*\{\s*grid-template-columns: repeat\(6, minmax\(0, 1fr\)\);/,
  );
  assert.match(
    styles,
    /@media \(max-width: 63\.99rem\)[\s\S]*?\.home-landings--goal_grid \.home-landing-grid\s*\{[^}]*scroll-snap-type: none;[^}]*scroll-behavior: auto;/,
  );
});

await test('landing items are uncolored by default and honor only configured backgrounds', () => {
  const styles = readFileSync('src/home/homepage.css', 'utf8');
  assert.match(styles, /\.home-landing-card\s*\{[^}]*background: transparent;/);
  assert.match(
    styles,
    /\.home-landings--goal_grid \.home-landing-card\s*\{[^}]*background: transparent;/,
  );
  assert.match(
    styles,
    /\.home-landings--circle_rail \.home-landing-card picture\s*\{[^}]*background: transparent;/,
  );
  assert.doesNotMatch(
    styles,
    /\.home-landings--(?:goal_grid|circle_rail) li:nth-child\([^)]*\)[^{]*\{[^}]*background:/,
  );

  const landings = [
    {
      id: 'landing-default',
      title: 'بدون رنگ',
      subtitle: null,
      targetPath: '/brand/default/',
      openInNewTab: false,
      media: null,
      background: {
        backgroundType: 'none',
        backgroundColor: null,
        gradientFrom: null,
        gradientTo: null,
        gradientAngle: 135,
      },
    },
    {
      id: 'landing-custom',
      title: 'رنگ انتخابی',
      subtitle: null,
      targetPath: '/brand/custom/',
      openInNewTab: false,
      media: null,
      background: {
        backgroundType: 'linear_gradient',
        backgroundColor: null,
        gradientFrom: '#eeeeee',
        gradientTo: '#dddddd',
        gradientAngle: 90,
      },
    },
  ] satisfies HomeSection['landings'];

  const html = render({
    evaluatedAt: '2026-10-27T12:00:00.000Z',
    sections: [
      {
        ...emptySection,
        sectionType: 'landing_row',
        title: 'برندها',
        displayStyle: 'circle_rail',
        landings,
      },
    ],
  });
  assert.match(html, /class="home-landing-card" href="\/brand\/default\/"/);
  assert.match(
    html,
    /class="home-landing-card home-landing-card--custom-background" style="background:linear-gradient\(90deg, #eeeeee, #dddddd\)"/,
  );
});

await test('mobile homepage collection images fit entirely inside their media box', () => {
  const homeCss = readFileSync('src/home/homepage.css', 'utf8');
  const cardCss = readFileSync('src/product-discovery/product-card.css', 'utf8');
  assert.match(
    homeCss,
    /\.home-products__grid \.product-card__picture,\s*\.home-products__grid \.product-card__image-placeholder\s*\{\s*block-size: auto;\s*aspect-ratio: var\(--layout-image-ratio\);/,
  );
  assert.doesNotMatch(
    homeCss,
    /\.home-products__grid \.product-card__media\s*\{[^}]*max-block-size:/,
  );
  assert.match(
    cardCss,
    /\.product-card__picture img\s*\{[^}]*object-fit: contain;\s*object-position: center;/,
  );
});

await test('homepage scroll rails reveal the next card without forced snapping', () => {
  const styles = readFileSync('src/home/homepage.css', 'utf8');
  const contentStyles = readFileSync('src/content/content.css', 'utf8');

  assert.match(styles, /Merchandising card rails are free-scroll: a partial next card/);
  assert.match(
    styles,
    /\.home-banners--mega_banner \.home-banners__single\s*\{[^}]*scroll-snap-type: x mandatory;[^}]*scroll-behavior: smooth;/,
  );
  assert.match(
    styles,
    /\.home-banners--mega_banner \.home-hero-carousel__viewport > \.home-banner\s*\{[^}]*scroll-snap-align: center;/,
  );
  assert.doesNotMatch(styles, /\.home-products__grid\s*\{[^}]*scroll-snap-type: x mandatory;/);
  assert.match(
    styles,
    /\.home-products__grid,\s*\.home-landings--circle_rail \.home-landing-grid,\s*\.home__brand-grid,\s*\.home__category-grid\s*\{\s*scroll-snap-type: none;\s*scroll-behavior: auto;/,
  );
  assert.match(
    styles,
    /\.home-products__grid > li\s*\{\s*flex: 0 0 clamp\(12\.5rem, 18vw, 15\.5rem\);/,
  );
  assert.match(
    styles,
    /\.home-products__grid > li\s*\{[^}]*flex: 0 0 min\(12\.5rem, calc\(\(100vw - 2 \* var\(--layout-gutter\) - 0\.65rem\) \/ 2\)\);/,
  );
  assert.match(
    styles,
    /\.home-products__grid > \.home-products__lead\s*\{\s*flex: 0 0 clamp\(7\.5rem, 11\.5vw, 9\.5rem\);/,
  );
  assert.match(
    styles,
    /\.home-products__grid > \.home-products__lead\s*\{[^}]*flex: 0 0 clamp\(5\.4rem, calc\(\(100vw - 2 \* var\(--layout-gutter\) - 0\.5rem\) \/ 3\.2\), 6\.875rem\);/,
  );
  assert.match(
    styles,
    /\.home-landings--circle_rail \.home-landing-grid > li\s*\{\s*flex-basis: calc\(\(100% - 3 \* var\(--space-3\)\) \/ 3\.5\);/,
  );
  assert.match(
    styles,
    /\.home-landings--circle_rail\s*\{\s*inline-size: 100vw;\s*margin-inline: calc\(50% - 50vw\);/,
  );
  assert.match(
    styles,
    /\.home-landings--circle_rail \.home-landing-grid\s*\{\s*padding-inline: var\(--layout-gutter\);\s*scroll-padding-inline: var\(--layout-gutter\);/,
  );
  assert.match(
    styles,
    /\.home-products\s*\{\s*inline-size: 100vw;\s*margin-inline: calc\(50% - 50vw\);\s*padding-inline: 0;/,
  );
  assert.match(
    styles,
    /\.home-products__grid\s*\{\s*margin-inline: 0;[^}]*padding-inline: var\(--layout-gutter\);\s*scroll-padding-inline: var\(--layout-gutter\);/,
  );
  assert.match(styles, /\.home-products__lead > picture\s*\{\s*position: absolute;/);
  assert.match(
    styles,
    /\.home-products__grid \.product-card__picture\s*\{\s*grid-template-rows: minmax\(0, 1fr\);/,
  );
  assert.match(
    styles,
    /\.home__brand-grid,\s*\.home-navigation--circle_rail \.home__category-grid\s*\{\s*margin-inline: 0;\s*padding-inline: 0;\s*scroll-padding-inline: 0;/,
  );
  assert.doesNotMatch(styles, /\.home > \.home-section\s*\{\s*inline-size: 100vw;/);
  assert.match(
    styles,
    /\.home-banners--mega_banner \.home-hero-carousel__viewport\s*\{[^}]*padding-inline: max\(var\(--hero-peek\), calc\(\(100vw - var\(--hero-slide-width\)\) \/ 2\)\);\s*scroll-padding-inline: max\(var\(--hero-peek\), calc\(\(100vw - var\(--hero-slide-width\)\) \/ 2\)\);/,
  );
  assert.doesNotMatch(
    styles,
    /\.home-banners--mega_banner \.home-hero-carousel__viewport\s*\{\s*padding-inline: 0;/,
  );
  assert.match(
    contentStyles,
    /\.home-readings__grid\s*\{[^}]*inline-size: 100vw;[^}]*padding-inline: var\(--layout-gutter\);\s*scroll-padding-inline: var\(--layout-gutter\);/,
  );
  assert.match(
    styles,
    /\.home-products__grid \.product-card\s*\{\s*inline-size: 100%;[^}]*min-block-size: 0;/,
  );
  assert.doesNotMatch(styles, /min-block-size: clamp\(29\.25rem, calc\(25rem \+ 7vw\), 31\.5rem\)/);
  assert.doesNotMatch(styles, /min-block-size: calc\(111\.111vw - 2\.778rem\)/);
  assert.match(
    contentStyles,
    /\.home-readings__grid \.reading-card\s*\{[^}]*flex: 0 0 62%;\s*min-inline-size: 0;\s*scroll-snap-align: none;/,
  );
  assert.doesNotMatch(
    contentStyles,
    /\.home-readings__grid\s*\{[^}]*scroll-snap-type: x mandatory;/,
  );
});
