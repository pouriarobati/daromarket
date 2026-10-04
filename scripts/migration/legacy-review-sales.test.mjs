import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePublicReview,
  normalizeSalesRows,
  reviewHtmlToText,
} from './legacy-review-sales.mjs';

test('legacy review HTML is converted to safe plain text without losing line structure', () => {
  assert.equal(
    reviewHtmlToText('<p>سلام &amp; تست<br>خط دوم</p><script>bad()</script>'),
    'سلام & تست\nخط دوم',
  );
});

test('public WooCommerce review normalization preserves provenance-safe fields only', () => {
  const review = normalizePublicReview({
    id: 16986,
    product_id: 9961,
    reviewer: 'usr1',
    review: '<p>عالی بود</p>',
    rating: 5,
    verified: false,
    date_created_gmt: '2024-02-24T05:46:59',
    reviewer_email: 'must-not-migrate@example.test',
    reviewer_ip: '127.0.0.1',
  });
  assert.deepEqual(review, {
    id: 16986,
    productId: 9961,
    reviewer: 'usr1',
    rating: 5,
    verified: false,
    html: '<p>عالی بود</p>',
    text: 'عالی بود',
    createdAt: '2024-02-24T05:46:59.000Z',
    parentId: null,
  });
});

test('sales import accepts only explicit non-negative authoritative total_sales values', () => {
  assert.deepEqual(normalizeSalesRows([{ id: 9961, total_sales: 17 }], '2026-10-04T00:00:00Z'), [
    {
      sourceProductId: 9961,
      unitsSold: 17,
      sourceCutoffAt: '2026-10-04T00:00:00.000Z',
    },
  ]);
  assert.throws(
    () => normalizeSalesRows([{ id: 9961, total_sales: 'unknown' }], '2026-10-04T00:00:00Z'),
    /Invalid authoritative sales row/,
  );
});
