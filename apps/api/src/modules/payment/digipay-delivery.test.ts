import test from 'node:test';
import assert from 'node:assert/strict';
import { DigipayGateway, DigipayGatewayError } from './digipay.js';

const valid = {
  trackingCode: '19259313601650191846745',
  type: 13 as const,
  deliveryDate: Date.now() - 3600000,
  invoiceNumber: 'DARO-ORDER-1001',
  products: ['SKU-100', 'SKU-101'],
};
function gateway(deliveryResponse: unknown = { result: { status: 0 } }) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    const data = url.endsWith('oauth/token')
      ? { access_token: 'fake-test-only', expires_in: 3599 }
      : deliveryResponse;
    return Promise.resolve(
      new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  }) as typeof fetch;
  return {
    calls,
    client: new DigipayGateway({
      environment: 'uat',
      username: 'test-user',
      password: 'test-pass',
      clientId: 'test-client',
      clientSecret: 'test-client-secret',
      timeoutMs: 2000,
      fetchImpl,
    }),
  };
}
await test('Digipay deliver uses authenticated Credit/BNPL endpoint and immutable delivery facts', async () => {
  const { calls, client } = gateway();
  await client.deliver(valid);
  assert.equal(calls.length, 2);
  assert.equal(calls[1]!.url, 'https://uat.mydigipay.info/digipay/api/purchases/deliver?type=13');
  const body = JSON.parse(calls[1]!.init.body as string) as typeof valid;
  assert.deepEqual(body, {
    trackingCode: valid.trackingCode,
    deliveryDate: valid.deliveryDate,
    invoiceNumber: valid.invoiceNumber,
    products: valid.products,
  });
});
await test('Delivery input validation refuses unverified types, invalid dates and missing products without PSP calls', async () => {
  const { calls, client } = gateway();
  for (const input of [
    { ...valid, type: 0 as 13 },
    { ...valid, trackingCode: '?' },
    { ...valid, deliveryDate: Date.now() + 600000 },
    { ...valid, invoiceNumber: '?' },
    { ...valid, products: [] },
    { ...valid, products: [''] },
  ])
    await assert.rejects(client.deliver(input), DigipayGatewayError);
  assert.equal(calls.length, 0);
});
await test('Failed Digipay delivery status never yields confirmation', async () => {
  const { client } = gateway({ result: { status: 15, message: 'failed' } });
  await assert.rejects(client.deliver(valid), DigipayGatewayError);
});
