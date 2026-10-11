import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TapinClient,
  tapinReceiver,
  type TipaxMethodConfig,
} from '../../modules/shipping/tapin.js';

const config = {
  baseUrl: 'https://api.tapin.ir/api/v2/public/',
  v4BaseUrl: 'https://api.tapin.ir/api/v4/',
  publicBaseUrl: 'https://public.api.tapin.ir/api/v1/public/',
  authorization: 'jwt test-token',
  shopId: '00000000-0000-0000-0000-000000000000',
  timeoutMs: 1000,
};

const method: TipaxMethodConfig = {
  productTypeId: 2,
  paymentType: 10,
  serviceType: 2,
  deliveryType: 10,
  pickupType: 10,
  registerType: 2,
  packageWeightG: 25,
  lengthCm: 18,
  widthCm: 13,
  heightCm: 8,
  enableLabelPrivacy: false,
};

const receiver = tapinReceiver({
  name: 'علی رضایی',
  mobile: '09121234567',
  email: null,
  province: 'تهران',
  city: 'تهران',
  addressLine1: 'خیابان نمونه',
  addressLine2: null,
  postalCode: '1234567890',
});

const products = [
  { count: 2, discountIrr: '0', priceIrr: '1250000', title: 'محصول تست', weightG: 250 },
];

async function withTipaxResponse(
  suffix: string,
  entries: Record<string, unknown>,
  inspect: (body: Record<string, unknown>) => void,
  run: (client: TapinClient) => Promise<void>,
  status: 20 | 21 = 20,
): Promise<void> {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    await Promise.resolve();
    const url = input instanceof Request ? input.url : input.toString();
    assert.equal(new URL(url).pathname.endsWith('/api/v4/' + suffix), true);
    assert.equal(new Headers(init?.headers).get('authorization'), 'jwt test-token');
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<
      string,
      unknown
    >;
    inspect(body);
    return new Response(JSON.stringify({ returns: { status, message: 'ok' }, entries }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    await run(new TapinClient(config));
  } finally {
    globalThis.fetch = originalFetch;
  }
}

await test('Tipax V4 price quote includes correct service fields and packaging weight', async () => {
  await withTipaxResponse(
    'tipax/public/user/order/check-price/',
    {
      total_receive_price: 321000,
      total_send_price: 300000,
      total_panel_price: 21000,
      total_weight: 1000,
    },
    (body) => {
      assert.equal(body['receiver_province_id'], 1);
      assert.equal(body['receiver_city_id'], 11);
      assert.equal(body['product_type_id'], 2);
      assert.equal(body['packing_type_id'], 2);
      assert.equal(body['payment_type'], 10);
      assert.equal(body['service_type'], 2);
      assert.equal(body['delivery_type'], 10);
      assert.equal(body['pickup_type'], 10);
      assert.equal(body['package_weight'], 25);
      assert.equal(body['length'], 18);
      assert.equal(body['width'], 13);
      assert.equal(body['height'], 8);
      assert.deepEqual(body['products'], [
        { discount_per_count: 0, amount_per_count: 1250000, weight_per_count: 250, count: 2 },
      ]);
    },
    async (client) => {
      assert.deepEqual(
        await client.checkTipaxPrice({ method, products, provinceCode: 1, cityCode: 11 }),
        {
          totalPriceIrr: '321000',
          totalSendPriceIrr: '300000',
          totalPanelPriceIrr: '21000',
          totalWeightG: 1000,
        },
      );
    },
  );
});

await test('Tipax V4 registration snapshots receiver, location and manual ID', async () => {
  await withTipaxResponse(
    'tipax/public/user/order/register/',
    { uuid: 'd2719bb2-cd70-4d80-8fe4-25e1fb73993c', contract_code: 'TPX-123', status: 8 },
    (body) => {
      assert.equal(body['manual_id'], 'DM-140500001');
      assert.equal(body['receiver_postal_code'], '1234567890');
      assert.equal(body['receiver_first_name'], 'علی');
      assert.equal(body['receiver_last_name'], 'رضایی');
      assert.equal(body['receiver_lat'], 35.7);
      assert.equal(body['receiver_long'], 51.4);
      assert.equal(body['packing_type_id'], 2);
      assert.equal(body['service_type'], 2);
      assert.equal(body['pickup_type'], 10);
      assert.equal(body['register_type'], 2);
      assert.equal(body['length'], 18);
      assert.equal(body['width'], 13);
      assert.equal(body['height'], 8);
      assert.equal(body['enable_label_privacy'], true);
    },
    async (client) => {
      assert.deepEqual(
        await client.registerTipaxOrder({
          manualId: 'DM-140500001',
          receiver,
          latitude: 35.7,
          longitude: 51.4,
          method: { ...method, enableLabelPrivacy: true },
          products,
          provinceCode: 1,
          cityCode: 11,
        }),
        {
          orderId: 'd2719bb2-cd70-4d80-8fe4-25e1fb73993c',
          barcode: 'TPX-123',
          status: 8,
        },
      );
    },
    21,
  );
});

await test('Tipax V4 status sync sends manual IDs and existing barcodes', async () => {
  await withTipaxResponse(
    'tipax/public/user/order/get-status/bulk/',
    {
      list: [
        {
          uuid: 'd2719bb2-cd70-4d80-8fe4-25e1fb73993c',
          manual_id: 'DM-140500001',
          contract_code: 'TPX-123',
          status: 3,
        },
      ],
    },
    (body) => {
      assert.deepEqual(body['manual_ids'], ['DM-140500001']);
      assert.deepEqual(body['barcodes'], ['TPX-123']);
    },
    async (client) => {
      assert.deepEqual(
        await client.bulkTipaxStatus([{ manualId: 'DM-140500001', barcode: 'TPX-123' }]),
        [
          {
            orderId: 'd2719bb2-cd70-4d80-8fe4-25e1fb73993c',
            manualId: 'DM-140500001',
            barcode: 'TPX-123',
            status: 3,
          },
        ],
      );
    },
  );
});

await test('Tipax rejects missing or implausible parcel dimensions before calling provider', async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = (async () => {
    await Promise.resolve();
    called = true;
    throw new Error('Must not send a provider request');
  }) satisfies typeof fetch;
  try {
    for (const invalid of [0, 4, 201, 12.5, Number.NaN]) {
      await assert.rejects(
        new TapinClient(config).checkTipaxPrice({
          method: { ...method, heightCm: invalid },
          products,
          provinceCode: 1,
          cityCode: 11,
        }),
        (error: unknown) => error instanceof Error && error.message === 'Tapin Rejected',
      );
    }
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
