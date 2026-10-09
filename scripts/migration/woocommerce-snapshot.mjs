import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_INCLUDE = ['categories', 'products', 'variations', 'customers', 'orders', 'reviews'];
const CUSTOMER_FIELDS = [
  'id',
  'date_created',
  'date_modified',
  'email',
  'first_name',
  'last_name',
  'role',
  'username',
  'billing',
  'shipping',
  'is_paying_customer',
  'meta_data',
].join(',');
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

function boundedInteger(value, label, min, max) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max)
    throw new Error(label + ' must be an integer between ' + min + ' and ' + max + '.');
  return parsed;
}

function idOf(value) {
  return boundedInteger(value?.id, 'WooCommerce resource id', 1, Number.MAX_SAFE_INTEGER);
}

export function normalizeOrigin(value, allowHttp = false) {
  if (!value) throw new Error('DARO_WC_ORIGIN is required.');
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
  const parsed = String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const include = parsed.length ? [...new Set(parsed)] : DEFAULT_INCLUDE;
  const invalid = include.filter((item) => !DEFAULT_INCLUDE.includes(item));
  if (invalid.length) throw new Error('Unsupported --include values: ' + invalid.join(', '));
  if (include.includes('variations') && !include.includes('products'))
    throw new Error('variations requires products in --include.');
  return include;
}

function authorizationHeader(key, secret) {
  if (!key || !secret) throw new Error('WooCommerce API credentials are required.');
  return 'Basic ' + Buffer.from(key + ':' + secret, 'utf8').toString('base64');
}

function retryable(status) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

async function fetchResponse(fetchImpl, url, options, attempts = 5) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        ...options,
        signal: AbortSignal.timeout(60_000),
      });
      if (response.ok || !retryable(response.status) || attempt === attempts - 1) return response;
      lastError = new Error('WooCommerce source HTTP ' + response.status);
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1) throw error;
    }
    await new Promise((done) => setTimeout(done, 250 * 2 ** attempt));
  }
  throw lastError;
}

function safeHeaderInt(headers, name, fallback) {
  const value = headers.get(name);
  if (value === null) return fallback;
  return boundedInteger(value, name, 0, Number.MAX_SAFE_INTEGER);
}

export function createWooClient({
  origin,
  consumerKey,
  consumerSecret,
  allowHttp = false,
  fetchImpl = fetch,
}) {
  const normalizedOrigin = normalizeOrigin(origin, allowHttp);
  const authorization = authorizationHeader(consumerKey, consumerSecret);

  async function page(path, pageNumber, extra = {}, maxPages = 10_000) {
    const url = new URL(path, normalizedOrigin);
    const params = {
      per_page: 100,
      page: pageNumber,
      orderby: 'id',
      order: 'asc',
      context: 'edit',
      ...extra,
    };
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '')
        url.searchParams.set(key, String(value));
    }

    const response = await fetchResponse(fetchImpl, url, {
      headers: {
        accept: 'application/json',
        authorization,
        'user-agent': 'DaromarketMigration/1.0',
      },
    });
    if (!response.ok)
      throw new Error('WooCommerce source HTTP ' + response.status + ' for ' + url.pathname);

    const rows = await response.json();
    if (!Array.isArray(rows))
      throw new Error('WooCommerce source returned a non-array payload for ' + url.pathname);

    const reportedTotalPages = safeHeaderInt(response.headers, 'x-wp-totalpages', pageNumber);
    const total = safeHeaderInt(response.headers, 'x-wp-total', rows.length);
    const totalPages = reportedTotalPages === 0 && total === 0 ? 1 : reportedTotalPages;
    if (totalPages < 1 || totalPages > maxPages)
      throw new Error('WooCommerce source pagination exceeds --max-pages for ' + url.pathname);

    rows.sort((a, b) => idOf(a) - idOf(b));
    return { rows, total, totalPages };
  }

  return { origin: normalizedOrigin, page };
}

function increment(map, key) {
  const normalized = String(key ?? 'unknown');
  map.set(normalized, (map.get(normalized) ?? 0) + 1);
}

