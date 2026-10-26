import test from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, recordBrowserErrors } from '../../modules/analytics/error-monitoring.js';
import type { TransactionContext } from '../../foundation/transaction.js';

void test('error groups are bounded SHA-256 fingerprints, not raw diagnostic text', () => {
  const id = fingerprint('api', 'server', 'Http500', 'checkout');
  assert.match(id, /^[a-f0-9]{64}$/);
  assert.equal(id, fingerprint('api', 'server', 'Http500', 'checkout'));
  assert.notEqual(id, fingerprint('admin', 'server', 'Http500', 'checkout'));
  assert.notEqual(id, fingerprint('api', 'server', 'Http500', 'payment'));
  assert.doesNotMatch(id, /checkout|Http500|request/i);
});

void test('browser telemetry rejects non-allowlisted codes before database writes', async () => {
  const fakeTx = {} as TransactionContext;
  const base = {
    id: '481ae403-538c-46ae-bff4-e653191a1cf3',
    routeClass: 'checkout' as const,
    deviceClass: 'mobile' as const,
    release: 'test',
  };
  await assert.rejects(
    recordBrowserErrors(fakeTx, 'storefront', [
      { ...base, code: 'StackTraceWithSecrets' as 'JsException' },
    ]),
    (error: unknown) => error instanceof Error && error.message === 'ValidationError',
  );
  await assert.rejects(
    recordBrowserErrors(fakeTx, 'storefront', []),
    (error: unknown) => error instanceof Error && error.message === 'ValidationError',
  );
});
