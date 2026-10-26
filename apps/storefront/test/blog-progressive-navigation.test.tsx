import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { BlogListing } from '../src/content/BlogListing.js';
import { STORE_PROFILE } from '../src/store/store-profile.js';

type ArticlePage = components['schemas']['PublicArticlePage'];

const article = {
  id: 'test-article',
  title: 'راهنمای انتخاب مکمل',
  slug: 'guide',
  path: '/blog/guide',
  excerpt: 'مقاله آزمایشی',
  featured: false,
  featuredImage: null,
  publishedAt: '2026-10-24T00:00:00Z',
  updatedAt: '2026-10-24T00:00:00Z',
  categories: [],
};

await test('blog SSR keeps article cards and crawlable next links for progressive enhancement', () => {
  const page = {
    items: [article],
    pageInfo: { page: 1, pageSize: 12, pageCount: 3, total: 25 },
  } as ArticlePage;
  const html = renderToStaticMarkup(
    createElement(BlogListing, {
      page,
      basePath: '/blog/category/skin',
      category: 'skin',
    }),
  );
  assert.match(html, /راهنمای انتخاب مکمل/);
  assert.match(html, /href="\/blog\/guide"/);
  assert.match(html, /href="\/blog\/category\/skin\/\?page=2"/);
  assert.match(html, /rel="next"/);
  assert.match(html, /نمایش مقالات بیشتر/);
  assert.equal((html.match(/<main\b/g) ?? []).length, 0);
});

await test('blog auto-loads on desktop and mobile, preserving filters and browser history', () => {
  const grid = readFileSync('src/content/ProgressiveArticleGrid.tsx', 'utf8');
  const category = readFileSync('app/blog/category/[slug]/page.tsx', 'utf8');
  const tag = readFileSync('app/blog/tag/[slug]/page.tsx', 'utf8');
  assert.match(grid, /'storefront\.content\.article\.list'/);
  assert.match(grid, /\.\.\.\(category \? \{ category \} : \{\}\)/);
  assert.match(grid, /\.\.\.\(tag \? \{ tag \} : \{\}\)/);
  assert.match(grid, /new IntersectionObserver\(/);
  assert.match(grid, /setAutoPaging\('IntersectionObserver' in window\)/);
  assert.doesNotMatch(grid, /max-width: 39\.99rem/);
  assert.match(grid, /window\.history\.pushState\(/);
  assert.match(grid, /addEventListener\('popstate', restore\)/);
  assert.match(category, /category=\{slug\}/);
  assert.match(tag, /tag=\{slug\}/);
});

await test('footer uses the same Latin-digit presentation for both contact numbers', () => {
  assert.match(STORE_PROFILE.phoneDisplay, /^[0-9]+$/);
  assert.match(STORE_PROFILE.trackingPhoneDisplay, /^[0-9]+$/);
  assert.equal(STORE_PROFILE.trackingPhoneDisplay, '09337735451');
  assert.equal(STORE_PROFILE.trackingPhoneHref, 'tel:+989337735451');
});

await test('home nav highlights aria-current instead of cancelling the selected background', () => {
  const nav = readFileSync('src/shell/MobileBottomNavigation.tsx', 'utf8');
  const css = readFileSync('src/shell/mobile-navigation.css', 'utf8');
  assert.match(nav, /aria-current=\{currentPath === '\/' \? 'page' : undefined\}/);
  assert.match(
    css,
    /\.shell-mobile-nav__item\[aria-current='page'\]\s*\{\s*background: var\(--color-trust-surface\)/,
  );
  assert.doesNotMatch(
    css,
    /\.shell-mobile-nav__home\[aria-current='page'\]\s*\{\s*background: transparent/,
  );
});
