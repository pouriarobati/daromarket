import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DigipayGateway,
  DigipayGatewayError,
  isApprovedDigipayRedirectUrl,
  validDigipayProviderId,
} from './digipay.js';

const providerId = 'f3e4ce32-186c-4c6f-8d57-863c291abe70';
const trackingCode = '19259313601650191846745';
const ticket = 'v2:ab17ec383d654be3b009f9fc45202f80';
const amountIrr = '200000';
const items = [
  {
    sellerId: 'seller-approved',
    supplierId: 'supplier-approved',
    productCode: 'SKU-123',
    brand: 'Brand From Catalog',
    productType: 2 as const,
    count: 1,
    categoryId: 'approved-category',
  },
];
function setup(overrides: Record<string, unknown> = {}) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    const path = new URL(url).pathname;
    const payload = path.endsWith('/oauth/token')
      ? { access_token: 'test-token', token_type: 'bearer', expires_in: 3599 }
      : path.endsWith('/tickets/business')
        ? {
            result: { status: 0 },
            ticket,
            redirectUrl: 'https://uatweb.mydigipay.info/web-pay/tgs/' + ticket,
          }
        : { result: { status: 0 }, providerId, trackingCode, amount: 200000, paymentGateway: 4 };
    return Promise.resolve(
      new Response(
        JSON.stringify({
          ...payload,
          ...(path.endsWith('/purchases/verify') ? overrides : {}),
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json;charset=UTF-8' },
        },
      ),
    );
  }) as typeof fetch;
  const gateway = new DigipayGateway({
    environment: 'uat',
    username: 'test-user',
    password: 'test-password',
    clientId: 'test-client',
    clientSecret: 'test-secret',
    timeoutMs: 2500,
    fetchImpl,
  });
  return { calls, gateway };
}
function request() {
  return {
    providerId,
    amountIrr,
    cellNumber: '09123456789',
    callbackUrl: 'https://staging.example.test/api/payments/digipay/callback/',
    basketId: '118a86ab-221d-4a3a-9ab4-5ff29642f3a3',
    items,
  };
}
await test('Digipay OAuth uses Basic + multipart, Ticket uses bearer + exact basket and IRR', async () => {
  const { calls, gateway } = setup();
  const output = await gateway.request(request());
  assert.equal(output.ticket, ticket);
  assert.match(output.redirectUrl, /^https:\/\/uatweb\.mydigipay\.info\/web-pay\//);
  assert.equal(calls.length, 2);
  assert.ok(calls[0]!.init.headers);
  const authHeaders = calls[0]!.init.headers as Record<string, string>;
  assert.match(authHeaders.authorization!, /^Basic /);
  const form = calls[0]!.init.body as FormData;
  assert.equal(form.get('grant_type'), 'password');
  assert.equal(form.get('username'), 'test-user');
  assert.equal((calls[1]!.init.headers as Record<string, string>)['digipay-version'], '2022-02-02');
  assert.equal(
    (calls[1]!.init.headers as Record<string, string>).authorization,
    'Bearer test-token',
  );
  const raw = calls[1]!.init.body;
  assert.equal(typeof raw, 'string');
  const body = JSON.parse(raw as string) as {
    amount: number;
    providerId: string;
    basketDetailsDto: { items: Array<{ productCode: string; productType: number }> };
  };
  assert.equal(body.amount, 200000);
  assert.equal(body.providerId, providerId);
  assert.equal(body.basketDetailsDto.items[0]!.productCode, 'SKU-123');
  assert.equal(body.basketDetailsDto.items[0]!.productType, 2);
  await gateway.request(request());
  assert.equal(calls.filter((x) => new URL(x.url).pathname.endsWith('/oauth/token')).length, 1);
});
await test('Verify includes declared BNPL type and confirms exact provider ID, tracking, amount and gateway', async () => {
  const { calls, gateway } = setup();
  const result = await gateway.verify({
    providerId,
    trackingCode,
    type: 13,
    expectedAmountIrr: amountIrr,
  });
  assert.equal(result.outcome, 'captured');
  assert.equal(result.providerReference, providerId);
  assert.match(result.payloadHash, /^[a-f0-9]{64}$/);
  assert.ok(calls[1]!.url.endsWith('/purchases/verify?type=13'));
});
await test('Verify is fail closed for callback mismatches', async () => {
  const invalid = [
    { amount: 199999 },
    { paymentGateway: 0 },
    { providerId: 'not-the-order' },
    { trackingCode: 'different-code' },
    { result: { status: 300 } },
  ];
  for (const response of invalid) {
    const { gateway } = setup(response);
    await assert.rejects(
      gateway.verify({
        providerId,
        trackingCode,
        type: 13,
        expectedAmountIrr: amountIrr,
      }),
      DigipayGatewayError,
    );
  }
});
await test('Ticket cannot be initiated with fake product classifications, HTTP callback or unsafe amount', async () => {
  const { gateway, calls } = setup();
  for (const candidate of [
    { ...request(), amountIrr: '0' },
    { ...request(), callbackUrl: 'http://localhost:3000/callback' },
    { ...request(), items: [{ ...items[0]!, categoryId: '' }] },
    { ...request(), items: [{ ...items[0]!, brand: '' }] },
  ]) {
    await assert.rejects(gateway.request(candidate), DigipayGatewayError);
  }
  assert.equal(calls.length, 0);
});
await test('Stored Digipay redirects are strictly host-bound when resumed', () => {
  const safe = 'https://uatweb.mydigipay.info/web-pay/tgs/' + ticket;
  assert.equal(isApprovedDigipayRedirectUrl(safe, 'uatweb.mydigipay.info'), true);
  for (const value of [
    'http://uatweb.mydigipay.info/web-pay/tgs/' + ticket,
    'https://uatweb.mydigipay.info.evil.test/web-pay/tgs/' + ticket,
    'https://uatweb.mydigipay.info:444/web-pay/tgs/' + ticket,
    'https://uatweb.mydigipay.info/web-pay/tgs/' + ticket + '?token=secret',
    'https://uatweb.mydigipay.info/web-pay/tgs/' + ticket + '#fragment',
    'https://uatweb.mydigipay.info/other/' + ticket,
    'https://uatweb.mydigipay.info/web-pay/',
    null,
  ])
    assert.equal(isApprovedDigipayRedirectUrl(value, 'uatweb.mydigipay.info'), false);
  assert.equal(isApprovedDigipayRedirectUrl(safe, 'www.mydigipay.com'), false);
});

await test('Provider reference requires precise UUID correlation', () => {
  assert.equal(validDigipayProviderId(providerId), true);
  for (const reference of ['', 'bogus', '12345', null, { id: providerId }])
    assert.equal(validDigipayProviderId(reference), false);
});
