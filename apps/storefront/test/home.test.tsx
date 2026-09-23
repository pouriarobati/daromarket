import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Homepage } from '../src/home/Homepage.js';
import { navigation } from './shell.fixture.js';

const render = (value = navigation) =>
  renderToStaticMarkup(createElement(Homepage, { navigation: value }));

const discoveryNavigation = {
  ...navigation,
  brands: [
    navigation.brands[0]!,
    { id: 'brand-2', name: 'برند دوم', path: '/brand-2/' },
    { id: 'brand-3', name: 'برند سوم', path: '/brand-3/' },
  ],
};

await test('Homepage renders published Category and Brand navigation in API order', () => {
  const html = render(discoveryNavigation);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /<h1>دارومارکت<\/h1>/);
  assert.match(html, /<h2 id="home-categories-heading">دسته‌بندی محصولات<\/h2>/);
  assert.match(html, /<h2 id="home-brands-heading">برندها<\/h2>/);
  assert.match(html, /id="categories"/);
  assert.equal(
    (html.match(/class="home__category-link"/g) ?? []).length,
    discoveryNavigation.categories.length,
  );
  assert.equal(
    (html.match(/class="home__brand-link"/g) ?? []).length,
    discoveryNavigation.brands.length,
  );
  for (const item of [...discoveryNavigation.categories, ...discoveryNavigation.brands]) {
    assert.match(html, new RegExp(`href="${item.path}"`));
    assert.match(html, new RegExp(item.name));
  }
});

await test('Homepage omits unsupported merchandising and interaction', () => {
  const html = render();
  assert.doesNotMatch(
    html,
    /جستجو|پرفروش|جدیدترین|پیشنهاد|کمپین|تخفیف|داروساز|مجوز|سبد خرید|button|input/,
  );
  assert.doesNotMatch(html, /product-card|carousel|slider|banner/);
});

await test('Homepage keeps Brand discovery when Category navigation is empty', () => {
  const html = render({ ...discoveryNavigation, categories: [] });
  assert.match(html, /دسته‌بندی برای نمایش نیست/);
  assert.match(html, /دسته‌بندی منتشرشده‌ای وجود ندارد/);
  assert.match(html, /id="categories"/);
  assert.match(html, /tabindex="-1"/);
  assert.doesNotMatch(html, /home__category-link/);
  assert.equal(
    (html.match(/class="home__brand-link"/g) ?? []).length,
    discoveryNavigation.brands.length,
  );
});

await test('Homepage omits the Brand module when no published Brand navigation exists', () => {
  const html = render({ ...navigation, brands: [] });
  assert.doesNotMatch(html, /home-brands-heading|home__brand-link|aria-label="برندها"/);
});
