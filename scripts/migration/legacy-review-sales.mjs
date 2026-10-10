import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const SOURCE_KIND = 'legacy_woocommerce';
const DEFAULT_REVIEWS_URL = 'https://daromarket.com/wp-json/wc/store/v1/products/reviews';

function arg(name, fallback = undefined) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function flag(name) {
  return process.argv.includes(name);
}

function stableUuid(value) {
  const bytes = Buffer.from(createHash('sha256').update(value).digest().subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

function decodeEntities(value) {
  const named = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
  };
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (all, entity) => {
    if (entity[0] === '#') {
      const hex = entity[1]?.toLowerCase() === 'x';
      const raw = entity.slice(hex ? 2 : 1);
      const code = Number.parseInt(raw, hex ? 16 : 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : all;
    }
    return named[entity.toLowerCase()] ?? all;
  });
}

export function reviewHtmlToText(html) {
  return decodeEntities(
    String(html ?? '')
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?\s*>/gi, '\n')
      .replace(/<\/p\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizePublicReview(value) {
  if (!value || typeof value !== 'object') return null;
  const id = Number(value.id);
  const productId = Number(value.product_id);
  const rating = Number(value.rating);
  const reviewer = typeof value.reviewer === 'string' ? value.reviewer.trim() : '';
  const html = typeof value.review === 'string' ? value.review : '';
  const text = reviewHtmlToText(html);
  const rawDate = typeof value.date_created_gmt === 'string' ? value.date_created_gmt : '';
  const date = new Date(rawDate.endsWith('Z') ? rawDate : rawDate + 'Z');
  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !Number.isSafeInteger(productId) ||
    productId <= 0 ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    !reviewer ||
    reviewer.length > 200 ||
    !text ||
    text.length > 20_000 ||
    html.length > 50_000 ||
    !Number.isFinite(date.getTime())
  )
    return null;
  return {
    id,
    productId,
    reviewer,
    rating,
    verified: value.verified === true,
    html,
    text,
    createdAt: date.toISOString(),
    parentId:
      Number.isSafeInteger(Number(value.parent)) && Number(value.parent) > 0
        ? Number(value.parent)
        : null,
  };
}

export function normalizeSalesRows(value, cutoff) {
  if (!Array.isArray(value)) throw new Error('Sales export must be a JSON array.');
  const at = new Date(cutoff);
  if (!Number.isFinite(at.getTime())) throw new Error('--sales-cutoff must be a valid timestamp.');
  return value.map((row, index) => {
    const sourceProductId = Number(row?.id ?? row?.product_id);
    const unitsSold = Number(row?.total_sales);
    if (
      !Number.isSafeInteger(sourceProductId) ||
      sourceProductId <= 0 ||
      !Number.isSafeInteger(unitsSold) ||
      unitsSold < 0
    )
      throw new Error('Invalid authoritative sales row at index ' + index + '.');
    return { sourceProductId, unitsSold, sourceCutoffAt: at.toISOString() };
  });
}

export async function loadVerifiedApprovedReviews(manifestFile) {
  const fullPath = resolve(manifestFile);
  const manifest = JSON.parse(await fs.readFile(fullPath, 'utf8'));
  const descriptor = manifest?.files?.reviews;
  if (
    manifest?.sourceKind !== SOURCE_KIND ||
    manifest?.sourceOrigin !== 'https://daromarket.com' ||
    manifest?.mode !== 'read_only_snapshot' ||
    descriptor?.file !== 'reviews.jsonl' ||
    !Number.isSafeInteger(descriptor.count) ||
    descriptor.count < 0 ||
    !Number.isSafeInteger(descriptor.bytes) ||
    !/^[0-9a-f]{64}$/.test(descriptor.sha256 ?? '')
  )
    throw new Error('Invalid authoritative WooCommerce review manifest.');
  const data = await fs.readFile(resolve(dirname(fullPath), descriptor.file));
  if (
    data.length !== descriptor.bytes ||
    createHash('sha256').update(data).digest('hex') !== descriptor.sha256
  )
    throw new Error('Review source integrity check failed.');
  const lines = data
    .toString('utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim());
  if (lines.length !== descriptor.count) throw new Error('Review source count mismatch.');
  const ids = new Set();
  const approved = [];
  for (const line of lines) {
    const row = JSON.parse(line);
    if (!Number.isSafeInteger(row.id) || row.id <= 0 || ids.has(row.id))
      throw new Error('Invalid or duplicate review identity.');
    ids.add(row.id);
    if (row.status !== 'approved') continue;
    // Explicit projection: never persist reviewer_email or other private Woo fields.
    const publicRow = {
      id: row.id,
      product_id: row.product_id,
      reviewer: row.reviewer,
      review: row.review,
      rating: row.rating,
      verified: row.verified,
      date_created_gmt: row.date_created_gmt,
      parent: row.parent,
    };
    if (!normalizePublicReview(publicRow)) throw new Error('Invalid approved review.');
    approved.push(publicRow);
  }
  return approved;
}

async function fetchPublicReviews(baseUrl) {
  const all = [];
  let page = 1;
  let totalPages = 1;
  do {
    const url = new URL(baseUrl);
    url.searchParams.set('per_page', '100');
    url.searchParams.set('page', String(page));
    const response = await fetch(url, {
      headers: { 'user-agent': 'DaromarketMigration/1.0', accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error('Review source HTTP ' + response.status);
    const body = await response.json();
    if (!Array.isArray(body)) throw new Error('Review source returned a non-array payload.');
    all.push(...body);
    totalPages = Number(response.headers.get('x-wp-totalpages') ?? '1');
    if (!Number.isSafeInteger(totalPages) || totalPages < 1 || totalPages > 10_000)
      throw new Error('Invalid review source pagination.');
    page += 1;
  } while (page <= totalPages);
  return all;
}

async function loadPg() {
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  return require('pg');
}

async function productIdForLegacy(client, legacyProductId) {
  const result = await client.query(
    `select distinct p.id
       from sku s
       join product p on p.id=s.product_id
       where s.code=$1
       limit 2`,
    ['LEGACY-WC-' + legacyProductId],
  );
  return result.rows.length === 1 ? result.rows[0].id : null;
}

async function applyData(reviews, salesRows, databaseUrl) {
  const { Client } = await loadPg();
  const client = new Client({ connectionString: databaseUrl });
  const report = {
    reviews: { source: reviews.length, imported: 0, unmapped: [], invalid: [] },
    sales: { source: salesRows.length, imported: 0, unmapped: [] },
  };
  await client.connect();
  try {
    await client.query('begin');
    for (const raw of reviews) {
      const review = normalizePublicReview(raw);
      if (!review) {
        report.reviews.invalid.push(raw?.id ?? null);
        continue;
      }
      const productId = await productIdForLegacy(client, review.productId);
      if (!productId) {
        report.reviews.unmapped.push(review.productId);
        continue;
      }
      const id = stableUuid('daromarket:legacy-review:' + review.id);
      await client.query(
        `insert into product_review(
           id,product_id,source_kind,source_review_id,source_product_id,publication_status,
           reviewer_display_name,rating,verified_purchase,verified_purchase_evidence,
           review_text,source_body_html,source_parent_review_id,source_created_at,created_at
         ) values(
           $1,$2,$3,$4,$5,'published',$6,$7,$8,
           case when $8 then 'legacy_source' else null end,
           $9,$10,$11,$12,$12
         )
         on conflict(source_kind,source_review_id) do update set
           product_id=excluded.product_id,
           source_product_id=excluded.source_product_id,
           reviewer_display_name=excluded.reviewer_display_name,
           rating=excluded.rating,
           verified_purchase=excluded.verified_purchase,
           verified_purchase_evidence=excluded.verified_purchase_evidence,
           review_text=excluded.review_text,
           source_body_html=excluded.source_body_html,
           source_parent_review_id=excluded.source_parent_review_id,
           source_created_at=excluded.source_created_at,
           created_at=excluded.created_at,
           version=product_review.version+1,
           updated_at=now()
         where (
           product_review.product_id,
           product_review.source_product_id,
           product_review.reviewer_display_name,
           product_review.rating,
           product_review.verified_purchase,
           product_review.verified_purchase_evidence,
           product_review.review_text,
           product_review.source_body_html,
           product_review.source_parent_review_id,
           product_review.source_created_at,
           product_review.created_at
         ) is distinct from (
           excluded.product_id,
           excluded.source_product_id,
           excluded.reviewer_display_name,
           excluded.rating,
           excluded.verified_purchase,
           excluded.verified_purchase_evidence,
           excluded.review_text,
           excluded.source_body_html,
           excluded.source_parent_review_id,
           excluded.source_created_at,
           excluded.created_at
         )`,
        [
          id,
          productId,
          SOURCE_KIND,
          review.id,
          review.productId,
          review.reviewer,
          review.rating,
          review.verified,
          review.text,
          review.html,
          review.parentId,
          review.createdAt,
        ],
      );
      report.reviews.imported += 1;
    }

    for (const sale of salesRows) {
      const productId = await productIdForLegacy(client, sale.sourceProductId);
      if (!productId) {
        report.sales.unmapped.push(sale.sourceProductId);
        continue;
      }
      const id = stableUuid(
        'daromarket:legacy-sales:' + sale.sourceProductId + ':' + sale.sourceCutoffAt,
      );
      await client.query(
        `insert into legacy_product_sales_snapshot(
           id,product_id,source_kind,source_product_id,metric,units_sold,
           source_cutoff_at,source_evidence
         ) values($1,$2,$3,$4,'lifetime_units_sold',$5,$6,'wc_rest_total_sales')
         on conflict(source_kind,source_product_id,metric,source_cutoff_at) do update set
           product_id=excluded.product_id,
           units_sold=excluded.units_sold,
           source_evidence=excluded.source_evidence`,
        [id, productId, SOURCE_KIND, sale.sourceProductId, sale.unitsSold, sale.sourceCutoffAt],
      );
      report.sales.imported += 1;
    }
    await client.query('commit');
    return report;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

export async function run() {
  const reviewsUrl = arg('--reviews-url', DEFAULT_REVIEWS_URL);
  const snapshotOutput = resolve(arg('--snapshot-output', '.local/legacy-reviews-public.json'));
  const reportOutput = resolve(arg('--report', '.local/legacy-review-sales-reconciliation.json'));
  const reviewsManifest = arg('--reviews-snapshot-manifest');
  if (reviewsManifest && process.argv.includes('--reviews-url'))
    throw new Error('Choose either authenticated review snapshot or public review endpoint.');
  const reviews = reviewsManifest
    ? await loadVerifiedApprovedReviews(reviewsManifest)
    : await fetchPublicReviews(reviewsUrl);
  await fs.mkdir(resolve(snapshotOutput, '..'), { recursive: true }).catch(() => {});
  await fs.writeFile(
    snapshotOutput,
    JSON.stringify(
      {
        source: reviewsUrl,
        capturedAt: new Date().toISOString(),
        publicationScope: 'public-approved-reviews-only',
        count: reviews.length,
        reviews,
      },
      null,
      2,
    ),
    'utf8',
  );

  let salesRows = [];
  const salesFile = arg('--sales-file');
  if (salesFile) {
    const cutoff = arg('--sales-cutoff');
    if (!cutoff) throw new Error('--sales-cutoff is required with --sales-file.');
    salesRows = normalizeSalesRows(
      JSON.parse(await fs.readFile(resolve(salesFile), 'utf8')),
      cutoff,
    );
  }

  let result = {
    mode: 'snapshot-only',
    reviews: { source: reviews.length, imported: 0 },
    sales: { source: salesRows.length, imported: 0 },
    note: 'No database mutation. Only an explicit authoritative sales export may be applied.',
  };
  if (flag('--apply')) {
    const databaseUrl = process.env.DARO_MIGRATION_DB_URL;
    if (!databaseUrl) throw new Error('DARO_MIGRATION_DB_URL is required for --apply.');
    result = { mode: 'apply', ...(await applyData(reviews, salesRows, databaseUrl)) };
  }

  const report = {
    generatedAt: new Date().toISOString(),
    reviewSource: reviewsManifest ? 'verified-authenticated-snapshot' : reviewsUrl,
    salesSource: salesFile ? resolve(salesFile) : null,
    ...result,
  };
  await fs.mkdir(resolve(reportOutput, '..'), { recursive: true }).catch(() => {});
  await fs.writeFile(reportOutput, JSON.stringify(report, null, 2), 'utf8');
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await run().catch((error) => {
    process.stderr.write(String(error?.message ?? error) + '\n');
    process.exitCode = 1;
  });
}
