import test from 'node:test';
import assert from 'node:assert/strict';
import { TapinClient, TapinError } from '../../modules/shipping/tapin.js';

await test('Tipax V4 city IDs and coverage are independent of postal V2 location IDs', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    await Promise.resolve();
    assert.equal(
      url instanceof Request ? url.url : url.toString(),
      'https://api.tapin.ir/api/v4/location/public/all/city/filter/',
    );
    assert.equal(new Headers(init?.headers).get('authorization'), 'jwt test-token');
    return new Response(
      JSON.stringify({
        returns: { status: 20, message: 'success' },
        entries: {
          cities: [
            {
              pk: 11,
              province_pk: 1,
              title: 'تهران',
              province_title: 'تهران',
              tipax: { is_available: true },
              irpost: { is_available: false },
            },
            {
              pk: 21,
              province_pk: 1,
              title: 'نمونه',
              province_title: 'تهران',
              tipax: { is_available: false },
              irpost: { is_available: true },
            },
          ],
        },
      }),
      { status: 200 },
    );
  }) satisfies typeof fetch;
  try {
    const client = new TapinClient({
      baseUrl: 'https://api.tapin.ir/api/v2/public/',
      v4BaseUrl: 'https://api.tapin.ir/api/v4/',
      publicBaseUrl: 'https://public.api.tapin.ir/api/v1/public/',
      authorization: 'jwt test-token',
      shopId: '00000000-0000-0000-0000-000000000000',
      timeoutMs: 2000,
    });
    const cities = await client.getTipaxCities();
    assert.deepEqual(
      cities.map((x) => [x.pk, x.provincePk, x.available]),
      [
        [11, 1, true],
        [21, 1, false],
      ],
    );
  } finally {
    globalThis.fetch = original;
  }
});

await test('Tipax geographic API rejects non-success provider statuses', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    await Promise.resolve();
    return new Response(
      JSON.stringify({
        returns: { status: 99125 },
        entries: null,
      }),
      { status: 200 },
    );
  }) satisfies typeof fetch;
  try {
    const client = new TapinClient({
      baseUrl: 'https://api.tapin.ir/api/v2/public/',
      v4BaseUrl: 'https://api.tapin.ir/api/v4/',
      publicBaseUrl: 'https://public.api.tapin.ir/api/v1/public/',
      authorization: 'jwt test-token',
      shopId: '00000000-0000-0000-0000-000000000000',
      timeoutMs: 2000,
    });
    await assert.rejects(
      client.getTipaxCities(),
      (e: unknown) =>
        e instanceof TapinError && e.code === 'Rejected' && e.providerStatus === 99125,
    );
  } finally {
    globalThis.fetch = original;
  }
});
