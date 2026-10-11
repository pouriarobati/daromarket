import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { BlogListing } from '../src/content/BlogListing.js';
import { ArticlePage } from '../src/content/ArticlePage.js';

await test('BlogListing leaves the single main landmark to StorefrontShell', () => {
  const page = {
    items: [],
    pageInfo: { page: 1, pageSize: 12, pageCount: 0, total: 0 },
  } as unknown as components['schemas']['PublicArticlePage'];
  const html = renderToStaticMarkup(createElement(BlogListing, { page }));
  assert.equal((html.match(/<main\b/g) ?? []).length, 0);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /خواندنی‌های دارومارکت/);
});

await test('ArticlePage does not nest a main landmark under the Storefront shell', () => {
  const detail = {
    article: {
      title: 'عنوان آزمایشی مقاله',
      excerpt: 'خلاصه',
      categories: [],
      publishedAt: '2026-10-11T12:00:00Z',
      featuredImage: null,
    },
    blocks: [{ type: 'paragraph', text: 'محتوای نمونه' }],
    tags: [],
    author: null,
    reviewer: null,
    lastReviewedAt: null,
    legacyHtml: null,
  } as unknown as components['schemas']['PublicArticleDetail'];
  const html = renderToStaticMarkup(createElement(ArticlePage, { detail }));
  assert.equal((html.match(/<main\b/g) ?? []).length, 0);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /محتوای نمونه/);
});

await test('compact product discovery grid reserves the second track for a single item', () => {
  const css = readFileSync('src/product-discovery/product-card.css', 'utf8');
  assert.match(css, /grid-template-columns:\s*repeat\(\s*auto-fill,/);
  assert.match(css, /@media \(max-width: 21rem\)/);
  assert.match(css, /grid-template-columns: minmax\(0, 1fr\);/);
});
