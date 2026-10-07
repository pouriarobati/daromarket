import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';
import { checkoutFunnelStages } from '../../modules/reporting/checkout-funnel.js';

await test('checkout funnel preserves ordered stages and computes bounded drop-off', () => {
  assert.deepEqual(
    checkoutFunnelStages({
      cart: 100,
      recipient: 80,
      shipping: 60,
      review: 50,
      orderCreated: 40,
      paymentInitiated: 30,
      paid: 24,
    }),
    [
      {
        stage: 'cart',
        sessions: 100,
        conversionFromPreviousPct: 100,
        conversionFromStartPct: 100,
        dropoffFromPrevious: 0,
      },
      {
        stage: 'recipient',
        sessions: 80,
        conversionFromPreviousPct: 80,
        conversionFromStartPct: 80,
        dropoffFromPrevious: 20,
      },
      {
        stage: 'shipping',
        sessions: 60,
        conversionFromPreviousPct: 75,
        conversionFromStartPct: 60,
        dropoffFromPrevious: 20,
      },
      {
        stage: 'review',
        sessions: 50,
        conversionFromPreviousPct: 83.33,
        conversionFromStartPct: 50,
        dropoffFromPrevious: 10,
      },
      {
        stage: 'order_created',
        sessions: 40,
        conversionFromPreviousPct: 80,
        conversionFromStartPct: 40,
        dropoffFromPrevious: 10,
      },
      {
        stage: 'payment_initiated',
        sessions: 30,
        conversionFromPreviousPct: 75,
        conversionFromStartPct: 30,
        dropoffFromPrevious: 10,
      },
      {
        stage: 'paid',
        sessions: 24,
        conversionFromPreviousPct: 80,
        conversionFromStartPct: 24,
        dropoffFromPrevious: 6,
      },
    ],
  );
});

await test('checkout funnel clamps later stages to the ordered predecessor cohort', () => {
  const stages = checkoutFunnelStages({
    cart: 2,
    recipient: 1,
    shipping: 1,
    review: 1,
    orderCreated: 1,
    paymentInitiated: 2,
    paid: 1,
  });
  const payment = stages.find((item) => item.stage === 'payment_initiated');
  assert.equal(payment?.sessions, 1);
  assert.equal(payment?.conversionFromPreviousPct, 100);
  assert.equal(payment?.dropoffFromPrevious, 0);
});

await test('checkout funnel endpoint is read-only and capability-gated', () => {
  const path = document.paths['/api/v1/admin/reporting/checkout-funnel'] as unknown as Record<
    string,
    unknown
  >;
  const operation = path['get'] as
    { operationId?: string; 'x-capabilities'?: readonly string[] } | undefined;
  assert.ok(operation);
  assert.equal(operation.operationId, 'admin.reporting.checkoutFunnel');
  assert.deepEqual(operation['x-capabilities'], [
    'catalog.product.read',
    'pricing.read',
    'inventory.read',
    'seo.read',
  ]);
  assert.equal(path['post'], undefined);
  assert.equal(path['patch'], undefined);
  assert.equal(path['delete'], undefined);
});

await test('analytics event contract has bounded semantic dedupe key', () => {
  const schema = document.components.schemas.StorefrontAnalyticsEvent;
  const dedupe = schema.properties.dedupeKey;
  assert.equal(dedupe.anyOf[0].minLength, 1);
  assert.equal(dedupe.anyOf[0].maxLength, 160);
  assert.equal(dedupe.anyOf[0].pattern, '^[A-Za-z0-9:._-]+$');
});
