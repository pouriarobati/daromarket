import test from 'node:test';
import assert from 'node:assert/strict';
import { localPaymentVisible } from '../src/cart/local-payment-visible.js';

const env = {
  DARO_ENV: 'development',
  DARO_LOCAL_PAYMENT_SIMULATOR: 'true',
  DARO_PUBLIC_ORIGIN: 'http://localhost:3000',
};
test('local simulator is visible only for an opted-in loopback storefront', () => {
  assert.equal(localPaymentVisible('localhost:3000', env), true);
  assert.equal(
    localPaymentVisible('127.0.0.1:3000', { ...env, DARO_PUBLIC_ORIGIN: 'http://127.0.0.1:3000' }),
    true,
  );
  assert.equal(localPaymentVisible('daromarket.com', env), false);
  assert.equal(localPaymentVisible('localhost:3010', env), false);
  assert.equal(localPaymentVisible('localhost:3000', { ...env, DARO_ENV: 'production' }), false);
  assert.equal(localPaymentVisible('localhost:3000', { ...env, DARO_ENV: 'test' }), false);
  assert.equal(
    localPaymentVisible('localhost:3000', { ...env, DARO_LOCAL_PAYMENT_SIMULATOR: 'false' }),
    false,
  );
  assert.equal(
    localPaymentVisible('localhost:3000', { ...env, DARO_PUBLIC_ORIGIN: 'https://daromarket.com' }),
    false,
  );
});
