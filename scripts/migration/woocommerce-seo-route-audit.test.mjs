import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalRoute,
  publicWooPath,
  prepareRouteAudit,
} from './woocommerce-seo-route-audit.mjs';

test('public canonical route compares Unicode and percent-encoded Persian without redirect false positives', () => {
  const textPath = '/product/کپسول-ویتامین/';
  const encoded =
    '/product/%da%a9%d9%be%d8%b3%d9%88%d9%84-%d9%88%db%8c%d8%aa%d8%a7%d9%85%db%8c%d9%86/';
  assert.equal(canonicalRoute(textPath), canonicalRoute(encoded));
  assert.equal(canonicalRoute('/'), '/');
  assert.notEqual(canonicalRoute('/product/test/'), canonicalRoute('/product/test-extra/'));
  assert.throws(() => canonicalRoute('https://external.example/product'), /Unsafe/);
  assert.throws(() => canonicalRoute('/product/../checkout'), /Unsafe/);
  assert.throws(() => canonicalRoute('/product/?token=abc'), /Unsafe/);
});
test('legacy URL cannot inject arbitrary host/query/credentials into SEO redirect review', () => {
  assert.equal(publicWooPath('https://daromarket.com/product/test/'), '/product/test/');
  assert.throws(() => publicWooPath('http://daromarket.com/product/test/'), /Unsafe/);
  assert.throws(() => publicWooPath('https://evil.example/product/test/'), /Unsafe/);
  assert.throws(
    () => publicWooPath('https://daromarket.com/product/test/?api_key=secret'),
    /Unsafe/,
  );
});
test('route report preserves exact paths, detects true changes and blocks unapproved variable matches', () => {
  const plan = {
    snapshotKey: 'a'.repeat(64),
    capturedAt: '2026-10-09T00:00:00Z',
    counts: { products: 4 },
  };
  const products = [
    {
      id: 4840,
      type: 'simple',
      status: 'publish',
      permalink: 'https://daromarket.com/product/%da%a9%d9%be%d8%b3%d9%88%d9%84/',
    },
    {
      id: 4841,
      type: 'simple',
      status: 'publish',
      permalink: 'https://daromarket.com/product/old-name/',
    },
    {
      id: 4842,
      type: 'simple',
      status: 'publish',
      permalink: 'https://daromarket.com/product/missing/',
    },
    {
      id: 4918,
      type: 'variable',
      status: 'publish',
      permalink: 'https://daromarket.com/product/parent/',
    },
  ];
  const stable = [
    { code: 'LEGACY-WC-4840', product_id: 'p1' },
    { code: 'LEGACY-WC-4841', product_id: 'p2' },
    { code: 'LEGACY-WC-20558', product_id: 'pold' },
  ];
  const routes = [
    { product_id: 'p1', original_path: '/product/کپسول/' },
    { product_id: 'p2', original_path: '/product/new-name/' },
    { product_id: 'pvariable', original_path: '/product/parent/' },
    { product_id: 'pold', original_path: '/product/old-catalog/' },
  ];
  const candidates = [
    {
      sourceProductId: 4918,
      candidateCount: 1,
      approvedMapping: false,
      candidates: [{ targetProductId: 'pvariable' }],
    },
  ];
  const result = prepareRouteAudit(plan, products, stable, routes, candidates);
  assert.deepEqual(result.counts, {
    preserve_exact: 1,
    redirect_review_required: 1,
    missing_source_product_in_target: 1,
    variable_parent_mapping_unapproved: 1,
  });
  assert.deepEqual(result.orphanTargetLegacySkuSourceIds, [20558]);
  assert.equal(result.audit.find((x) => x.sourceProductId === 4918).redirectApproved, false);
  assert.equal(
    result.audit.find((x) => x.sourceProductId === 4841).evidenceRequired,
    'merchant_approved_exact_source_to_target_identity',
  );
  assert.equal(result.approvals.redirectsDeployed, false);
});
test('route collision or missing variable source evidence fails closed', () => {
  const plan = {
    snapshotKey: 'b'.repeat(64),
    capturedAt: '2026-10-09T00:00:00Z',
    counts: { products: 1 },
  };
  const row = {
    id: 4918,
    type: 'variable',
    status: 'publish',
    permalink: 'https://daromarket.com/product/parent/',
  };
  assert.throws(
    () => prepareRouteAudit(plan, [row], [], [], []),
    /Missing variable parent candidate evidence/,
  );
  assert.throws(
    () =>
      prepareRouteAudit(
        plan,
        [row],
        [],
        [
          { product_id: 'p', original_path: '/product/a/' },
          { product_id: 'p', original_path: '/product/b/' },
        ],
        [],
      ),
    /Duplicate active Product route/,
  );
});

test('duplicate canonical Woo paths fail closed across encoded Persian and Unicode spellings', () => {
  const plan = {
    snapshotKey: 'c'.repeat(64),
    capturedAt: '2026-10-09T00:00:00Z',
    counts: { products: 2 },
  };
  const products = [
    {
      id: 81,
      type: 'simple',
      permalink: 'https://daromarket.com/product/%DA%A9%D9%BE%D8%B3%D9%88%D9%84/',
    },
    { id: 82, type: 'simple', permalink: 'https://daromarket.com/product/کپسول/' },
  ];
  assert.throws(
    () => prepareRouteAudit(plan, products, [], [], []),
    /Multiple Woo Products share a canonical source URL/,
  );
});

test('distinct target Products cannot silently claim the same canonical destination', () => {
  const plan = {
    snapshotKey: 'd'.repeat(64),
    capturedAt: '2026-10-09T00:00:00Z',
    counts: { products: 1 },
  };
  const product = {
    id: 81,
    type: 'simple',
    permalink: 'https://daromarket.com/product/old/',
  };
  assert.throws(
    () =>
      prepareRouteAudit(
        plan,
        [product],
        [{ code: 'LEGACY-WC-81', product_id: 'p1' }],
        [
          { product_id: 'p1', original_path: '/product/کپسول/' },
          { product_id: 'p2', original_path: '/product/%DA%A9%D9%BE%D8%B3%D9%88%D9%84/' },
        ],
        [],
      ),
    /Multiple target Products share a canonical URL/,
  );
});
