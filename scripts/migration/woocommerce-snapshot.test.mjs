import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import {
  buildReconciliation,
  captureWooCommerceSnapshot,
  normalizeOrigin,
  parseInclude,
} from './woocommerce-snapshot.mjs';

function headers(values = {}) {
  return new Headers(values);
}

function mockFetch(expectedAuthorization) {
  const calls = [];
  const data = {
    '/wp-json/wc/v3/products/categories': [
      { id: 10, name: 'Parent', parent: 0 },
      { id: 11, name: 'Child', parent: 10 },
    ],
    '/wp-json/wc/v3/products': [
      {
        id: 100,
        name: 'Simple',
        type: 'simple',
        status: 'publish',
        categories: [{ id: 11 }],
      },
      {
        id: 101,
        name: 'Variable',
        type: 'variable',
        status: 'publish',
        categories: [{ id: 11 }],
      },
    ],
    '/wp-json/wc/v3/products/101/variations': [{ id: 102, sku: 'VAR-1' }],
    '/wp-json/wc/v3/customers': [{ id: 7, email: 'customer@example.test' }],
    '/wp-json/wc/v3/orders': [
      {
        id: 900,
        customer_id: 7,
        status: 'processing',
        line_items: [{ id: 1, product_id: 100, variation_id: 0 }],
      },
      {
        id: 901,
        customer_id: 0,
        status: 'completed',
        line_items: [{ id: 2, product_id: 999, variation_id: 0 }],
      },
    ],
    '/wp-json/wc/v3/products/reviews': [{ id: 800, product_id: 100, rating: 5 }],
  };

  async function fetchImpl(url, options) {
    const parsed = new URL(url);
    calls.push({ url: parsed.href, authorization: options.headers.authorization });
    assert.equal(options.headers.authorization, expectedAuthorization);
    assert.equal(parsed.searchParams.get('consumer_key'), null);
    assert.equal(parsed.searchParams.get('consumer_secret'), null);
    const body = data[parsed.pathname];
    if (!body) return new Response(JSON.stringify({ code: 'not_found' }), { status: 404 });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: headers({
        'content-type': 'application/json',
        'x-wp-totalpages': '1',
        'x-wp-total': String(body.length),
      }),
    });
  }

  return { fetchImpl, calls };
}

test('origin validation refuses embedded credentials and non-HTTPS production origins', () => {
  assert.equal(normalizeOrigin('https://daromarket.com/'), 'https://daromarket.com');
  assert.throws(() => normalizeOrigin('http://daromarket.com'), /HTTPS/);
  assert.throws(
    () => normalizeOrigin('https://user:pass@daromarket.com'),
    /must not contain credentials/,
  );
  assert.equal(normalizeOrigin('http://127.0.0.1:8080', true), 'http://127.0.0.1:8080');
});

test('include list is explicit and variations cannot be captured without products', () => {
  assert.deepEqual(parseInclude('products,orders,products'), ['products', 'orders']);
  assert.throws(() => parseInclude('orders,variations'), /requires products/);
  assert.throws(() => parseInclude('products,secrets'), /Unsupported/);
});

test('reconciliation preserves historical missing-product references instead of fabricating matches', () => {
  const report = buildReconciliation({
    categories: [{ id: 10, parent: 0 }],
    products: [{ id: 100, type: 'simple', status: 'publish', categories: [{ id: 10 }] }],
    variations: [],
    customers: [{ id: 7 }],
    orders: [
      {
        id: 900,
        customer_id: 8,
        status: 'completed',
        line_items: [{ product_id: 999 }],
      },
    ],
    reviews: [],
  });
  assert.deepEqual(report.references.missingOrderProductIds, [999]);
  assert.deepEqual(report.references.missingOrderCustomerIds, [8]);
  assert.equal(report.distributions.orderStatuses.completed, 1);
});

test('snapshot captures all approved migration domains with hashes and no secret leakage', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-wc-snapshot-'));
  const key = 'ck_readonly';
  const secret = 'cs_super_secret';
  const expectedAuthorization =
    'Basic ' + Buffer.from(key + ':' + secret, 'utf8').toString('base64');
  const { fetchImpl, calls } = mockFetch(expectedAuthorization);

  try {
    const manifest = await captureWooCommerceSnapshot({
      origin: 'http://127.0.0.1:8123',
      consumerKey: key,
      consumerSecret: secret,
      outputDirectory: dir,
      allowHttp: true,
      fetchImpl,
      capturedAt: '2026-10-09T00:00:00.000Z',
    });

    assert.deepEqual(manifest.reconciliation.counts, {
      categories: 2,
      products: 2,
      variations: 1,
      customers: 1,
      orders: 2,
      reviews: 1,
    });
    assert.deepEqual(manifest.reconciliation.distributions.orderStatuses, {
      completed: 1,
      processing: 1,
    });
    assert.deepEqual(manifest.reconciliation.references.missingOrderProductIds, [999]);
    assert.equal(manifest.files.orders.count, 2);
    assert.match(manifest.files.orders.sha256, /^[a-f0-9]{64}$/);
    assert.equal(manifest.containsPersonalData, true);
    assert.ok(calls.some((call) => call.url.includes('/products/101/variations')));

    const manifestText = await fs.readFile(join(dir, 'manifest.json'), 'utf8');
    assert.equal(manifestText.includes(key), false);
    assert.equal(manifestText.includes(secret), false);
    assert.equal(manifestText.includes(expectedAuthorization), false);

    const orders = await fs.readFile(join(dir, 'orders.jsonl'), 'utf8');
    assert.match(orders, /customer@example\.test|processing/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
