import test from 'node:test';
import assert from 'node:assert/strict';
import { TapinClient, tapinReceiver } from '../../modules/shipping/tapin.js';

await test('Tapin receiver requires a 10-digit postal code', () => {
  assert.throws(
    () =>
      tapinReceiver({
        name: 'علی رضایی',
        mobile: '09121234567',
        email: null,
        province: 'تهران',
        city: 'تهران',
        addressLine1: 'خیابان نمونه',
        addressLine2: null,
        postalCode: '123',
      }),
    /10-digit postal code/,
  );
});

await test('Tapin price quote resolves provider location codes and sends product weights', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    await Promise.resolve();
    const url = input instanceof Request ? input.url : input.toString();
    requests.push({ url, init: init ?? {} });
    if (url.endsWith('/api/v2/public/state/tree/'))
      return new Response(
        JSON.stringify({
          returns: { status: 200, message: 'ok' },
          entries: [
            {
              code: 1,
              title: 'تهران',
              cities: [{ code: 11, title: 'تهران' }],
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );

    assert.equal(url.endsWith('/api/v2/public/order/post/check-price/'), true);
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>;
    assert.equal(body['province_code'], 1);
    assert.equal(body['city_code'], 11);
    assert.equal(body['postal_code'], '1234567890');
    assert.deepEqual(body['products'], [
      {
        count: 2,
        discount: 0,
        price: 125000,
        title: 'محصول تست',
        weight: 250,
        product_id: null,
      },
    ]);
    return new Response(
      JSON.stringify({
        returns: { status: 200, message: 'ok' },
        entries: {
          total_price: 254650,
          total_send_price: 200750,
          total_service_price: 22000,
          total_weight: 510,
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) satisfies typeof fetch;

  try {
    const client = new TapinClient({
      baseUrl: 'https://api.tapin.ir/api/v2/public/',
      publicBaseUrl: 'https://public.api.tapin.ir/api/v1/public/',
      authorization: 'jwt test-token',
      shopId: '00000000-0000-0000-0000-000000000000',
      timeoutMs: 1000,
    });
    const quote = await client.checkPrice({
      receiver: tapinReceiver({
        name: 'علی رضایی',
        mobile: '09121234567',
        email: null,
        province: 'تهران',
        city: 'تهران',
        addressLine1: 'خیابان نمونه',
        addressLine2: 'پلاک ۱',
        postalCode: '1234567890',
      }),
      method: {
        orderType: 1,
        boxId: 14,
        packageWeightG: 10,
        registerType: 1,
        contentType: 1,
        payType: 1,
        employeeCode: -1,
        kioskId: null,
      },
      products: [
        {
          count: 2,
          discountIrr: '0',
          priceIrr: '125000',
          title: 'محصول تست',
          weightG: 250,
        },
      ],
    });
    assert.deepEqual(quote, {
      provinceCode: 1,
      cityCode: 11,
      totalPriceIrr: '254650',
      totalSendPriceIrr: '200750',
      totalServicePriceIrr: '22000',
      totalWeightG: 510,
    });
    assert.equal(new Headers(requests[0]!.init.headers).get('authorization'), 'jwt test-token');
    assert.equal(new Headers(requests[1]!.init.headers).get('authorization'), 'jwt test-token');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

await test('Tapin status sync uses order IDs returned by registration', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    await Promise.resolve();
    assert.equal(input instanceof Request ? input.url : input.toString().endsWith('/api/v2/public/order/post/get-status/report/'), true);
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>;
    assert.deepEqual(body['orders_id'], [16013]);
    return new Response(
      JSON.stringify({
        returns: { status: 200, message: 'ok' },
        entries: {
          list: [{ order_id: 16013, barcode: '2124', status: 7 }],
          count: 1,
          page: 1,
          total_count: 1,
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) satisfies typeof fetch;

  try {
    const client = new TapinClient({
      baseUrl: 'https://api.tapin.ir/api/v2/public/',
      publicBaseUrl: 'https://public.api.tapin.ir/api/v1/public/',
      authorization: 'jwt test-token',
      shopId: '00000000-0000-0000-0000-000000000000',
      timeoutMs: 1000,
    });
    assert.deepEqual(await client.bulkStatus(['16013']), [
      { orderId: '16013', barcode: '2124', status: 7 },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
