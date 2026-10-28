import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  directoryCategories,
  publicDirectoryCategories,
} from '../src/shell/category-directory-data.js';
import {
  CategoryDirectory,
  categoryDisplayName,
  categoryArtworkCaption,
  groupedDirectory,
  orderedDirectory,
} from '../src/shell/CategoryDirectory.js';
import { BlogListing } from '../src/content/BlogListing.js';
import type { components } from '@daromarket/api-client';

await test('categories survive empty product facets when published home taxonomy exists', () => {
  const facet = { values: [] } as unknown as components['schemas']['CategoryFacet'];
  const home = {
    sections: [
      {
        sectionType: 'category_row',
        categories: [
          {
            id: 'cat1',
            name: 'مکمل',
            path: '/product-category/supplement/',
            parentId: null,
            media: null,
          },
          {
            id: 'cat2',
            name: 'مراقبت پوست',
            path: '/product-category/skin/',
            parentId: null,
            media: null,
          },
        ],
      },
    ],
  } as unknown as components['schemas']['HomePageView'];
  const values = directoryCategories(facet, home);
  assert.equal(values.length, 2);
  const html = renderToStaticMarkup(createElement(CategoryDirectory, { categories: values }));
  assert.match(html, /مراقبت پوست/);
  assert.match(html, /href="\/product-category\/supplement\/"/);
  assert.doesNotMatch(html, /فعلاً دسته‌بندی قابل نمایش وجود ندارد/);
});

await test('category facets enrich published routes without replacing canonical paths', () => {
  const facet = {
    values: [{ categoryId: 'cat1', name: 'نام تازه', count: 5 }],
  } as unknown as components['schemas']['CategoryFacet'];
  const home = {
    sections: [
      {
        sectionType: 'category_row',
        categories: [{ id: 'cat1', name: 'مکمل', path: '/product-category/supplement/' }],
      },
    ],
  } as unknown as components['schemas']['HomePageView'];
  const [category] = directoryCategories(facet, home);
  assert.equal(category?.path, '/product-category/supplement/');
  assert.equal(category?.count, 5);
});

