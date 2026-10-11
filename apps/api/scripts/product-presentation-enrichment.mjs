import { randomUUID } from 'node:crypto';
import pg from 'pg';
import {
  buildWebIndexes,
  classifyProduct,
  jsonStructurallyEqual,
  matchWebProduct,
  normalizeText,
} from '../../../scripts/foundation/product-presentation-enrichment-rules.mjs';

const GENERATOR_VERSION = 'product-presentation-v4';
const WEB_ORIGIN = 'https://daromarket.com';
const apply = process.argv.includes('--apply');
const noWeb = process.argv.includes('--no-web');
const refreshGenerated = process.argv.includes('--refresh-generated');
const databaseUrl = process.env.DARO_DB_URL;

if (!databaseUrl) throw new Error('DARO_DB_URL is required');
if (apply) {
  if (noWeb) throw new Error('Applying product enrichment requires source-backed web matching');
  const target = new URL(databaseUrl);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
    target.pathname !== '/daromarket' ||
    process.env.DARO_ENV !== 'development'
  )
    throw new Error('Product enrichment writes require explicit local development database');
}

const pool = new pg.Pool({
  connectionString: databaseUrl,
  max: 2,
  ssl: process.env.DARO_DB_TLS === 'verify-full' ? { rejectUnauthorized: true } : false,
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(url, attempt = 1) {
  const response = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'DaromarketCatalogEnrichment/1.0',
    },
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => {
    if (attempt >= 3) throw error;
    return null;
  });

  if (!response) {
    await sleep(700 * attempt);
    return fetchJson(url, attempt + 1);
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (attempt < 3 && (response.status === 429 || response.status >= 500)) {
      await sleep(700 * attempt);
      return fetchJson(url, attempt + 1);
    }
    throw new Error('Public catalog request failed: ' + response.status + ' ' + url);
  }
  return {
    body: await response.json(),
    total: Number(response.headers.get('x-wp-total') ?? 0),
    pages: Number(response.headers.get('x-wp-totalpages') ?? 1),
  };
}

async function fetchPaged(path, query = {}) {
  const firstUrl = new URL(path, WEB_ORIGIN);
  firstUrl.searchParams.set('per_page', '100');
  firstUrl.searchParams.set('page', '1');
  for (const [key, value] of Object.entries(query)) firstUrl.searchParams.set(key, String(value));
  const first = await fetchJson(firstUrl);
  const items = [...first.body];

  for (let page = 2; page <= first.pages; page += 1) {
    await sleep(120);
    const url = new URL(firstUrl);
    url.searchParams.set('page', String(page));
    const result = await fetchJson(url);
    items.push(...result.body);
  }
  return { items, total: first.total };
}

async function webEvidence() {
  if (noWeb)
    return {
      products: [],
      indexes: buildWebIndexes([]),
      featured: new Set(),
      popularityRank: new Map(),
      recentDates: new Map(),
    };

  const store = await fetchPaged('/wp-json/wc/store/v1/products');
  const featuredPage = await fetchPaged('/wp-json/wc/store/v1/products', { featured: 'true' });
  const popular = await fetchPaged('/wp-json/wc/store/v1/products', {
    orderby: 'popularity',
    order: 'desc',
  });
  const recentAfter = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const recent = await fetchPaged('/wp-json/wp/v2/product', {
    after: recentAfter,
    _fields: 'id,date,modified,link',
    orderby: 'date',
    order: 'desc',
  });

  const popularityRank = new Map();
  popular.items.slice(0, 120).forEach((product, index) => {
    popularityRank.set(Number(product.id), index + 1);
  });

  return {
    products: store.items,
    indexes: buildWebIndexes(store.items),
    featured: new Set(featuredPage.items.map((product) => Number(product.id))),
    popularityRank,
    recentDates: new Map(
      recent.items.map((product) => [
        Number(product.id),
        { date: product.date, modified: product.modified, link: product.link },
      ]),
    ),
  };
}

function itemKey(item) {
  return item?.definitionId ?? item?.label ?? '';
}

function cloneQuickView(value) {
  const safe = value && typeof value === 'object' ? value : {};
  return {
    tags: Array.isArray(safe.tags) ? safe.tags : [],
    facts: Array.isArray(safe.facts) ? safe.facts : [],
    benefits: Array.isArray(safe.benefits) ? safe.benefits : [],
    labels: Array.isArray(safe.labels) ? safe.labels : [],
  };
}

