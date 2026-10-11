import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { loadBackendConfig } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import type { Database } from '../../foundation/transaction.js';
import { registerDigipayRoutes } from '../../modules/payment/digipay-routes.js';
import { DigipayGateway, DigipayGatewayError } from '../../modules/payment/digipay.js';

const base = {
  DARO_ENV: 'development',
  DARO_DB_URL: 'postgresql://runtime:fake-test-password@127.0.0.1/daromarket',
  DARO_DB_TLS: 'disable',
  DARO_S3_ENDPOINT: 'http://127.0.0.1:53900',
  DARO_S3_REGION: 'garage',
  DARO_S3_BUCKET: 'foundation-test',
  DARO_S3_ACCESS_KEY: 'test-only',
  DARO_S3_SECRET_KEY: 'private-test-value',
  DARO_IDENTITY_LOOKUP_KEY: '1'.repeat(64),
  DARO_IDENTITY_ENCRYPTION_KEY: '2'.repeat(64),
  DARO_IDENTITY_KEY_VERSION: 'v1',
  DARO_ADMIN_ORIGIN: 'http://localhost:4173',
  DARO_PUBLIC_ORIGIN: 'http://localhost:3000',
  DARO_MEDIA_ORIGIN: 'http://localhost:3100',
};
const approved = {
  ...base,
  DARO_PUBLIC_ORIGIN: 'https://staging.example.test',
  DARO_DIGIPAY_ENABLED: 'true',
  DARO_DIGIPAY_MODE: 'uat',
  DARO_DIGIPAY_USERNAME: 'sandbox-user',
  DARO_DIGIPAY_PASSWORD: 'sandbox-password',
  DARO_DIGIPAY_CLIENT_ID: 'sandbox-client',
  DARO_DIGIPAY_CLIENT_SECRET: 'sandbox-secret',
  DARO_DIGIPAY_SELLER_ID: 'merchant-approved-seller',
  DARO_DIGIPAY_SUPPLIER_ID: 'merchant-approved-supplier',
  DARO_DIGIPAY_CATEGORY_ID: 'merchant-approved-category',
  DARO_DIGIPAY_PRODUCT_TYPE: '2',
  DARO_DIGIPAY_BNPL_ONLY_CONFIRMED: 'true',
};
await test('Digipay requires explicit operator authorization and complete merchant catalog policy', () => {
  assert.equal(loadBackendConfig(base).digipay.enabled, false);
  assert.throws(
    () => loadBackendConfig({ ...approved, DARO_DIGIPAY_BNPL_ONLY_CONFIRMED: 'false' }),
    /DARO_DIGIPAY_BNPL_ONLY_CONFIRMED/,
  );
  assert.throws(
    () => loadBackendConfig({ ...approved, DARO_DIGIPAY_CATEGORY_ID: '' }),
    /DARO_DIGIPAY_CATEGORY_ID/,
  );
  assert.throws(
    () => loadBackendConfig({ ...approved, DARO_DIGIPAY_PRODUCT_TYPE: '0' }),
    /DARO_DIGIPAY_PRODUCT_TYPE/,
  );
  assert.throws(
    () => loadBackendConfig({ ...approved, DARO_PUBLIC_ORIGIN: 'http://localhost:3000' }),
    /DARO_PUBLIC_ORIGIN/,
  );
  assert.equal(loadBackendConfig(approved).digipay.enabled, true);
});
await test('Production cannot use UAT credentials, developer cannot use live merchant account', () => {
  assert.throws(
    () => loadBackendConfig({ ...approved, DARO_ENV: 'production' }),
    /Invalid configuration/,
  );
  assert.throws(
    () => loadBackendConfig({ ...approved, DARO_DIGIPAY_MODE: 'live' }),
    /DARO_DIGIPAY_MODE/,
  );
  assert.throws(
    () =>
      loadBackendConfig({
        ...approved,
        DARO_DIGIPAY_MODE: 'live',
        DARO_DIGIPAY_REDIRECT_HOST: '',
      }),
    /DARO_DIGIPAY_REDIRECT_HOST/,
  );
});
await test('Disabled Digipay has no public callback or payment initiation routes', async () => {
  const app = Fastify();
  try {
    registerDigipayRoutes(app, {} as Database, loadBackendConfig(base), loadSecurityConfig(base));
    await app.ready();
    assert.equal(
      app.hasRoute({ method: 'POST', url: '/api/v1/payments/digipay/:checkoutId/start' }),
      false,
    );
    assert.equal(app.hasRoute({ method: 'POST', url: '/api/v1/payments/digipay/callback' }), false);
  } finally {
    await app.close();
  }
});
await test('Live PSP redirect hostname must be contract-approved', () => {
  assert.throws(
    () =>
      new DigipayGateway({
        environment: 'live',
        username: 'test',
        password: 'test',
        clientId: 'test',
        clientSecret: 'test',
        timeoutMs: 2500,
      }),
    DigipayGatewayError,
  );
});

await test('Configured UAT mounts only narrow Digipay HTTP routes and rejects malformed callbacks before DB access', async () => {
  const app = Fastify();
  try {
    const settings = loadBackendConfig(approved);
    registerDigipayRoutes(app, {} as Database, settings, loadSecurityConfig(approved));
    await app.ready();
    assert.equal(
      app.hasRoute({ method: 'POST', url: '/api/v1/payments/digipay/:checkoutId/start' }),
      true,
    );
    assert.equal(app.hasRoute({ method: 'POST', url: '/api/v1/payments/digipay/callback' }), true);
    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/digipay/callback',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: 'providerId=1&providerId=2&result=SUCCESS',
    });
    assert.ok(duplicate.statusCode >= 400);
    const forged = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/digipay/callback',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: 'providerId=invalid&trackingCode=1&amount=200000&result=SUCCESS&type=13',
    });
    assert.ok(forged.statusCode >= 400);
  } finally {
    await app.close();
  }
});