await test('blog index renders every article in the same card grid including featured', () => {
  const article = (id: string, featured: boolean) => ({
    id,
    path: '/blog/' + id,
    title: 'مقاله ' + id,
    excerpt: 'توضیحات',
    categories: [],
    featuredImage: null,
    publishedAt: '2026-10-11T10:00:00Z',
    featured,
  });
  const page = {
    items: [article('1', true), article('2', false)],
    pageInfo: { page: 1, pageSize: 12, pageCount: 1, total: 2 },
  } as unknown as components['schemas']['PublicArticlePage'];
  const html = renderToStaticMarkup(createElement(BlogListing, { page }));
  assert.equal((html.match(/class="reading-card"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /readings-featured/);
  const css = readFileSync('src/content/content.css', 'utf8');
  assert.match(css, /\.readings-grid\s*\{\s*grid-auto-rows: 1fr/);
});

await test('checkout keeps a named heading and retry action in loading and error states', () => {
  const source = readFileSync('src/cart/CheckoutForm.tsx', 'utf8');
  assert.match(source, /function CheckoutHeading/);
  assert.match(source, /id="checkout-heading"/);
  assert.match(source, /<CheckoutHeading \/>/);
  assert.match(source, /در حال بررسی سبد خرید/);
  assert.match(source, /تلاش مجدد/);
});

await test('badge is a session-scoped quantity hint with TTL and authoritative revalidation', () => {
  const source = readFileSync('src/cart/state.ts', 'utf8');
  assert.match(source, /sessionStorage\.setItem/);
  assert.match(source, /BADGE_CACHE_TTL_MS/);
  assert.match(source, /hydrated \? totalCartQuantity\(cart\) : cached/);
  assert.match(source, /if \(revision === requestedRevision\) publishCart\(cart\)/);
});

await test('public catalog hierarchy orders every subcategory beneath its parent', () => {
  const items = [
    { id: 'child', name: 'فرزند', parentId: 'root', path: '/category/child/', count: null },
    { id: 'root', name: 'ریشه', parentId: null, path: '/category/root/', count: null },
    { id: 'orphan', name: 'مستقل', parentId: 'missing', path: '/category/orphan/', count: null },
  ];
  const ordered = orderedDirectory(items);
  assert.deepEqual(
    ordered.map(({ category, depth }) => [category.id, depth]),
    [
      ['root', 0],
      ['child', 1],
      ['orphan', 0],
    ],
  );
  const groups = groupedDirectory(items);
  assert.deepEqual(
    groups.map((group) => [group.root.id, group.children.length]),
    [
      ['root', 1],
      ['orphan', 0],
    ],
  );
  const html = renderToStaticMarkup(createElement(CategoryDirectory, { categories: items }));
  assert.equal((html.match(/aria-pressed=/g) ?? []).length, 2);
  assert.doesNotMatch(html, /category-browser__direct-arrow/);
  assert.match(html, /category-browser__children/);
  assert.match(html, /href="\/category\/child\/"/);
  const leafHtml = renderToStaticMarkup(
    createElement(CategoryDirectory, { categories: [items[2]!] }),
  );
  assert.match(leafHtml, /category-browser__leaf-card/);
  assert.match(leafHtml, /href="\/category\/orphan\/"/);
  assert.match(leafHtml, /مشاهده همه محصولات/);
});

await test('PDP gallery grid stretches across the available width at mobile and desktop sizes', () => {
  const css = readFileSync('src/pdp/pdp.css', 'utf8');
  assert.match(css, /grid-template-columns: repeat\(auto-fill, minmax\(5rem, 1fr\)\)/);
  assert.match(css, /grid-template-columns: repeat\(auto-fill, minmax\(4\.5rem, 1fr\)\)/);
});

await test('public category media reaches responsive image tiles while hierarchy links remain usable', () => {
  const media = {
    assetId: 'category-photo',
    manifestVersion: 'v1',
    alt: 'فشارسنج',
    derivatives: [
      {
        profile: 'thumbnail',
        url: 'https://cdn.example.test/categories/pressure.webp',
        width: 96,
        height: 96,
        mimeType: 'image/webp',
      },
    ],
  };
  const categories = publicDirectoryCategories({
    items: [
      { id: 'root', name: 'سلامت', parentId: null, path: '/category/root/', media: null },
      {
        id: 'group',
        name: 'تجهیزات پزشکی',
        parentId: 'root',
        path: '/category/group/',
        media: null,
      },
      { id: 'leaf', name: 'فشارسنج', parentId: 'group', path: '/category/leaf/', media },
    ],
    evaluatedAt: '2026-10-25T00:00:00Z',
  } as unknown as components['schemas']['CategoryDirectoryView']);
  assert.equal(categories[2]?.media?.assetId, 'category-photo');
  const html = renderToStaticMarkup(createElement(CategoryDirectory, { categories }));
  assert.match(html, /category-browser__section/);
  assert.match(html, /category-browser__tile/);
  assert.match(html, /categories\/pressure\.webp/);
  assert.match(html, /href="\/category\/leaf\/"/);
  assert.match(html, /href="\/category\/group\/"/);
  assert.match(html, /alt=""/);
});

await test('subcategory captions distinguish artwork while bilingual names retain their full meaning', () => {
  assert.deepEqual(categoryDisplayName('پروتئین وی (Whey Protein)'), {
    primary: 'پروتئین وی',
    secondary: 'Whey Protein',
  });
  assert.equal(categoryArtworkCaption('پروتئین وی (Whey Protein)'), 'وی');
  assert.equal(categoryArtworkCaption('مکمل های بانوان'), 'بانوان');
  assert.equal(categoryArtworkCaption('مراقبت از پوست و مو'), 'پوست و مو');
  assert.equal(categoryArtworkCaption('نام جدید (توضیح فارسی)'), 'نام جدید (توضیح فارسی)');
  const html = renderToStaticMarkup(
    createElement(CategoryDirectory, {
      categories: [
        { id: 'root', name: 'مکمل بدنسازی', parentId: null, path: '/category/', count: null },
        {
          id: 'whey',
          name: 'پروتئین وی (Whey Protein)',
          parentId: 'root',
          path: '/category/whey/',
          count: null,
        },
      ],
    }),
  );
  assert.match(html, /aria-label="پروتئین وی \(Whey Protein\)"/);
  assert.match(html, /class="category-browser__translation" dir="ltr"/);
  assert.match(html, /class="category-browser__image-caption" aria-hidden="true"/);
});