function marketingAssignments(product, match, web) {
  if (!match) return [];
  const webProduct = match.product;
  const webId = Number(webProduct.id);
  const sourceRef = webProduct.permalink ?? null;
  const result = [];
  const rank = web.popularityRank.get(webId);

  if (rank && rank <= 30) {
    result.push({
      code: 'bestseller',
      sourceKind: 'daromarket_web_rank',
      sourceRef,
      evidenceText: 'رتبه ' + rank + ' در مرتب‌سازی popularity عمومی WooCommerce',
      confidence: 0.93 * match.confidence,
    });
  } else if (rank && rank <= 120) {
    result.push({
      code: 'popular',
      sourceKind: 'daromarket_web_rank',
      sourceRef,
      evidenceText: 'رتبه ' + rank + ' در مرتب‌سازی popularity عمومی WooCommerce',
      confidence: 0.88 * match.confidence,
    });
  }

  const recent = web.recentDates.get(webId);
  if (recent) {
    result.push({
      code: 'new',
      sourceKind: 'daromarket_web',
      sourceRef: recent.link ?? sourceRef,
      evidenceText: 'تاریخ انتشار عمومی محصول: ' + recent.date,
      confidence: 0.99 * match.confidence,
      observedAt: recent.date,
    });
  }

  if (web.featured.has(webId)) {
    result.push({
      code: 'daromarket-pick',
      sourceKind: 'daromarket_web_featured',
      sourceRef,
      evidenceText: 'محصول در خروجی featured عمومی WooCommerce قرار دارد',
      confidence: 0.99 * match.confidence,
    });
  }

  const averageRating = Number(webProduct.average_rating ?? 0);
  const reviewCount = Number(webProduct.review_count ?? 0);
  if (Number.isFinite(averageRating) && averageRating >= 4.5 && reviewCount >= 5) {
    result.push({
      code: 'top-rated',
      sourceKind: 'daromarket_web',
      sourceRef,
      evidenceText:
        'امتیاز عمومی ' + averageRating.toFixed(1) + ' از ۵ بر اساس ' + reviewCount + ' نظر',
      confidence: Math.min(0.99, 0.96 * match.confidence),
    });
  }

  const premiumInLocal = /(?:^|\s)(پریمیوم|premium)(?:\s|$)/i.test(normalizeText(product.title));
  const premiumInWeb = /(?:^|\s)(پریمیوم|premium)(?:\s|$)/i.test(normalizeText(webProduct.name));
  if (premiumInLocal || premiumInWeb) {
    result.push({
      code: 'premium',
      sourceKind: premiumInLocal ? 'local_catalog' : 'daromarket_web',
      sourceRef: premiumInLocal ? null : sourceRef,
      evidenceText: 'عنوان محصول شامل نشان Premium / پریمیوم است',
      confidence: premiumInLocal ? 1 : 0.95 * match.confidence,
    });
  }

  return result;
}

function externalTagAssignments(product) {
  const title = normalizeText(product.title);

  if (title.includes('ال آرژنین') && title.includes('هلث اید'))
    return [
      {
        code: 'sports-nutrition',
        sourceKind: 'external_web',
        sourceRef: 'https://www.healthaid.co.uk/collections/amino-acids',
        evidenceText:
          'HealthAid محصولات L-Arginine را در مجموعه Amino Acids با کاربرد Sports Nutrition دسته‌بندی می‌کند',
        confidence: 0.88,
      },
    ];

  if (title.includes('بایو فم') && title.includes('تک ژن'))
    return [
      {
        code: 'intimate-care',
        sourceKind: 'external_web',
        sourceRef: 'https://ebneyamin.ir/Store/takgene-pharma-bio-fem-capsules/',
        evidenceText:
          'صفحه داروخانه‌ای محصول، بایو فم را پروبیوتیک اختصاصی بانوان برای حمایت از میکروفلور واژن معرفی می‌کند',
        confidence: 0.95,
      },
    ];

  return [];
}

function externalFactAssignments(product) {
  const title = normalizeText(product.title);
  if (!title.includes('ترادامیکس') || !title.includes('ترادا فارما')) return [];
  const sourceRef =
    'https://darunet.com/product/%D9%82%D8%B1%D8%B5-%D8%AA%D8%B1%D8%A7%D8%AF%D8%A7%D9%85%DB%8C%DA%A9%D8%B3-%D8%AA%D8%B1%D8%A7%D8%AF%D8%A7-%D9%81%D8%A7%D8%B1%D9%85%D8%A7-%DB%B3%DB%B0-%D8%B9%D8%AF%D8%AF%DB%8C/';
  return [
    {
      code: 'product-form',
      value: 'قرص',
      sourceKind: 'external_web',
      sourceRef,
      evidenceText: 'دارونت فرم محصول ترادامیکس را قرص ثبت کرده است',
      confidence: 0.98,
    },
    {
      code: 'pack-count',
      value: '۳۰ عدد',
      sourceKind: 'external_web',
      sourceRef,
      evidenceText: 'دارونت تعداد در بسته ترادامیکس را ۳۰ عدد ثبت کرده است',
      confidence: 0.98,
    },
  ];
}

