import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { Homepage } from '../src/home/Homepage.js';

type HomePageView = components['schemas']['HomePageView'];
type HomeSection = HomePageView['sections'][number];

const emptySection = {
  products: [],
  banners: [],
  landings: [],
  brands: [],
  categories: [],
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
        brands: [{ id: 'brand-1', name: 'برند اول', path: '/brand/brand-1/' }],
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
          },
        ],
      },
    ],
  };
  const html = render(home);
  assert.equal((html.match(/data-section-type=/g) ?? []).length, 2);
  assert.ok(html.indexOf('برندهای منتخب') < html.indexOf('کتگوری‌ها'));
  assert.doesNotMatch(html, /<h1>دارومارکت<\/h1>/);
  assert.match(html, /href="\/brand\/brand-1\/"/);
  assert.match(html, /href="\/product-category\/category-1\/"/);
});

await test('Homepage does not inject fallback content when no template is published', () => {
  const html = render({ evaluatedAt: '2026-09-24T12:00:00.000Z', sections: [] });
  assert.match(html, /صفحه اصلی هنوز منتشر نشده است/);
  assert.doesNotMatch(html, /home__category-link|home__brand-link|product-card|home-banner/);
});
