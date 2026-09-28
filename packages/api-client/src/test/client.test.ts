import test from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient, ApiTransportError, createCommerceClient } from '../index.js';
await test('native fetch client checks responses and limits exposed error data', async () => {
  let path = '';
  const transport: typeof fetch = (input, init) => {
    path = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    assert.equal(init?.method, 'GET');
    assert.equal(init?.cache, 'no-store');
    assert.ok(init?.signal);
    return Promise.resolve(Response.json({ status: 'ok' }));
  };
  assert.deepEqual(await createApiClient('http://localhost:3100', transport).getLiveness(), {
    status: 'ok',
  });
  assert.match(path, /\/health\/live$/);
  for (const response of [
    Response.json({ status: 'ok', secret: 'private-test-value' }),
    new Response('private-test-value', { status: 503 }),
  ]) {
    await assert.rejects(
      createApiClient('http://localhost:3100', () => Promise.resolve(response)).getReadiness(),
      (error: unknown) =>
        error instanceof ApiTransportError && !error.message.includes('private-test-value'),
    );
  }
  assert.throws(() => createApiClient('https://user:secret@example.com'));
});
await test('commerce client includes credentials for explicitly configured cross-origin API', async () => {
  let credentials: RequestCredentials | undefined;
  const transport: typeof fetch = (_input, init) => {
    credentials = init?.credentials;
    return Promise.resolve(Response.json({ authenticated: false }));
  };
  await createCommerceClient('https://api.example.test', transport).call(
    'storefront.customer.session',
  );
  assert.equal(credentials, 'include');
});
