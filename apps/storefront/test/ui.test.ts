import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button, IconButton } from '../src/ui/Button.js';
import { Input } from '../src/ui/Fields.js';
import { Alert, Skeleton } from '../src/ui/Feedback.js';
import { UiFixture } from './ui.fixture.js';
import { CategoryContent } from '../src/CommerceDocument.js';
import type { components } from '@daromarket/api-client';

await test('buttons preserve labels, explicit native type, disabled and busy semantics', () => {
  const markup = renderToStaticMarkup(createElement(Button, { loading: true }, 'ذخیره'));
  assert.match(markup, /<button[^>]*type="button"/);
  assert.match(markup, /disabled=""/);
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, />ذخیره<\/button>/);
  assert.match(
    renderToStaticMarkup(createElement(Button, { type: 'submit' }, 'ثبت')),
    /type="submit"/,
  );
  assert.throws(() =>
    renderToStaticMarkup(createElement(IconButton, { label: ' ', children: '×' })),
  );
  const icon = renderToStaticMarkup(createElement(IconButton, { label: 'بستن', children: '×' }));
  assert.match(icon, /aria-label="بستن"/);
  assert.match(icon, /<span aria-hidden="true">/);
});

await test('fields preserve native validation and merge help/error descriptions', () => {
  const markup = renderToStaticMarkup(
    createElement(Input, {
      id: 'code',
      label: 'شناسه',
      required: true,
      help: 'راهنما',
      error: 'خطا',
      'aria-describedby': 'context',
      defaultValue: '00012-AB',
      dir: 'ltr',
    }),
  );
  assert.match(markup, /<label[^>]*for="code"/);
  assert.match(markup, /required=""/);
  assert.match(markup, /aria-invalid="true"/);
  assert.match(markup, /aria-describedby="context code-help code-error"/);
  assert.match(markup, /id="code-help"/);
  assert.match(markup, /id="code-error"/);
  assert.match(markup, /value="00012-AB"/);
  assert.doesNotMatch(markup, /role="alert"/);
});

await test('feedback separates persistent context from live updates and reserves skeleton geometry', () => {
  assert.doesNotMatch(renderToStaticMarkup(createElement(Alert, {}, 'پیام')), /role=/);
  assert.match(
    renderToStaticMarkup(createElement(Alert, { announcement: 'assertive' }, 'خطا')),
    /role="alert"/,
  );
  const skeleton = renderToStaticMarkup(
    createElement(Skeleton, { inlineSize: '100%', blockSize: '3rem' }),
  );
  assert.match(skeleton, /aria-hidden="true"/);
  assert.match(skeleton, /block-size:3rem/);
  const fixture = renderToStaticMarkup(createElement(UiFixture));
  assert.match(fixture, /<fieldset[^>]*><legend>/);
  assert.match(fixture, /role="status"/);
  assert.match(fixture, /<bdi dir="ltr"[^>]*>SKU-00012\/AB\(34\)<\/bdi>/);
});

await test('existing category SSR presents exact Toman, current zero-stock facts and real links', () => {
  type CategoryPage = components['schemas']['CategoryPage'];
  // Narrow test DTO; no production fake catalog or API is introduced.
  const data: CategoryPage = {
    category: { id: 'category', name: 'دسته آزمایشی' },
    breadcrumb: [],
    facets: [],
    brandFacet: { values: [] },
    priceFacet: { minIrr: '900000', maxIrr: '900000' },
    availabilityFacet: { inStockCount: 0 },
    pageInfo: { page: 1, pageSize: 24, pageCount: 2, total: 2 },
    evaluatedAt: '2026-09-15T00:00:00Z',
    rankingVersion: null,
    seo: {
      routeId: 'route',
      path: '/category/',
      canonicalPath: '/category/',
      title: 'دسته',
      description: '',
      indexable: true,
    },
    items: [
      {
        id: 'product',
        title: 'عنوان آزمایشی',
        path: '/product/',
        brand: null,
        media: null,
        offer: {
          skuId: 'sku',
          priceBasis: 'base_sellable',
          taxStatus: 'not_calculated',
          consumerPayable: null,
          purchasable: false,
          saleChannel: 'online_and_in_store',
          issues: [],
          comparison: null,
          promotion: null,
          evaluatedAt: '2026-09-15T00:00:00Z',
          selling: { minor: '90071992547409930', currency: 'IRR', unit: 'rial', scale: 0 },
          availability: 'unavailable',
        },
      },
    ],
  };
  const markup = renderToStaticMarkup(
    createElement(CategoryContent, { requestId: 'req-ui-test', data }),
  );
  assert.match(markup, /۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳/);
  assert.match(markup, /تومان/);
  assert.match(markup, /ناموجود/);
  assert.match(markup, /href="\/product\/"/);
  assert.match(markup, /rel="next" href="\/category\/\?page=2"/);
});