function definitionKey(kind, code) {
  return kind + ':' + code;
}

function buildPresentation(product, definitions, priorEvidenceIds, assignments) {
  const current = cloneQuickView(product.quick_view);
  const previousGenerated = new Set(priorEvidenceIds);
  const keepManual = (items) =>
    items.filter((item) => !item?.definitionId || !previousGenerated.has(item.definitionId));

  const manualTags = keepManual(current.tags);
  const manualFacts = keepManual(current.facts);
  const manualLabels = keepManual(current.labels);
  const manualKeys = new Set(
    [...manualTags, ...manualFacts, ...manualLabels].map(itemKey).filter(Boolean),
  );

  const evidence = [];
  const materialize = (kind, input, limit, manual) => {
    const result = [...manual].slice(0, limit);
    for (const assignment of input) {
      if (result.length >= limit) break;
      const definition = definitions.get(definitionKey(kind, assignment.code));
      if (!definition || definition.status !== 'active') continue;
      if (manualKeys.has(definition.id)) continue;
      if (result.some((item) => item?.definitionId === definition.id)) continue;

      const value = kind === 'fact' ? assignment.value : null;
      result.push({
        definitionId: definition.id,
        label: definition.name,
        iconKey: definition.icon_key,
        value,
      });
      evidence.push({
        definitionId: definition.id,
        kind,
        valueText: value ?? null,
        ...assignment,
      });
    }
    return result;
  };

  return {
    quickView: {
      tags: materialize('tag', assignments.tags, 8, manualTags),
      facts: materialize('fact', assignments.facts, 4, manualFacts),
      benefits: current.benefits,
      labels: materialize('marketing_label', assignments.labels, 4, manualLabels),
    },
    evidence,
  };
}

function sameJson(left, right) {
  return jsonStructurallyEqual(left, right);
}

