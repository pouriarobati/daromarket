import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLaunchEnvironment } from '../../config/launch.js';

const productionEnvironment = {
  DARO_ENV: 'production',
  DARO_HOST: '127.0.0.1',
  DARO_RELEASE: '2026.09.24-abc1234',
  DARO_DB_URL: 'postgresql://runtime:secret@db.internal/daromarket',
  DARO_DB_TLS: 'verify-full',
  DARO_DB_POOL_MAX: '10',
  DARO_S3_ENDPOINT: 'https://s3.internal.example',
  DARO_S3_REGION: 'iran-1',
  DARO_S3_BUCKET: 'daromarket-production',
  DARO_S3_ACCESS_KEY: 'test-access-key',
  DARO_S3_SECRET_KEY: 'test-secret-key',
  DARO_TELEMETRY_ENABLED: 'true',
  DARO_OTLP_ENDPOINT: 'https://otel.internal.example',
  DARO_IDENTITY_LOOKUP_KEY: '1'.repeat(64),
  DARO_IDENTITY_ENCRYPTION_KEY: '2'.repeat(64),
  DARO_IDENTITY_KEY_VERSION: 'v1',
  DARO_ADMIN_ORIGIN: 'https://admin.example.test',
  DARO_PUBLIC_ORIGIN: 'https://www.example.test',
  DARO_MEDIA_ORIGIN: 'https://media.example.test',
  DARO_CUSTOMER_OTP_WEBHOOK_URL: 'https://sms.example.test/customer-otp',
  DARO_CUSTOMER_OTP_WEBHOOK_TOKEN: 'test-customer-otp-token',
  DARO_CHECKOUT_TAX_BPS: '0',
};
await test('launch environment preflight accepts a production-safe synthetic configuration', () => {
  const summary = validateLaunchEnvironment(productionEnvironment);
  assert.deepEqual(summary, {
    environment: 'production',
    release: productionEnvironment.DARO_RELEASE,
    telemetry: true,
    adminOrigin: productionEnvironment.DARO_ADMIN_ORIGIN,
    publicOrigin: productionEnvironment.DARO_PUBLIC_ORIGIN,
    mediaOrigin: productionEnvironment.DARO_MEDIA_ORIGIN,
  });
});

await test('launch environment preflight fails closed on deployment-boundary violations', () => {
  for (const overrides of [
    { DARO_ENV: 'development' },
    { DARO_RELEASE: 'local' },
    { DARO_DB_TLS: 'disable' },
    { DARO_TELEMETRY_ENABLED: 'false' },
    { DARO_CUSTOMER_OTP_WEBHOOK_URL: undefined },
    { DARO_CHECKOUT_TAX_BPS: undefined },
    { DARO_ADMIN_ORIGIN: productionEnvironment.DARO_PUBLIC_ORIGIN },
    { DARO_MIGRATION_DB_URL: 'postgresql://migrator:secret@db.internal/daromarket' },
  ]) {
    assert.throws(() => validateLaunchEnvironment({ ...productionEnvironment, ...overrides }));
  }
});

await test('production preflight accepts explicit Kavenegar OTP instead of the legacy webhook', () => {
  const config = {
    ...productionEnvironment,
    DARO_CUSTOMER_OTP_WEBHOOK_URL: undefined,
    DARO_CUSTOMER_OTP_WEBHOOK_TOKEN: undefined,
    DARO_SMS_PROVIDER: 'kavenegar',
    DARO_KAVENEGAR_API_KEY: 'example-production-like-key',
    DARO_KAVENEGAR_OTP_TEMPLATE: 'daromarketlogin',
    DARO_KAVENEGAR_SENDER: '1000000000',
  };
  assert.equal(validateLaunchEnvironment(config).environment, 'production');
  assert.throws(() =>
    validateLaunchEnvironment({ ...config, DARO_KAVENEGAR_OTP_TEMPLATE: undefined }),
  );
  assert.throws(() =>
    validateLaunchEnvironment({ ...config, DARO_CUSTOMER_OTP_WEBHOOK_URL: 'https://example.test' }),
  );
});
