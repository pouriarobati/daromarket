import assert from 'node:assert/strict';
import test from 'node:test';
import { eligibleShippingRows, quotePreparedOptions } from '../../modules/shipping/application.js';
import { DomainError } from '../../foundation/domain-error.js';

type Prepared = Parameters<typeof quotePreparedOptions>[0];
type Provider = Parameters<typeof quotePreparedOptions>[1];

// Only fields used before provider invocation are needed; the mocked receiver
// and product values never leave this pure domain-level test.
function providerOnly(issue: Prepared['providerIssue'] = null): Prepared {
  return {
    subtotalIrr: '100000',
    rows: [
      { pricing_mode: 'provider', provider_code: 'tapin', provider_service_code: 'post' },
    ] as Prepared['rows'],
    icons: new Map(),
    receiver: {} as NonNullable<Prepared['receiver']>,
    products: [] as NonNullable<Prepared['products']>,
    providerLocation: null,
    tipaxLocation: null,
    coordinates: null,
    providerIssue: issue,
  };
}

function expectDomain(code: DomainError['code'], reasonCode?: string) {
  return (error: unknown) =>
    error instanceof DomainError &&
    error.code === code &&
    (reasonCode === undefined || error.meta?.reasonCode === reasonCode);
}

await test('provider-only checkout returns retryable 503 if Tapin is unavailable', async () => {
  await assert.rejects(
    quotePreparedOptions(providerOnly(), null),
    expectDomain('ServiceUnavailable'),
  );
});

await test('unsupported destination is a specific 409 and not a false provider outage', async () => {
  await assert.rejects(
    quotePreparedOptions(providerOnly('unsupported'), {} as Provider),
    expectDomain('Conflict', 'ShippingDestinationUnsupported'),
  );
});

await test('missing delivery address returns actionable shipping conflict', async () => {
  const prepared = providerOnly('address');
  prepared.receiver = null;
  await assert.rejects(
    quotePreparedOptions(prepared, null),
    expectDomain('Conflict', 'ShippingPostalCodeRequired'),
  );
});

await test('missing shipping product weight returns actionable conflict', async () => {
  const prepared = providerOnly('weight');
  prepared.products = null;
  await assert.rejects(
    quotePreparedOptions(prepared, null),
    expectDomain('Conflict', 'ShippingProductWeightMissing'),
  );
});

await test('manual weight-review shipping is selectable without inventing carrier data', async () => {
  const prepared = providerOnly('weight');
  prepared.products = null;
  prepared.rows.unshift({
    rate_id: 'manual-rate',
    method_id: 'manual-method',
    method_code: 'manual_weight_review',
    method_name: 'هماهنگی دستی ارسال',
    method_description: 'هزینه بعد از هماهنگی',
    method_icon_media_asset_id: null,
    method_sort_order: 9999,
    pricing_mode: 'static',
    amount_irr: '0',
    free_over_irr: null,
    tracking_enabled: false,
    eta_min_days: 1,
    eta_max_days: 30,
    rate_updated_at: new Date('2026-10-20T00:00:00Z'),
    method_updated_at: new Date('2026-10-20T00:00:00Z'),
  } as Prepared['rows'][number]);
  const quoted = await quotePreparedOptions(prepared, null);
  assert.equal(quoted.length, 1);
  assert.equal(quoted[0]?.option.code, 'manual_weight_review');
  assert.equal(quoted[0]?.option.amountIrr, '0');
  assert.equal(quoted[0]?.provider, null);
});

await test('overlapping shipping zones expose one manual fallback and retain carrier options', () => {
  const manual = { method_code: 'manual_weight_review', rate_id: 'manual-a' };
  const otherManual = { method_code: 'manual_weight_review', rate_id: 'manual-b' };
  const carrier = { method_code: 'tapin_post_express', rate_id: 'post-a' };
  const entries = [manual, otherManual, carrier] as Parameters<typeof eligibleShippingRows>[0];
  assert.deepEqual(
    eligibleShippingRows(entries, true).map((row) => row.rate_id),
    ['manual-a', 'post-a'],
  );
  assert.deepEqual(
    eligibleShippingRows(entries, false).map((row) => row.rate_id),
    ['post-a'],
  );
});
