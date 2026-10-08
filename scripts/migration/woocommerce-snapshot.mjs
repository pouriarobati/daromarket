import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_INCLUDE = ['categories', 'products', 'variations', 'customers', 'orders', 'reviews'];
const ENDPOINTS = {
  categories: '/wp-json/wc/v3/products/categories',
  products: '/wp-json/wc/v3/products',
  customers: '/wp-json/wc/v3/customers',
  orders: '/wp-json/wc/v3/orders',
  reviews: '/wp-json/wc/v3/products/reviews',
};

function arg(name, fallback = undefined) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function flag(name) {
  return process.argv.includes(name);
}

export function normalizeOrigin(value, allowHttp = false) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash)
    throw new Error('WooCommerce origin must not contain credentials, query, or fragment.');
  if (url.pathname !== '/' && url.pathname !== '')
    throw new Error('WooCommerce origin must be an origin only, without a path.');
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:'))
    throw new Error('WooCommerce origin must use HTTPS.');
  return url.origin;
}

export function parseInclude(value) {
  const items = String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const include = items.length ? items : DEFAULT_INCLUDE;
  const invalid = include.filter((item) => !DEFAULT_INCLUDE.includes(item));
  if (invalid.length) throw new Error('Unsupported --include values: ' + invalid.join(', '));
  if (include.includes('variations') && !include.includes('products'))
    throw new Error('variations requires products in --include.');
  return [...new Set(include)];
}

function safeInteger(value, label) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid ' + label + '.');
  return parsed;
}

function idOf(value) {
  return safeInteger(value?.id, 'WooCommerce resource id');
}

function compareIds(a, b) {
  return idOf(a) - idOf(b);
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function stableJsonLine(value) {
  return JSON.stringify(value);
}

async function writeJsonLines(path, rows) {
  const sorted = [...rows].sort(compareIds);
  const content = sorted.map(stableJsonLine).join('\n') + (sorted.length ? '\n' : '');
  await fs.writeFile(path, content, 'utf8');
  return {
    count: sorted.length,
    bytes: Buffer.byteLength(content),
    sha256: sha256(content),
  };
}

function basicAuthHeader(key, secret) {
  return 'Basic ' + Buffer.from(key + ':' + secret, 'utf8').toString('base64');
}

function retryable(status) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

async function fetchWithRetry(url, options, attempts = 4) {
  let last;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok || !retryable(response.status) || attempt === attempts - 1) return response;
      last = new Error('WooCommerce source HTTP ' + response.status);
    } catch (error) {
      last = error;
      if (attempt === attempts - 1) throw error;
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250 * 2 ** attempt));
  }
  throw last;
}

