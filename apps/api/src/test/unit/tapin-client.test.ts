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
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<
      string,
      unknown
    >;
    assert.equal(body['province_code'], 1);
    assert.equal(body['city_code'], 11);
    assert.equal(body['postal_code'], '1234567890');
    assert.equal(
      body['package_weight'],
      10,
      'Tapin V2 must receive packaging tare, not product weights twice',
    );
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
      v4BaseUrl: 'https://api.tapin.ir/api/v4/',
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
    assert.equal(
      input instanceof Request
        ? input.url
        : input.toString().endsWith('/api/v2/public/order/post/get-status/report/'),
      true,
    );
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<
      string,
      unknown
    >;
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
      v4BaseUrl: 'https://api.tapin.ir/api/v4/',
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

await test('Tapin v4 Tipax quote, register and bulk status use the dedicated service contract', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    await Promise.resolve();
    const url = input instanceof Request ? input.url : input.toString();
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<
      string,
      unknown
    >;
    requests.push({ url, body });

    if (url.endsWith('/api/v4/tipax/public/user/order/check-price/'))
      return new Response(
        JSON.stringify({
          returns: { status: 20, message: 'ok' },
          entries: {
            total_receive_price: 185000,
            total_send_price: 165000,
            total_panel_price: 20000,
            total_weight: 1000,
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );

    if (url.endsWith('/api/v4/tipax/public/user/order/register/'))
      return new Response(
        JSON.stringify({
          returns: { status: 20, message: 'ok' },
          entries: {
            uuid: 'tipax-order-uuid',
            status: 2,
            contract_code: 'TPX-123456',
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );

    assert.equal(url.endsWith('/api/v4/tipax/public/user/order/get-status/bulk/'), true);
    return new Response(
      JSON.stringify({
        returns: { status: 20, message: 'ok' },
        entries: {
          list: [
            {
              uuid: 'tipax-order-uuid',
              manual_id: 'DM-TEST-1',
              contract_code: 'TPX-123456',
              status: 3,
            },
          ],
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) satisfies typeof fetch;

  try {
    const client = new TapinClient({
      baseUrl: 'https://api.tapin.ir/api/v2/public/',
      v4BaseUrl: 'https://api.tapin.ir/api/v4/',
      publicBaseUrl: 'https://public.api.tapin.ir/api/v1/public/',
      authorization: 'jwt test-token',
      shopId: '00000000-0000-0000-0000-000000000000',
      timeoutMs: 1000,
    });
    const products = [
      {
        count: 1,
        discountIrr: '0',
        priceIrr: '5000000',
        title: 'محصول تست تیپاکس',
        weightG: 600,
      },
    ];
    const method = {
      productTypeId: 1 as const,
      paymentType: 10 as const,
      serviceType: 2 as const,
      deliveryType: 10 as const,
      pickupType: 10 as const,
      registerType: 2 as const,
      packageWeightG: 100,
      lengthCm: 18,
      widthCm: 13,
      heightCm: 8,
      enableLabelPrivacy: true,
    };

    assert.deepEqual(
      await client.checkTipaxPrice({
        method,
        products,
        provinceCode: 1,
        cityCode: 11,
      }),
      {
        totalPriceIrr: '185000',
        totalSendPriceIrr: '165000',
        totalPanelPriceIrr: '20000',
        totalWeightG: 1000,
      },
    );

    assert.deepEqual(
      await client.registerTipaxOrder({
        manualId: 'DM-TEST-1',
        receiver: tapinReceiver({
          name: 'علی رضایی',
          mobile: '09121234567',
          email: null,
          province: 'تهران',
          city: 'تهران',
          addressLine1: 'خیابان نمونه',
          addressLine2: null,
          postalCode: '1234567890',
        }),
        latitude: 35.7219,
        longitude: 51.3347,
        method,
        products,
        provinceCode: 1,
        cityCode: 11,
      }),
      { orderId: 'tipax-order-uuid', barcode: 'TPX-123456', status: 2 },
    );

    assert.deepEqual(
      await client.bulkTipaxStatus([{ manualId: 'DM-TEST-1', barcode: 'TPX-123456' }]),
      [
        {
          orderId: 'tipax-order-uuid',
          manualId: 'DM-TEST-1',
          barcode: 'TPX-123456',
          status: 3,
        },
      ],
    );

    assert.equal(requests[0]!.body['packing_type_id'], 2);
    assert.equal(requests[0]!.body['length'], 18);
    assert.equal(requests[0]!.body['width'], 13);
    assert.equal(requests[0]!.body['height'], 8);
    assert.deepEqual(requests[0]!.body['products'], [
      {
        discount_per_count: 0,
        amount_per_count: 5000000,
        weight_per_count: 600,
        count: 1,
      },
    ]);
    assert.equal(requests[1]!.body['receiver_lat'], 35.7219);
    assert.equal(requests[1]!.body['receiver_long'], 51.3347);
    assert.deepEqual(requests[2]!.body['manual_ids'], ['DM-TEST-1']);
    assert.deepEqual(requests[2]!.body['barcodes'], ['TPX-123456']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
