import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';
import { permissions, roleTemplates } from '../../modules/identity/permissions.js';

await test('review contracts separate safe public reads from capability-gated moderation', () => {
  const paths = document.paths as unknown as Record<
    string,
    Record<
      string,
      { operationId?: string; 'x-capabilities'?: readonly string[]; 'x-if-match'?: boolean }
    >
  >;
  assert.deepEqual(paths['/api/v1/storefront/products/{id}/reviews']?.get?.['x-capabilities'], []);
  assert.deepEqual(paths['/api/v1/admin/reviews']?.get?.['x-capabilities'], ['content.review']);
  assert.deepEqual(paths['/api/v1/admin/reviews/{id}']?.get?.['x-capabilities'], [
    'content.review',
  ]);
  assert.deepEqual(paths['/api/v1/admin/reviews/{id}/moderate']?.post?.['x-capabilities'], [
    'content.review',
  ]);
  assert.equal(paths['/api/v1/admin/reviews/{id}/moderate']?.post?.['x-if-match'], true);
  assert.deepEqual(paths['/api/v1/admin/reviews/{id}/replies']?.post?.['x-capabilities'], [
    'content.review',
  ]);
  assert.ok(permissions.includes('content.review'));
  assert.ok(roleTemplates.content_seo_manager?.includes('content.review'));
});

await test('public review schema contains no source provenance, customer or moderation identifiers', () => {
  const publicReview = document.components.schemas.ProductReview;
  for (const forbidden of [
    'sourceReviewId',
    'sourceProductId',
    'sourceBodyHtml',
    'customerId',
    'moderatedByPrincipalId',
    'verifiedOrderLineId',
  ])
    assert.equal(forbidden in publicReview.properties, false, forbidden);

  const productPage = document.components.schemas.ProductPage;
  assert.ok('reviews' in productPage.properties);
  assert.ok(productPage.required.includes('reviews'));
});

await test('rating summary is derived data and verified purchase evidence is explicit', () => {
  const summary = document.components.schemas.ReviewRatingSummary;
  assert.deepEqual(summary.required, [
    'reviewCount',
    'averageRating',
    'oneStar',
    'twoStar',
    'threeStar',
    'fourStar',
    'fiveStar',
  ]);

  const adminReview = document.components.schemas.AdminReviewListItem;
  const evidence = adminReview.properties.verifiedPurchaseEvidence;
  assert.ok('anyOf' in evidence);
  assert.deepEqual(evidence.anyOf[0]?.enum, ['legacy_source', 'order_line']);
  assert.equal('aggregateRating' in adminReview.properties, false);
});
