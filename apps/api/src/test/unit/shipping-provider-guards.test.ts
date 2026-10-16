import assert from 'node:assert/strict';
import test from 'node:test';
import { quotePreparedOptions } from '../../modules/shipping/application.js';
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
