import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import {
  captureWooCommerceSnapshot,
  normalizeOrigin,
  parseInclude,
} from './woocommerce-snapshot.mjs';

function jsonResponse(body, total, totalPages) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      'x-wp-total': String(total),
      'x-wp-totalpages': String(totalPages),
    },
  });
}

function mockSource(expectedAuthorization) {
  const calls = [];
  const pages = new Map([
    [
      '/wp-json/wc/v3/products/categories|1',
      jsonResponse(
        [
          { id: 10, name: 'Parent', parent: 0 },
          { id: 11, name: 'Child', parent: 10 },
        ],
        2,
        1,
      ),
    ],
    [
      '/wp-json/wc/v3/products|1',
      jsonResponse(
        [
          { id: 100, name: 'Simple', type: 'simple', status: 'publish', categories: [{ id: 11 }] },
          {
            id: 101,
            name: 'Variable',
            type: 'variable',
            status: 'publish',
            categories: [{ id: 11 }],
          },
        ],
        3,
        2,
      ),
    ],
    [
      '/wp-json/wc/v3/products|2',
      jsonResponse(
        [
          {
            id: 103,
            name: 'Missing category',
            type: 'simple',
            status: 'draft',
            categories: [{ id: 99 }],
          },
        ],
        3,
        2,
      ),
    ],
    ['/wp-json/wc/v3/products/101/variations|1', jsonResponse([{ id: 102, sku: 'VAR-1' }], 1, 1)],
    ['/wp-json/wc/v3/customers|1', jsonResponse([{ id: 7, email: 'customer@example.test' }], 1, 1)],
    [
      '/wp-json/wc/v3/orders|1',
      jsonResponse(
        [
          {
            id: 900,
            customer_id: 7,
            status: 'processing',
            line_items: [{ id: 1, product_id: 100, variation_id: 0 }],
          },
          {
            id: 901,
            customer_id: 8,
            status: 'completed',
            line_items: [{ id: 2, product_id: 999, variation_id: 0 }],
          },
        ],
        2,
        1,
      ),
    ],
    [
      '/wp-json/wc/v3/products/reviews|1',
      jsonResponse([{ id: 800, product_id: 100, rating: 5 }], 1, 1),
    ],
  ]);

  async function fetchImpl(url, options) {
    const parsed = new URL(url);
    calls.push(parsed.href);
    assert.equal(options.headers.authorization, expectedAuthorization);
    assert.equal(parsed.searchParams.get('consumer_key'), null);
    assert.equal(parsed.searchParams.get('consumer_secret'), null);
    const key = parsed.pathname + '|' + parsed.searchParams.get('page');
    const response = pages.get(key);
    if (!response) return new Response(JSON.stringify({ code: 'not_found' }), { status: 404 });
    return response.clone();
  }

  return { fetchImpl, calls };
}

test('origin validation rejects embedded credentials and non-HTTPS production origins', () => {
  assert.equal(normalizeOrigin('https://daromarket.com/'), 'https://daromarket.com');
  assert.throws(() => normalizeOrigin('http://daromarket.com'), /HTTPS/);
  assert.throws(
    () => normalizeOrigin('https://user:pass@daromarket.com'),
    /must not contain credentials/,
  );
  assert.equal(normalizeOrigin('http://127.0.0.1:8080', true), 'http://127.0.0.1:8080');
});

test('include list is explicit and variations require Products', () => {
  assert.deepEqual(parseInclude('products,orders,products'), ['products', 'orders']);
  assert.throws(() => parseInclude('orders,variations'), /requires products/);
  assert.throws(() => parseInclude('products,secrets'), /Unsupported/);
});

test('snapshot streams deterministic files, hashes them, and reports unresolved legacy references', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-wc-snapshot-'));
  const key = 'ck_readonly';
  const secret = 'cs_super_secret';
  const authorization = 'Basic ' + Buffer.from(key + ':' + secret).toString('base64');
  const source = mockSource(authorization);
  const progress = [];

  try {
    const manifest = await captureWooCommerceSnapshot({
      origin: 'http://127.0.0.1:8123',
      consumerKey: key,
      consumerSecret: secret,
      outputDirectory: dir,
      allowHttp: true,
      fetchImpl: source.fetchImpl,
      capturedAt: '2026-10-09T00:00:00.000Z',
      concurrency: 2,
      progress: (...args) => progress.push(args),
    });

    assert.equal(manifest.schemaVersion, 2);
    assert.deepEqual(manifest.reconciliation.counts, {
      categories: 2,
      products: 3,
      variations: 1,
      customers: 1,
      orders: 2,
      reviews: 1,
    });
    assert.deepEqual(manifest.reconciliation.distributions.productTypes, {
      simple: 2,
      variable: 1,
    });
    assert.deepEqual(manifest.reconciliation.distributions.orderStatuses, {
      completed: 1,
      processing: 1,
    });
    assert.deepEqual(manifest.reconciliation.references.missingProductCategoryRefs, [
      { productId: 103, categoryId: 99 },
    ]);
    assert.deepEqual(manifest.reconciliation.references.missingOrderProductIds, [999]);
    assert.deepEqual(manifest.reconciliation.references.missingOrderCustomerIds, [8]);
    assert.equal(manifest.reconciliation.identitySets.currentProductIds, 3);
    assert.equal(manifest.reconciliation.identitySets.currentVariationIds, 1);
    assert.equal(manifest.reconciliation.identitySets.currentCustomerIds, 1);
    assert.match(manifest.files.customers.sha256, /^[a-f0-9]{64}$/);
    assert.ok(
      source.calls.some((call) => {
        const url = new URL(call);
        return url.pathname === '/wp-json/wc/v3/products' && url.searchParams.get('page') === '2';
      }),
    );
    assert.ok(source.calls.some((call) => call.includes('/products/101/variations')));
    assert.ok(
      progress.some(([kind, page, total]) => kind === 'products' && page === 2 && total === 2),
    );

    const manifestText = await fs.readFile(join(dir, 'manifest.json'), 'utf8');
    assert.equal(manifestText.includes(key), false);
    assert.equal(manifestText.includes(secret), false);
    assert.equal(manifestText.includes(authorization), false);
    assert.equal(await fs.stat(join(dir, 'customers.jsonl.partial')).catch(() => null), null);

    const productLines = (await fs.readFile(join(dir, 'products.jsonl'), 'utf8'))
      .trim()
      .split('\n')
      .map(JSON.parse);
    assert.deepEqual(
      productLines.map((row) => row.id),
      [100, 101, 103],
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('capture fails closed when source totals change between pages', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-wc-changing-'));
  let calls = 0;
  async function fetchImpl(url) {
    const parsed = new URL(url);
    calls += 1;
    if (parsed.searchParams.get('page') === '1')
      return jsonResponse([{ id: 1, type: 'simple', status: 'publish', categories: [] }], 2, 2);
    return jsonResponse([{ id: 2, type: 'simple', status: 'publish', categories: [] }], 3, 2);
  }

  try {
    await assert.rejects(
      captureWooCommerceSnapshot({
        origin: 'http://127.0.0.1:8123',
        consumerKey: 'ck',
        consumerSecret: 'cs',
        outputDirectory: dir,
        include: ['products'],
        allowHttp: true,
        fetchImpl,
      }),
      /changed during capture/,
    );
    assert.equal(calls, 2);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