async function main() {
  const local = (
    await pool.query(
      `select p.id,p.version::text,p.title,p.short_description,p.body_document,p.quick_view,
              b.name brand_name,c.name category_name
       from product p
       left join brand b on b.id=p.brand_id
       left join category c on c.id=p.primary_category_id
       where p.status<>'archived'
       order by p.id`,
    )
  ).rows;

  const definitions = new Map(
    (
      await pool.query(
        `select id,kind,code,name,icon_key,value_mode,status
         from product_presentation_definition`,
      )
    ).rows.map((row) => [definitionKey(row.kind, row.code), row]),
  );

  const evidenceTable = (
    await pool.query(
      `select to_regclass('public.product_presentation_enrichment_evidence')::text table_name`,
    )
  ).rows[0]?.table_name;
  if (!evidenceTable && apply)
    throw new Error(
      'Product presentation enrichment evidence migration must be applied before --apply',
    );

  const priorRows = evidenceTable
    ? (
        await pool.query(
          `select product_id,definition_id from product_presentation_enrichment_evidence`,
        )
      ).rows
    : [];
  const priorByProduct = new Map();
  for (const row of priorRows) {
    const set = priorByProduct.get(row.product_id) ?? new Set();
    set.add(row.definition_id);
    priorByProduct.set(row.product_id, set);
  }

  const web = await webEvidence();
  let matched = 0;
  let fuzzy = 0;
  let unmatched = 0;
  let changed = 0;
  let enrichedProducts = 0;
  let zeroAssignments = 0;
  const tagCounts = new Map();
  const factCounts = new Map();
  const labelCounts = new Map();
  const plans = [];
  const unmatchedProducts = [];
  const changedProducts = [];

  for (const product of local) {
    const match = noWeb ? null : matchWebProduct(product.title, web.products, web.indexes);
    if (match) {
      matched += 1;
      if (match.method === 'fuzzy') fuzzy += 1;
    } else {
      unmatched += 1;
      unmatchedProducts.push({ id: product.id, title: product.title });
    }

    const classified = classifyProduct(product, match?.product ?? null);
    if (!match) classified.tags.push(...externalTagAssignments(product));
    classified.facts.push(...externalFactAssignments(product));
    for (const item of [...classified.tags, ...classified.facts]) {
      if (item.sourceKind.startsWith('daromarket_web') && match)
        item.confidence = Math.max(0, Math.min(1, item.confidence * match.confidence));
    }
    const labels = marketingAssignments(product, match, web);
    const presentation = buildPresentation(
      product,
      definitions,
      priorByProduct.get(product.id) ?? new Set(),
      { tags: classified.tags, facts: classified.facts, labels },
    );

    if (presentation.evidence.length) enrichedProducts += 1;
    else zeroAssignments += 1;

    for (const row of presentation.evidence) {
      const counter =
        row.kind === 'tag' ? tagCounts : row.kind === 'fact' ? factCounts : labelCounts;
      counter.set(row.code, (counter.get(row.code) ?? 0) + 1);
    }

    const current = cloneQuickView(product.quick_view);
    if (!sameJson(current, presentation.quickView)) {
      changed += 1;
      changedProducts.push({
        id: product.id,
        title: product.title,
        webMatched: Boolean(match),
        matchMethod: match?.method ?? null,
      });
    }
    plans.push({ product, sourceMatched: Boolean(match), ...presentation });
  }

  const report = {
    generatorVersion: GENERATOR_VERSION,
    mode: apply ? 'apply' : 'dry-run',
    products: local.length,
    webProducts: web.products.length,
    webMatched: matched,
    webFuzzyMatched: fuzzy,
    webUnmatched: unmatched,
    productsWithAssignments: enrichedProducts,
    productsWithoutAssignments: zeroAssignments,
    productsChanged: changed,
    assignments: {
      tags: Object.fromEntries([...tagCounts].sort((a, b) => b[1] - a[1])),
      facts: Object.fromEntries([...factCounts].sort((a, b) => b[1] - a[1])),
      marketingLabels: Object.fromEntries([...labelCounts].sort((a, b) => b[1] - a[1])),
    },
    unmatchedProducts: unmatchedProducts.slice(0, 50),
    changedProducts: changedProducts.slice(0, 50),
  };

  console.log(JSON.stringify(report, null, 2));
  if (!apply) return;
  if (local.length && matched / local.length < 0.98)
    throw new Error('Too many products lacked reliable source-title matches');

  const client = await pool.connect();
  try {
    await client.query('begin');
    for (const plan of plans) {
      // Unmatched public products require manual catalog evidence, not a guessed update.
      if (!plan.sourceMatched) continue;
      const current = cloneQuickView(plan.product.quick_view);
      const shouldWrite =
        !sameJson(current, plan.quickView) ||
        (refreshGenerated && (priorByProduct.get(plan.product.id)?.size ?? 0) > 0);

      if (!shouldWrite) continue;
      await client.query(
        `delete from product_presentation_enrichment_evidence where product_id=$1`,
        [plan.product.id],
      );

      if (shouldWrite) {
        await client.query(
          `update product
           set quick_view=$2::jsonb,version=version+1,updated_at=now(),
               updated_by=null,updated_by_service_code='catalog.presentation.enrichment'
           where id=$1`,
          [plan.product.id, JSON.stringify(plan.quickView)],
        );
      }

      for (const row of plan.evidence) {
        await client.query(
          `insert into product_presentation_enrichment_evidence(
             id,product_id,definition_id,kind,value_text,source_kind,source_ref,evidence_text,
             confidence,generator_version,observed_at
           ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            randomUUID(),
            plan.product.id,
            row.definitionId,
            row.kind,
            row.valueText,
            row.sourceKind,
            row.sourceRef,
            row.evidenceText,
            Number(row.confidence.toFixed(3)),
            GENERATOR_VERSION,
            row.observedAt ?? null,
          ],
        );
      }
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }

  const verification = (
    await pool.query(
      `select count(*)::int products,
              count(*) filter (where jsonb_array_length(quick_view->'tags')>0)::int with_tags,
              count(*) filter (where jsonb_array_length(quick_view->'facts')>0)::int with_facts,
              count(*) filter (where jsonb_array_length(quick_view->'labels')>0)::int with_labels,
              max(jsonb_array_length(quick_view->'tags'))::int max_tags,
              max(jsonb_array_length(quick_view->'facts'))::int max_facts,
              max(jsonb_array_length(quick_view->'labels'))::int max_labels
       from product where status<>'archived'`,
    )
  ).rows[0];
  const evidenceCount = (
    await pool.query(`select count(*)::int count from product_presentation_enrichment_evidence`)
  ).rows[0]?.count;

  console.log(
    JSON.stringify(
      { applied: true, verification: { ...verification, evidenceRows: evidenceCount } },
      null,
      2,
    ),
  );
}

await main().finally(() => pool.end());
