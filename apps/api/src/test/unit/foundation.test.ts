import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadBackendConfig,
  readDatabaseConfig,
  assertTestDatabase,
} from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createLogger } from '../../foundation/logging.js';
import { initializeTelemetry } from '../../foundation/telemetry.js';
import { isProblem } from '../../foundation/validation.js';
import { connectionOptions } from '../../foundation/database.js';
const environment = {
  DARO_ENV: 'development',
  DARO_DB_URL: 'postgresql://runtime:private-test-value@127.0.0.1/daromarket',
  DARO_DB_TLS: 'disable',
  DARO_S3_ENDPOINT: 'http://127.0.0.1:53900',
  DARO_S3_REGION: 'garage',
  DARO_S3_BUCKET: 'foundation-test',
  DARO_S3_ACCESS_KEY: 'test-only',
  DARO_S3_SECRET_KEY: 'private-test-value',
};
await test('configuration fails closed, secrets never appear, production requires verified TLS', () => {
  assert.throws(() => loadBackendConfig({}), /Invalid configuration/);
  for (const overrides of [
    { DARO_DB_URL: 'private-test-value' },
    { DARO_API_PORT: 'abc' },
    { DARO_TRUST_PROXY_CIDRS: '0.0.0.0/0' },
    { DARO_CORS_ORIGINS: '*' },
    { DARO_ENV: 'production' },
    { DARO_TELEMETRY_ENABLED: 'true' },
  ]) {
    assert.throws(
      () => loadBackendConfig({ ...environment, ...overrides }),
      (error: unknown) => error instanceof Error && !error.message.includes('private-test-value'),
    );
  }
  const secure = readDatabaseConfig({
    ...environment,
    DARO_ENV: 'production',
    DARO_DB_TLS: 'verify-full',
  });
  assert.deepEqual(connectionOptions(secure).ssl, { rejectUnauthorized: true });
  assert.throws(() => assertTestDatabase(secure, 'test'), /ISOLATED_TEST_DATABASE_REQUIRED/);
  assert.throws(
    () =>
      assertTestDatabase(
        { ...secure, url: 'postgresql://daromarket_test_runtime:x@remote.example/daromarket_test' },
        'test',
      ),
    /ISOLATED/,
  );
});
await test('security config requires distinct lookup/encryption keys', () => {
  const base = {
    DARO_ENV: 'production',
    DARO_IDENTITY_LOOKUP_KEY: '1'.repeat(64),
    DARO_IDENTITY_ENCRYPTION_KEY: '2'.repeat(64),
    DARO_IDENTITY_KEY_VERSION: 'v1',
    DARO_ADMIN_ORIGIN: 'https://admin.example.test',
    DARO_PUBLIC_ORIGIN: 'https://www.example.test',
    DARO_MEDIA_ORIGIN: 'https://media.example.test',
  };
  assert.doesNotThrow(() => loadSecurityConfig(base));
  assert.throws(
    () =>
      loadSecurityConfig({
        ...base,
        DARO_IDENTITY_ENCRYPTION_KEY: base.DARO_IDENTITY_LOOKUP_KEY,
      }),
    /DARO_IDENTITY_LOOKUP_KEY.*DARO_IDENTITY_ENCRYPTION_KEY/,
  );
});
await test('staff TOTP bypass is development-localhost only', () => {
  const base = {
    DARO_IDENTITY_LOOKUP_KEY: '1'.repeat(64),
    DARO_IDENTITY_ENCRYPTION_KEY: '2'.repeat(64),
    DARO_IDENTITY_KEY_VERSION: 'v1',
    DARO_ADMIN_ORIGIN: 'http://localhost:4173',
    DARO_PUBLIC_ORIGIN: 'http://localhost:3000',
    DARO_MEDIA_ORIGIN: 'http://localhost:3100',
  };
  assert.equal(
    loadSecurityConfig({ ...base, DARO_ENV: 'development', DARO_DEV_DISABLE_STAFF_TOTP: 'true' })
      .staffTotpRequired,
    false,
  );
  assert.equal(loadSecurityConfig({ ...base, DARO_ENV: 'development' }).staffTotpRequired, true);
  assert.throws(
    () =>
      loadSecurityConfig({
        ...base,
        DARO_ENV: 'production',
        DARO_ADMIN_ORIGIN: 'https://admin.example.test',
        DARO_PUBLIC_ORIGIN: 'https://www.example.test',
        DARO_MEDIA_ORIGIN: 'https://media.example.test',
        DARO_DEV_DISABLE_STAFF_TOTP: 'true',
      }),
    /DARO_DEV_DISABLE_STAFF_TOTP/,
  );
});
await test('JSON logging excludes payloads, query strings and arbitrary error objects', () => {
  const lines: string[] = [];
  const log = createLogger(loadBackendConfig(environment), 'api', (line) => lines.push(line));
  const extra = {
    route: '/api/v1/health/live?token=private-test-value',
    requestId: 'bad\nvalue',
    code: 'DatabaseUnavailable',
    password: 'private-test-value',
    error: new Error('private-test-value'),
  };
  log('info', 'RequestFailed', extra);
  assert.equal(lines.length, 1);
  assert.doesNotMatch(lines[0] ?? '', /private-test-value|password|stack|bad/);
});
await test(
  'Nest/Fastify liveness, readiness outage, validation, safe errors and HTTP safeguards',
  { timeout: 15000 },
  async () => {
    const config = loadBackendConfig(environment);
    const telemetry = initializeTelemetry(config, 'api');
    const security = loadSecurityConfig({
      DARO_ENV: 'development',
      DARO_IDENTITY_LOOKUP_KEY: '1'.repeat(64),
      DARO_IDENTITY_ENCRYPTION_KEY: '2'.repeat(64),
      DARO_IDENTITY_KEY_VERSION: 'v1',
      DARO_ADMIN_ORIGIN: 'http://localhost:4173',
      DARO_PUBLIC_ORIGIN: 'http://localhost:3000',
      DARO_MEDIA_ORIGIN: 'http://localhost:3100',
    });
    // Instrumentation is initialized before the dynamic framework import, as in main.ts.
    const { createHttpApp, securityEventForResponse } = await import('../../http/app.js');
    assert.equal(
      securityEventForResponse(
        401,
        '/api/v1/admin/identity/challenge-verifications',
        'POST',
        security.adminOrigin,
        'csrf',
        security.adminOrigin,
      ),
      'MfaFailed',
    );
    assert.equal(
      securityEventForResponse(
        401,
        '/api/v1/storefront/account/session',
        'GET',
        undefined,
        undefined,
        security.adminOrigin,
      ),
      'AuthenticationFailed',
    );
    assert.equal(
      securityEventForResponse(
        403,
        '/api/v1/admin/products/:id',
        'PATCH',
        security.adminOrigin,
        undefined,
        security.adminOrigin,
      ),
      'CsrfRejected',
    );
    assert.equal(
      securityEventForResponse(
        403,
        '/api/v1/admin/products/:id',
        'PATCH',
        'https://untrusted.example',
        undefined,
        security.adminOrigin,
      ),
      'AuthorizationDenied',
    );
    assert.equal(
      securityEventForResponse(
        429,
        '/api/v1/storefront/auth/otp/request',
        'POST',
        undefined,
        undefined,
        security.adminOrigin,
      ),
      'RateLimitExceeded',
    );
    const lines: string[] = [];
    let available = true;
    const service = await createHttpApp(config, telemetry, {
      security,
      logger: createLogger(config, 'api', (line) => lines.push(line)),
      checkReadiness: () =>
        available ? Promise.resolve() : Promise.reject(new Error('private-test-value')),
    });
    try {
      const live = await service.app.inject({
        method: 'GET',
        url: '/api/v1/health/live',
        headers: { 'x-request-id': 'untrusted-client-id' },
      });
      assert.equal(live.statusCode, 200);
      assert.deepEqual(live.json(), { status: 'ok' });
      assert.match(String(live.headers['x-request-id']), /^[a-f0-9-]{36}$/);
      assert.notEqual(live.headers['x-request-id'], 'untrusted-client-id');
      assert.equal(live.headers['x-content-type-options'], 'nosniff');
      assert.equal(live.headers['cache-control'], 'no-store');
      assert.equal((await service.app.inject('/api/v1/health/ready')).statusCode, 200);
      available = false;
      assert.equal((await service.app.inject('/api/v1/health/live')).statusCode, 200);
      for (const [url, status] of [
        ['/api/v1/health/ready', 503],
        ['/api/v1/health/live?token=private-test-value', 400],
        ['/missing/private-test-value', 404],
      ] as const) {
        const response = await service.app.inject(url);
        assert.equal(response.statusCode, status);
        assert.match(String(response.headers['content-type']), /application\/problem\+json/);
        assert.equal(isProblem(response.json()), true);
        assert.doesNotMatch(response.body, /private-test-value|stack|postgres/);
      }
      assert.equal(
        (
          await service.app.inject({
            url: '/api/v1/health/live',
            headers: { origin: 'https://untrusted.example' },
          })
        ).statusCode,
        403,
      );
      const publicCors = await service.app.inject({
        method: 'OPTIONS',
        url: '/api/v1/storefront/auth/otp/request',
        headers: {
          origin: security.publicOrigin,
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type, idempotency-key',
        },
      });
      assert.equal(publicCors.statusCode, 204);
      assert.equal(publicCors.headers['access-control-allow-origin'], security.publicOrigin);
      assert.equal(publicCors.headers['access-control-allow-credentials'], 'true');
      assert.match(String(publicCors.headers['access-control-allow-methods']), /POST/);
      assert.match(String(publicCors.headers['access-control-allow-headers']), /content-type/);
      const adminCors = await service.app.inject({
        method: 'OPTIONS',
        url: '/api/v1/admin/identity/challenges',
        headers: {
          origin: security.adminOrigin,
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type, x-csrf-token, idempotency-key',
        },
      });
      assert.equal(adminCors.statusCode, 204);
      assert.equal(adminCors.headers['access-control-allow-origin'], security.adminOrigin);
      assert.equal(adminCors.headers['access-control-allow-credentials'], 'true');
      assert.equal(
        (
          await service.app.inject({
            method: 'OPTIONS',
            url: '/api/v1/admin/identity/challenges',
            headers: {
              origin: security.adminOrigin,
              'access-control-request-method': 'POST',
              'access-control-request-headers': 'content-type, x-private-header',
            },
          })
        ).statusCode,
        403,
      );
      const oversized = await service.app.inject({
        method: 'POST',
        url: '/api/v1/health/live',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ body: 'x'.repeat(256 * 1024) }),
      });
      assert.equal(oversized.statusCode, 413);
      assert.equal(isProblem(oversized.json()), true);
      const records = lines.map((line) => JSON.parse(line) as { route?: string; event?: string });
      assert.ok(records.some((record) => record.event === 'AuthorizationDenied'));
      assert.ok(records.some((record) => record.route === '/api/v1/health/live'));
      assert.ok(records.some((record) => record.route === '/api/v1/health/ready'));
      assert.ok(records.some((record) => record.route === '_unmatched_'));
      assert.doesNotMatch(lines.join('\n'), /private-test-value|untrusted-client-id/);
    } finally {
      await service.close();
      await telemetry.shutdown();
    }
  },
);
