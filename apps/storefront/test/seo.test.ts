import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isSitemapKind,
  robotsText,
  sitemapIndexXml,
  sitemapUrlSetXml,
} from '../src/seo/sitemap.js';

await test('sitemap index partitions only non-empty owner kinds deterministically', () => {
  const xml = sitemapIndexXml('https://daromarket.test', {
    product: 20001,
    category: 0,
    brand: 1,
  });
  assert.equal((xml.match(/<sitemap>/g) ?? []).length, 4);
  assert.match(xml, /https:\/\/daromarket\.test\/sitemaps\/product\/1/);
  assert.match(xml, /https:\/\/daromarket\.test\/sitemaps\/product\/3/);
  assert.match(xml, /https:\/\/daromarket\.test\/sitemaps\/brand\/1/);
  assert.doesNotMatch(xml, /sitemaps\/category/);
});

await test('sitemap URL set emits canonical absolute paths without fabricated lastmod', () => {
  const xml = sitemapUrlSetXml('https://daromarket.test', [
    '/product/%D9%85%D8%AD%D8%B5%D9%88%D9%84/',
    '/brand/a&amp;b/',
  ]);
  assert.equal((xml.match(/<url>/g) ?? []).length, 2);
  assert.match(xml, /https:\/\/daromarket\.test\/product\/%D9%85%D8%AD%D8%B5%D9%88%D9%84\//);
  assert.match(xml, /a&amp;amp;b/);
  assert.doesNotMatch(xml, /lastmod/);
});

await test('robots references only the canonical sitemap host without crawl blocking', () => {
  const value = robotsText('https://daromarket.test');
  assert.match(value, /^User-agent: \*$/m);
  assert.match(value, /^Allow: \/$/m);
  assert.match(value, /^Sitemap: https:\/\/daromarket\.test\/sitemap\.xml$/m);
  assert.doesNotMatch(value, /Disallow:/);
});

await test('sitemap kind allowlist rejects arbitrary route families', () => {
  assert.equal(isSitemapKind('product'), true);
  assert.equal(isSitemapKind('category'), true);
  assert.equal(isSitemapKind('brand'), true);
  assert.equal(isSitemapKind('search'), false);
  assert.equal(isSitemapKind('cart'), false);
});
