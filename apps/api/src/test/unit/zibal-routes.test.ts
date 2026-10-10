import test from 'node:test';
import assert from 'node:assert/strict';
import { zibalEnabled } from '../../modules/payment/zibal-routes.js';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';

const backend = { environment: 'production' } as BackendConfig;
const security = { publicOrigin: 'https://daromarket.com' } as SecurityConfig;
const env = {
  DARO_ZIBAL_ENABLED: 'true',
  DARO_ZIBAL_REAL_PAYMENTS_ACKNOWLEDGED: 'true',
  DARO_ZIBAL_MERCHANT: 'mockMerchant',
};
test('real Zibal provider cannot register on any local/test server or without explicit opt-in', () => {
  assert.equal(zibalEnabled(backend, security, env), true);
  assert.equal(zibalEnabled({ ...backend, environment: 'development' }, security, env), false);
  assert.equal(zibalEnabled({ ...backend, environment: 'test' }, security, env), false);
  assert.equal(
    zibalEnabled(backend, { ...security, publicOrigin: 'http://localhost:3000' }, env),
    false,
  );
  assert.equal(zibalEnabled(backend, security, { ...env, DARO_ZIBAL_ENABLED: 'false' }), false);
  assert.equal(
    zibalEnabled(backend, security, { ...env, DARO_ZIBAL_REAL_PAYMENTS_ACKNOWLEDGED: 'false' }),
    false,
  );
  assert.equal(zibalEnabled(backend, security, { ...env, DARO_ZIBAL_MERCHANT: '' }), false);
});
