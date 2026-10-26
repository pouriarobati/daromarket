import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blogListingCanonical, blogListingPage } from '../src/content/listing-pagination-seo.js';

await test('blog pagination canonical is stable and self-referential for page two and later', () => {
  assert.equal(
    blogListingCanonical('https://daromarket.com', '/blog', 1),
    'https://daromarket.com/blog/',
  );
  assert.equal(
    blogListingCanonical('https://daromarket.com', '/blog', 2),
    'https://daromarket.com/blog/?page=2',
  );
  assert.equal(
    blogListingCanonical('https://daromarket.com', '/blog/category/skin', 4),
    'https://daromarket.com/blog/category/skin/?page=4',
  );
  assert.equal(
    blogListingCanonical('https://daromarket.com', '/blog/tag/vitamins', 3),
    'https://daromarket.com/blog/tag/vitamins/?page=3',
  );
});

await test('invalid pagination numbers normalize to the SSR first page', () => {
  assert.equal(blogListingPage(undefined), 1);
  assert.equal(blogListingPage('0'), 1);
  assert.equal(blogListingPage('-4'), 1);
  assert.equal(blogListingPage('invalid'), 1);
  assert.equal(blogListingPage('2'), 2);
});

await test('all SSR blog listing routes emit page-specific canonical metadata', () => {
  for (const route of [
    'app/blog/page.tsx',
    'app/blog/category/[slug]/page.tsx',
    'app/blog/tag/[slug]/page.tsx',
  ]) {
    const src = readFileSync(route, 'utf8');
    assert.match(src, /export async function generateMetadata/);
    assert.match(src, /blogListingCanonical\(/);
    assert.match(src, /searchParams/);
    assert.match(src, /blogListingPage\(/);
  }
});
