import assert from 'node:assert/strict';
import test from 'node:test';
import { TapinClient, TapinError } from '../../modules/shipping/tapin.js';

await test('Tipax minimum-value rejection is classified without exposing provider details', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    await Promise.resolve();
    return new Response(
      JSON.stringify({
        returns: { status: 10405, message: 'invalid request' },
        entries: { non_field_errors: ['حداقل مبلغ محصول 4000000 ریال میباشد'] },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) satisfies typeof fetch;
  try {
    const client = new TapinClient({
      baseUrl: 'https://api.tapin.ir/api/v2/public/',
      v4BaseUrl: 'https://api.tapin.ir/api/v4/',
      publicBaseUrl: 'https://public.api.tapin.ir/api/v1/public/',
      authorization: 'jwt test',
      shopId: '00000000-0000-0000-0000-000000000000',
      timeoutMs: 1000,
    });
    await assert.rejects(
      client.checkTipaxPrice({
        method: {
          productTypeId: 1,
          paymentType: 10,
          serviceType: 2,
          deliveryType: 10,
          pickupType: 10,
          registerType: 2,
          packageWeightG: 100,
          lengthCm: 18,
          widthCm: 13,
          heightCm: 8,
          enableLabelPrivacy: true,
        },
        products: [
          { title: 'Test', count: 1, weightG: 300, priceIrr: '1000000', discountIrr: '0' },
        ],
        provinceCode: 1,
        cityCode: 2,
      }),
      (error: unknown) =>
        error instanceof TapinError &&
        error.code === 'Rejected' &&
        error.providerStatus === 10405 &&
        error.providerIssue === 'MinimumProductValue',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