function sortedObject(map) {
  return Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

async function capturePagedResource({
  client,
  kind,
  path,
  extra,
  outputDirectory,
  concurrency,
  maxPages,
  onRow,
  progress,
}) {
  const finalPath = resolve(outputDirectory, kind + '.jsonl');
  const partialPath = finalPath + '.partial';
  await fs.writeFile(partialPath, '', 'utf8');
  const handle = await fs.open(partialPath, 'a');
  const hash = createHash('sha256');
  let count = 0;
  let bytes = 0;
  let lastId = 0;
  let expectedTotal;
  let expectedPages;

  const appendPage = async (result, pageNumber) => {
    if (expectedTotal === undefined) {
      expectedTotal = result.total;
      expectedPages = result.totalPages;
    } else if (result.total !== expectedTotal || result.totalPages !== expectedPages) {
      throw new Error(
        kind +
          ' changed during capture (page ' +
          pageNumber +
          '). Re-run from a stable source or during the cutover write-freeze.',
      );
    }

    for (const row of result.rows) {
      const id = idOf(row);
      if (id <= lastId)
        throw new Error(
          kind + ' is not strictly ordered by stable WooCommerce id at id ' + id + '.',
        );
      lastId = id;
      onRow?.(row);
      const line = JSON.stringify(row) + '\n';
      hash.update(line);
      bytes += Buffer.byteLength(line);
      count += 1;
      await handle.write(line);
    }
  };

  try {
    const first = await client.page(path, 1, extra, maxPages);
    await appendPage(first, 1);
    const totalPages = first.totalPages;
    progress(kind, 1, totalPages, first.total);

    for (let start = 2; start <= totalPages; start += concurrency) {
      const pages = Array.from(
        { length: Math.min(concurrency, totalPages - start + 1) },
        (_, index) => start + index,
      );
      const results = await Promise.all(
        pages.map((pageNumber) => client.page(path, pageNumber, extra, maxPages)),
      );
      for (let index = 0; index < pages.length; index += 1)
        await appendPage(results[index], pages[index]);
      progress(kind, pages.at(-1), totalPages, first.total);
    }
  } finally {
    await handle.close();
  }

  if (expectedTotal !== count)
    throw new Error(
      kind +
        ' count mismatch: source header=' +
        expectedTotal +
        ', captured=' +
        count +
        '. Re-run from a stable source.',
    );

  await fs.rename(partialPath, finalPath);
  return {
    file: kind + '.jsonl',
    count,
    bytes,
    sha256: hash.digest('hex'),
  };
}

async function captureVariations({
  client,
  parentIds,
  outputDirectory,
  concurrency,
  maxPages,
  onRow,
  progress,
}) {
  const kind = 'variations';
  const finalPath = resolve(outputDirectory, kind + '.jsonl');
  const partialPath = finalPath + '.partial';
  await fs.writeFile(partialPath, '', 'utf8');
  const handle = await fs.open(partialPath, 'a');
  const hash = createHash('sha256');
  const seen = new Set();
  let count = 0;
  let bytes = 0;

  async function oneParent(parentId) {
    const rows = [];
    const first = await client.page(
      '/wp-json/wc/v3/products/' + parentId + '/variations',
      1,
      {},
      maxPages,
    );
    rows.push(...first.rows);
    for (let page = 2; page <= first.totalPages; page += 1) {
      const result = await client.page(
        '/wp-json/wc/v3/products/' + parentId + '/variations',
        page,
        {},
        maxPages,
      );
      if (result.total !== first.total || result.totalPages !== first.totalPages)
        throw new Error('Variations changed during capture for Product ' + parentId + '.');
      rows.push(...result.rows);
    }
    if (rows.length !== first.total)
      throw new Error('Variation count mismatch for Product ' + parentId + '.');
    return rows.map((row) => ({ ...row, parent_id: parentId }));
  }

  try {
    for (let start = 0; start < parentIds.length; start += concurrency) {
      const parents = parentIds.slice(start, start + concurrency);
      const groups = await Promise.all(parents.map(oneParent));
      for (const group of groups) {
        group.sort((a, b) => idOf(a) - idOf(b));
        for (const row of group) {
          const id = idOf(row);
          if (seen.has(id)) throw new Error('Duplicate WooCommerce Variation id ' + id + '.');
          seen.add(id);
          onRow?.(row);
          const line = JSON.stringify(row) + '\n';
          hash.update(line);
          bytes += Buffer.byteLength(line);
          count += 1;
          await handle.write(line);
        }
      }
      progress(kind, Math.min(start + parents.length, parentIds.length), parentIds.length, null);
    }
  } finally {
    await handle.close();
  }

  await fs.rename(partialPath, finalPath);
  return {
    file: kind + '.jsonl',
    count,
    bytes,
    sha256: hash.digest('hex'),
  };
}

export async function captureWooCommerceSnapshot(options) {
  const {
    origin,
    consumerKey,
    consumerSecret,
    outputDirectory,
    include = DEFAULT_INCLUDE,
    concurrency = 8,
    maxPages = 10_000,
    allowHttp = false,
    fetchImpl = fetch,
    capturedAt = new Date().toISOString(),
    progress = () => {},
  } = options;

  const selected = parseInclude(Array.isArray(include) ? include.join(',') : include);
  const client = createWooClient({
    origin,
    consumerKey,
    consumerSecret,
    allowHttp,
    fetchImpl,
  });
  const output = resolve(outputDirectory);
  await fs.mkdir(output, { recursive: true });

  const categoryIds = new Set();
  const categoryParents = [];
  const productIds = new Set();
  const variableProductIds = [];
  const customerIds = new Set();
  const variationIds = new Set();
  const missingProductCategoryRefs = [];
  const missingOrderProductIds = new Set();
  const missingOrderCustomerIds = new Set();
  const productTypes = new Map();
  const productStatuses = new Map();
  const orderStatuses = new Map();
  const files = {};

  if (selected.includes('categories')) {
    files.categories = await capturePagedResource({
      client,
      kind: 'categories',
      path: ENDPOINTS.categories,
      outputDirectory: output,
      concurrency,
      maxPages,
      progress,
      onRow(row) {
        const id = idOf(row);
        categoryIds.add(id);
        categoryParents.push({ id, parentId: Number(row.parent) || 0 });
      },
    });
  }

  if (selected.includes('products')) {
    files.products = await capturePagedResource({
      client,
      kind: 'products',
      path: ENDPOINTS.products,
      extra: { before: capturedAt },
      outputDirectory: output,
      concurrency,
      maxPages,
      progress,
      onRow(row) {
        const id = idOf(row);
        productIds.add(id);
        increment(productTypes, row.type);
        increment(productStatuses, row.status);
        if (row.type === 'variable') variableProductIds.push(id);
        if (selected.includes('categories')) {
          for (const category of Array.isArray(row.categories) ? row.categories : []) {
            const categoryId = Number(category?.id);
            if (categoryId > 0 && !categoryIds.has(categoryId))
              missingProductCategoryRefs.push({ productId: id, categoryId });
          }
        }
      },
    });
  }

  if (selected.includes('variations')) {
    variableProductIds.sort((a, b) => a - b);
    files.variations = await captureVariations({
      client,
      parentIds: variableProductIds,
      outputDirectory: output,
      concurrency: Math.min(concurrency, 8),
      maxPages,
      progress,
      onRow(row) {
        const id = idOf(row);
        variationIds.add(id);
        if (!productIds.has(Number(row.parent_id)))
          throw new Error('Variation ' + id + ' has an unknown Product parent.');
      },
    });
  }

  if (selected.includes('customers')) {
    files.customers = await capturePagedResource({
      client,
      kind: 'customers',
      path: ENDPOINTS.customers,
      extra: { before: capturedAt, _fields: CUSTOMER_FIELDS },
      outputDirectory: output,
      concurrency: Math.min(concurrency * 2, 16),
      maxPages,
      progress,
      onRow(row) {
        customerIds.add(idOf(row));
      },
    });
  }

  if (selected.includes('orders')) {
    files.orders = await capturePagedResource({
      client,
      kind: 'orders',
      path: ENDPOINTS.orders,
      extra: { status: 'any', before: capturedAt },
      outputDirectory: output,
      concurrency,
      maxPages,
      progress,
      onRow(order) {
        increment(orderStatuses, order.status);
        const customerId = Number(order.customer_id);
        if (selected.includes('customers') && customerId > 0 && !customerIds.has(customerId))
          missingOrderCustomerIds.add(customerId);
        if (selected.includes('products')) {
          for (const line of Array.isArray(order.line_items) ? order.line_items : []) {
            const productId = Number(line?.product_id);
            if (productId > 0 && !productIds.has(productId)) missingOrderProductIds.add(productId);
          }
        }
      },
    });
  }

  if (selected.includes('reviews')) {
    files.reviews = await capturePagedResource({
      client,
      kind: 'reviews',
      path: ENDPOINTS.reviews,
      extra: { before: capturedAt },
      outputDirectory: output,
      concurrency,
      maxPages,
      progress,
    });
  }

  const missingCategoryParents = selected.includes('categories')
    ? categoryParents
        .filter((item) => item.parentId > 0 && !categoryIds.has(item.parentId))
        .sort((a, b) => a.id - b.id)
    : [];

  const manifest = {
    schemaVersion: 2,
    sourceKind: 'legacy_woocommerce',
    sourceOrigin: client.origin,
    capturedAt,
    completedAt: new Date().toISOString(),
    mode: 'read_only_snapshot',
    credentialTransport: 'http_basic_authorization_header',
    containsPersonalData: selected.includes('customers') || selected.includes('orders'),
    include: selected,
    capture: { concurrency, maxPages },
    files,
    reconciliation: {
      counts: Object.fromEntries(
        DEFAULT_INCLUDE.filter((kind) => files[kind]).map((kind) => [kind, files[kind].count]),
      ),
      distributions: {
        productTypes: sortedObject(productTypes),
        productStatuses: sortedObject(productStatuses),
        orderStatuses: sortedObject(orderStatuses),
      },
      references: {
        missingCategoryParents,
        missingProductCategoryRefs,
        missingOrderProductIds: [...missingOrderProductIds].sort((a, b) => a - b),
        missingOrderCustomerIds: [...missingOrderCustomerIds].sort((a, b) => a - b),
      },
      identitySets: {
        currentProductIds: productIds.size,
        currentVariationIds: variationIds.size,
        currentCustomerIds: customerIds.size,
      },
    },
  };

  await fs.writeFile(
    resolve(output, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8',
  );
  return manifest;
}

function consoleProgress(kind, current, total, sourceTotal) {
  const suffix = sourceTotal === null ? '' : ' rows=' + sourceTotal;
  process.stderr.write('[' + kind + '] ' + current + '/' + total + suffix + '\n');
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
        '  --concurrency <n>    default 8; allowed 1..16',
        '  --max-pages <n>      default 10000',
        '',
        'The command performs GET requests only and never mutates WooCommerce or the Daromarket database.',
        '',
      ].join('\n'),
    );
    return;
  }

  const capturedAt = new Date().toISOString();
  const output =
    arg('--output') ?? '.local/migration/woocommerce/' + capturedAt.replace(/[:.]/g, '-');
  const include = parseInclude(arg('--include', DEFAULT_INCLUDE.join(',')));
  const concurrency = boundedInteger(arg('--concurrency', '8'), '--concurrency', 1, 16);
  const maxPages = boundedInteger(arg('--max-pages', '10000'), '--max-pages', 1, 100_000);

  const manifest = await captureWooCommerceSnapshot({
    origin: process.env.DARO_WC_ORIGIN,
    consumerKey: process.env.DARO_WC_CONSUMER_KEY,
    consumerSecret: process.env.DARO_WC_CONSUMER_SECRET,
    outputDirectory: output,
    include,
    concurrency,
    maxPages,
    capturedAt,
    progress: consoleProgress,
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
