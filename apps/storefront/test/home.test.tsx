import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Homepage } from '../src/home/Homepage.js';
import { navigation } from './shell.fixture.js';

const render = (value = navigation) =>
  renderToStaticMarkup(createElement(Homepage, { navigation: value }));

await test('Homepage renders published navigation categories in API order', () => {
  const html = render();
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /<h1>دارومارکت<\/h1>/);
  assert.match(html, /<h2 id="home-categories-heading">دسته‌بندی محصولات<\/h2>/);
  assert.match(html, /id="categories"/);
  assert.match(html, new RegExp(`href="${navigation.categories[0]!.path}"`));
  assert.match(html, new RegExp(navigation.categories[0]!.name));
  assert.equal(
    (html.match(/class="home__category-link"/g) ?? []).length,
    navigation.categories.length,
  );
});

await test('Homepage omits unsupported merchandising and interaction', () => {
  const html = render();
  assert.doesNotMatch(
    html,
    /جستجو|پرفروش|جدیدترین|پیشنهاد|کمپین|تخفیف|داروساز|مجوز|سبد خرید|button|input/,
  );
  assert.doesNotMatch(html, /product-card|carousel|slider|banner/);
});

await test('Homepage renders a successful empty category state without dead navigation', () => {
  const html = render({ ...navigation, categories: [] });
  assert.match(html, /دسته‌بندی برای نمایش نیست/);
  assert.match(html, /دسته‌بندی منتشرشده‌ای وجود ندارد/);
  assert.match(html, /id="categories"/);
  assert.match(html, /tabindex="-1"/);
  assert.doesNotMatch(html, /home__category-link/);
});
