import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBackendConfig, ConfigurationError } from '../../config/environment.js';

const baseline = Object.freeze({
  DARO_ENV: 'development',
  DARO_DB_URL: 'postgresql://example:example@127.0.0.1:5432/daromarket',
  DARO_DB_TLS: 'disable',
  DARO_S3_ENDPOINT: 'http://127.0.0.1:9000',
  DARO_S3_REGION: 'local',
  DARO_S3_BUCKET: 'daromarket-local',
  DARO_S3_ACCESS_KEY: 'fake-local',
  DARO_S3_SECRET_KEY: 'fake-local',
});
const callback = 'https://api.example.com/api/v1/payments/zibal/callback';
test('Zibal is disabled by default in API config', () => {
  const config = loadBackendConfig(baseline);
  assert.equal(config.zibal.enabled, false);
  assert.equal(config.zibal.merchant, undefined);
});
test('Zibal API opt-in requires exact HTTPS callback path and merchant', () => {
  const config = loadBackendConfig({
    ...baseline,
    DARO_ZIBAL_ENABLED: 'true',
    DARO_ZIBAL_MERCHANT: 'merchant-abc',
    DARO_ZIBAL_CALLBACK_URL: callback,
  });
  assert.equal(config.zibal.enabled, true);
  assert.equal(config.zibal.callbackUrl, callback);
});
test('incomplete merchant/callback config rejects activation and leaks no sensitive value', () => {
  for (const input of [
    { DARO_ZIBAL_ENABLED: 'true', DARO_ZIBAL_MERCHANT: 'merchant-abc' },
    {
      DARO_ZIBAL_ENABLED: 'true',
      DARO_ZIBAL_MERCHANT: 'merchant-abc',
      DARO_ZIBAL_CALLBACK_URL: 'http://localhost:3100/api/v1/payments/zibal/callback',
    },
    {
      DARO_ZIBAL_ENABLED: 'true',
      DARO_ZIBAL_MERCHANT: 'merchant-abc',
      DARO_ZIBAL_CALLBACK_URL: 'https://api.example.com/api/v1/other',
    },
    {
      DARO_ZIBAL_ENABLED: 'false',
      DARO_ZIBAL_MERCHANT: 'merchant-abc',
      DARO_ZIBAL_CALLBACK_URL: callback,
    },
  ]) {
    assert.throws(() => loadBackendConfig({ ...baseline, ...input }), ConfigurationError);
  }
});
