import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { loadBackendConfig, type BackendConfig } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import type { Database } from '../../foundation/transaction.js';
import {
  isLocalPaymentEnabled,
  parseLocalScenario,
  localPaymentScenarios,
  registerLocalPaymentSimulator,
} from '../../modules/payment/local-payment-simulator.js';
import {
  isValidGatewayTrackId,
  registerZibalPaymentRoutes,
} from '../../modules/payment/zibal-payment-routes.js';

const env = {
  DARO_ENV: 'development',
  DARO_DB_URL: 'postgresql://runtime:fake-secret-for-tests@127.0.0.1/daromarket',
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
const config = loadBackendConfig(env);
const security = loadSecurityConfig(env);
const database = {} as Database;

await test('simulation is enabled only for localhost development with the precise local database', () => {
  assert.equal(isLocalPaymentEnabled(config, security), true);
  const denied: BackendConfig[] = [
    { ...config, environment: 'production' },
    { ...config, environment: 'test' },
    { ...config, host: '0.0.0.0' },
    { ...config, trustedProxies: ['127.0.0.1/32'] },
    {
      ...config,
      database: { ...config.database, url: 'postgresql://user:secret@database.example/daromarket' },
    },
    {
      ...config,
      database: {
        ...config.database,
        url: 'postgresql://user:secret@127.0.0.1/daromarket_production',
      },
    },
  ];
  for (const item of denied) assert.equal(isLocalPaymentEnabled(item, security), false);
  assert.equal(
    isLocalPaymentEnabled(config, {
      ...security,
      publicOrigin: 'https://daromarket.com',
    }),
    false,
  );
  assert.equal(
    isLocalPaymentEnabled(config, {
      ...security,
      adminOrigin: 'https://admin.daromarket.com',
    }),
    false,
  );
});

await test('simulated outcomes use an explicit allowlist and cannot be invented by a client', () => {
  assert.deepEqual(
    [...localPaymentScenarios],
    [
      'success',
      'failed',
      'cancelled',
      'duplicate_callback',
      'verify_timeout',
      'verify_error',
      'amount_mismatch',
    ],
  );
  for (const key of localPaymentScenarios) assert.equal(parseLocalScenario(key), key);
  for (const value of ['paid', 'refunded', 'capture', '', 'production', null, 100])
    assert.throws(() => parseLocalScenario(value));
});

await test('production and remote deployments do not register simulated payment mutations', async () => {
  const app = Fastify();
  try {
    const production = { ...config, environment: 'production', host: '0.0.0.0' } as BackendConfig;
    registerLocalPaymentSimulator(app, database, production, security);
    registerZibalPaymentRoutes(app, database, production, security);
    await app.ready();
    assert.equal(
      app.hasRoute({
        method: 'POST',
        url: '/api/v1/local/payments/:checkoutId/start',
      }),
      false,
    );
    assert.equal(
      app.hasRoute({
        method: 'POST',
        url: '/api/v1/local/payments/:checkoutId/complete',
      }),
      false,
    );
    const methods = await app.inject({ method: 'GET', url: '/api/v1/storefront/payment-methods' });
    assert.equal(methods.statusCode, 200);
    assert.deepEqual(methods.json(), { methods: [], localSimulatorEnabled: false });
  } finally {
    await app.close();
  }
});

await test('local registration exposes test-only routes but does not expose real Zibal when disabled', async () => {
  const app = Fastify();
  try {
    registerLocalPaymentSimulator(app, database, config, security);
    registerZibalPaymentRoutes(app, database, config, security);
    await app.ready();
    assert.equal(
      app.hasRoute({
        method: 'POST',
        url: '/api/v1/local/payments/:checkoutId/start',
      }),
      true,
    );
    assert.equal(
      app.hasRoute({
        method: 'POST',
        url: '/api/v1/local/payments/:checkoutId/complete',
      }),
      true,
    );
    assert.equal(
      app.hasRoute({
        method: 'POST',
        url: '/api/v1/payments/zibal/:checkoutId/start',
      }),
      false,
    );
    const methods = await app.inject({ method: 'GET', url: '/api/v1/storefront/payment-methods' });
    assert.deepEqual(methods.json(), { methods: [], localSimulatorEnabled: true });
    const rejected = await app.inject({
      method: 'POST',
      url: '/api/v1/local/payments/11111111-1111-4111-8111-111111111111/start',
      remoteAddress: '203.0.113.2',
      headers: { origin: security.publicOrigin },
      payload: { scenario: 'success' },
    });
    assert.notEqual(rejected.statusCode, 200);
  } finally {
    await app.close();
  }
});

await test('Zibal accepts only bounded numeric reference IDs and requires real credentials when enabled', () => {
  assert.equal(isValidGatewayTrackId('123456789012'), true);
  for (const x of ['0', '01', '-5', 'xyz', '1.2', '9007199254740992', null])
    assert.equal(isValidGatewayTrackId(x), false);
  assert.equal(config.zibal.enabled, false);
  assert.throws(
    () =>
      loadBackendConfig({
        ...env,
        DARO_ZIBAL_ENABLED: 'true',
        DARO_ZIBAL_MERCHANT: 'merchant-test',
      }),
    /DARO_PUBLIC_ORIGIN/,
  );
  assert.throws(
    () =>
      loadBackendConfig({
        ...env,
        DARO_PUBLIC_ORIGIN: 'https://staging.example',
        DARO_ZIBAL_ENABLED: 'true',
      }),
    /DARO_ZIBAL_MERCHANT/,
  );
  const enabled = loadBackendConfig({
    ...env,
    DARO_PUBLIC_ORIGIN: 'https://staging.example',
    DARO_ZIBAL_ENABLED: 'true',
    DARO_ZIBAL_MERCHANT: 'merchant-test',
  });
  assert.equal(enabled.zibal.enabled, true);
  assert.equal(enabled.zibal.merchant, 'merchant-test');
});