export function createWooClient({
  origin,
  consumerKey,
  consumerSecret,
  allowHttp = false,
  fetchImpl = fetch,
}) {
  const normalizedOrigin = normalizeOrigin(origin, allowHttp);
  if (!consumerKey || !consumerSecret)
    throw new Error('WooCommerce read-only API credentials are required.');
  const authorization = basicAuthHeader(consumerKey, consumerSecret);

  async function request(path, searchParams = {}) {
    const url = new URL(path, normalizedOrigin);
    for (const [key, value] of Object.entries(searchParams)) {
      if (value !== undefined && value !== null && value !== '')
        url.searchParams.set(key, String(value));
    }
    const response = await fetchImpl(url, {
      headers: {
        accept: 'application/json',
        authorization,
        'user-agent': 'DaromarketMigration/1.0',
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok)
      throw new Error('WooCommerce source HTTP ' + response.status + ' for ' + url.pathname);
    const body = await response.json();
    if (!Array.isArray(body))
      throw new Error('WooCommerce source returned a non-array payload for ' + url.pathname);
    return { body, headers: response.headers };
  }

  async function paged(path, extra = {}, maxPages = 10_000) {
    const rows = [];
    let page = 1;
    let totalPages = 1;
    do {
      const { body, headers } = await request(path, {
        per_page: 100,
        page,
        orderby: 'id',
        order: 'asc',
        ...extra,
      });
      rows.push(...body);
      const rawTotalPages = headers.get('x-wp-totalpages');
      totalPages = rawTotalPages ? safeInteger(rawTotalPages, 'WooCommerce pagination') : page;
      if (totalPages > maxPages)
        throw new Error('WooCommerce source pagination exceeds --max-pages.');
      page += 1;
    } while (page <= totalPages);
    const seen = new Set();
    for (const row of rows) {
      const id = idOf(row);
      if (seen.has(id)) throw new Error('Duplicate WooCommerce resource id ' + id + ' at ' + path);
      seen.add(id);
    }
    return rows.sort(compareIds);
  }

  return { origin: normalizedOrigin, request, paged };
}

function countsBy(rows, field) {
  const out = {};
  for (const row of rows) {
    const key = String(row?.[field] ?? 'unknown');
    out[key] = (out[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

function uniquePositiveIds(values) {
  return new Set(values.map(Number).filter((value) => Number.isSafeInteger(value) && value > 0));
}

export function buildReconciliation(snapshot) {
  const products = snapshot.products ?? [];
  const categories = snapshot.categories ?? [];
  const customers = snapshot.customers ?? [];
  const orders = snapshot.orders ?? [];
  const variations = snapshot.variations ?? [];

  const productIds = uniquePositiveIds(products.map((item) => item.id));
  const categoryIds = uniquePositiveIds(categories.map((item) => item.id));
  const customerIds = uniquePositiveIds(customers.map((item) => item.id));

  const missingCategoryParents = categories
    .filter((item) => Number(item.parent) > 0 && !categoryIds.has(Number(item.parent)))
    .map((item) => ({ id: Number(item.id), parentId: Number(item.parent) }));

  const missingProductCategoryRefs = [];
  for (const product of products) {
    for (const category of Array.isArray(product.categories) ? product.categories : []) {
      const categoryId = Number(category?.id);
      if (categoryId > 0 && !categoryIds.has(categoryId))
        missingProductCategoryRefs.push({ productId: Number(product.id), categoryId });
    }
  }

  const orderProductIds = [];
  const orderCustomerIds = [];
  for (const order of orders) {
    const customerId = Number(order.customer_id);
    if (customerId > 0) orderCustomerIds.push(customerId);
    for (const line of Array.isArray(order.line_items) ? order.line_items : []) {
      const productId = Number(line?.product_id);
      if (productId > 0) orderProductIds.push(productId);
    }
  }

  const missingOrderProductIds = [...uniquePositiveIds(orderProductIds)]
    .filter((id) => !productIds.has(id))
    .sort((a, b) => a - b);
  const missingOrderCustomerIds = [...uniquePositiveIds(orderCustomerIds)]
    .filter((id) => !customerIds.has(id))
    .sort((a, b) => a - b);

  const variationParentIssues = variations
    .filter((item) => Number(item.parent_id) <= 0 || !productIds.has(Number(item.parent_id)))
    .map((item) => ({ id: Number(item.id), parentId: Number(item.parent_id) }));

  return {
    counts: {
      categories: categories.length,
      products: products.length,
      variations: variations.length,
      customers: customers.length,
      orders: orders.length,
      reviews: snapshot.reviews?.length ?? 0,
    },
    distributions: {
      productTypes: countsBy(products, 'type'),
      productStatuses: countsBy(products, 'status'),
      orderStatuses: countsBy(orders, 'status'),
    },
    references: {
      missingCategoryParents,
      missingProductCategoryRefs,
      missingOrderProductIds,
      missingOrderCustomerIds,
      variationParentIssues,
    },
  };
}

async function mapBounded(items, concurrency, mapper) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, worker),
  );
  return results;
}

async function captureSnapshot(client, include, maxPages) {
  const snapshot = {};
  for (const kind of ['categories', 'products', 'customers', 'orders', 'reviews']) {
    if (!include.includes(kind)) continue;
    const extra = kind === 'orders' ? { status: 'any' } : {};
    snapshot[kind] = await client.paged(ENDPOINTS[kind], extra, maxPages);
  }

  if (include.includes('variations')) {
    const variableProducts = snapshot.products.filter((product) => product.type === 'variable');
    const groups = await mapBounded(variableProducts, 4, async (product) => {
      const rows = await client.paged(
        '/wp-json/wc/v3/products/' + idOf(product) + '/variations',
        {},
        maxPages,
      );
      return rows.map((row) => ({ ...row, parent_id: idOf(product) }));
    });
    snapshot.variations = groups.flat().sort(compareIds);
  }
  return snapshot;
}

export async function captureWooCommerceSnapshot(options) {
  const {
    origin,
    consumerKey,
    consumerSecret,
    outputDirectory,
    include = DEFAULT_INCLUDE,
    maxPages = 10_000,
    allowHttp = false,
    fetchImpl = fetch,
    capturedAt = new Date().toISOString(),
  } = options;

  const client =
    fetchImpl === fetch
      ? {
          ...createWooClient({ origin, consumerKey, consumerSecret, allowHttp }),
          paged: async (path, extra, pages) => {
            const rows = [];
            let page = 1;
            let totalPages = 1;
            do {
              const url = new URL(path, normalizeOrigin(origin, allowHttp));
              for (const [key, value] of Object.entries({
                per_page: 100,
                page,
                orderby: 'id',
                order: 'asc',
                ...extra,
              })) {
                if (value !== undefined && value !== null && value !== '')
                  url.searchParams.set(key, String(value));
              }
              const response = await fetchWithRetry(url, {
                headers: {
                  accept: 'application/json',
                  authorization: basicAuthHeader(consumerKey, consumerSecret),
                  'user-agent': 'DaromarketMigration/1.0',
                },
              });
              if (!response.ok)
                throw new Error(
                  'WooCommerce source HTTP ' + response.status + ' for ' + url.pathname,
                );
              const body = await response.json();
              if (!Array.isArray(body))
                throw new Error(
                  'WooCommerce source returned a non-array payload for ' + url.pathname,
                );
              rows.push(...body);
              const raw = response.headers.get('x-wp-totalpages');
              totalPages = raw ? safeInteger(raw, 'WooCommerce pagination') : page;
              if (totalPages > pages)
                throw new Error('WooCommerce source pagination exceeds --max-pages.');
              page += 1;
            } while (page <= totalPages);
            const seen = new Set();
            for (const row of rows) {
              const id = idOf(row);
              if (seen.has(id))
                throw new Error('Duplicate WooCommerce resource id ' + id + ' at ' + path);
              seen.add(id);
            }
            return rows.sort(compareIds);
          },
        }
      : createWooClient({ origin, consumerKey, consumerSecret, allowHttp, fetchImpl });

  const snapshot = await captureSnapshot(client, parseInclude(include.join(',')), maxPages);
  const reconciliation = buildReconciliation(snapshot);
  const output = resolve(outputDirectory);
  await fs.mkdir(output, { recursive: true });

  const files = {};
  for (const kind of DEFAULT_INCLUDE) {
    if (!(kind in snapshot)) continue;
    const file = kind + '.jsonl';
    files[kind] = { file, ...(await writeJsonLines(resolve(output, file), snapshot[kind])) };
  }

  const manifest = {
    schemaVersion: 1,
    sourceKind: 'legacy_woocommerce',
    sourceOrigin: normalizeOrigin(origin, allowHttp),
    capturedAt,
    mode: 'read_only_snapshot',
    credentialTransport: 'http_basic_authorization_header',
    containsPersonalData: Boolean(snapshot.customers || snapshot.orders),
    include: parseInclude(include.join(',')),
    files,
    reconciliation,
  };
  await fs.writeFile(
    resolve(output, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8',
  );
  return manifest;
}

export async function run() {
  if (flag('--help')) {
    process.stdout.write(
      [
        'WooCommerce production migration snapshot (read-only).',
        '',
        'Required environment:',
        '  DARO_WC_ORIGIN',
        '  DARO_WC_CONSUMER_KEY',
        '  DARO_WC_CONSUMER_SECRET',
        '',
        'Options:',
        '  --output <dir>       default .local/migration/woocommerce/<timestamp>',
        '  --include <csv>      categories,products,variations,customers,orders,reviews',
        '  --max-pages <n>      default 10000',
        '',
        'The command never mutates WooCommerce or the Daromarket database.',
        '',
      ].join('\n'),
    );
    return;
  }

  const capturedAt = new Date().toISOString();
  const output =
    arg('--output') ?? '.local/migration/woocommerce/' + capturedAt.replace(/[:.]/g, '-');
  const include = parseInclude(arg('--include', DEFAULT_INCLUDE.join(',')));
  const maxPages = safeInteger(arg('--max-pages', '10000'), '--max-pages');
  if (maxPages < 1) throw new Error('--max-pages must be at least 1.');

  const manifest = await captureWooCommerceSnapshot({
    origin: process.env.DARO_WC_ORIGIN,
    consumerKey: process.env.DARO_WC_CONSUMER_KEY,
    consumerSecret: process.env.DARO_WC_CONSUMER_SECRET,
    outputDirectory: output,
    include,
    maxPages,
    capturedAt,
  });

  process.stdout.write(
    JSON.stringify(
      {
        output: resolve(output),
        counts: manifest.reconciliation.counts,
        orderStatuses: manifest.reconciliation.distributions.orderStatuses,
        referenceIssues: Object.fromEntries(
          Object.entries(manifest.reconciliation.references).map(([key, value]) => [
            key,
            value.length,
          ]),
        ),
      },
      null,
      2,
    ) + '\n',
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch((error) => {
    process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
    process.exitCode = 1;
  });
}
