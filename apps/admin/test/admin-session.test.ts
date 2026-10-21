import test from 'node:test';
import assert from 'node:assert/strict';
import { CommerceError, type components } from '@daromarket/api-client';
import { loadAdminSession } from '../src/auth/session.js';
const session: components['schemas']['SessionView'] = {
  principalId: '11111111-1111-4111-8111-111111111111',
  realm: 'staff',
  expiresAt: '2099-01-01T00:00:00Z',
  proofStrength: 'password',
  capabilities: [],
};
await test('CSRF failure after a valid session becomes recoverable and a new attempt succeeds', async () => {
  let reads = 0,
    csrfCalls = 0;
  const read = () => {
    reads++;
    return Promise.resolve(session);
  };
  assert.deepEqual(
    await loadAdminSession(read, () => {
      csrfCalls++;
      return Promise.reject(new Error('offline'));
    }),
    { status: 'error' },
  );
  assert.equal(reads, 1);
  assert.equal(csrfCalls, 1);
  assert.deepEqual(await loadAdminSession(read, () => Promise.resolve()), {
    status: 'authenticated',
    session,
  });
  assert.equal(reads, 2);
});
await test('only session 401 is signed-out; network, server and CSRF failures are recoverable', async () => {
  let csrfCalls = 0;
  const csrf = () => {
    csrfCalls++;
    return Promise.resolve();
  };
  assert.deepEqual(
    await loadAdminSession(
      () => Promise.reject(new CommerceError(401, 'AuthenticationRequired', 'test')),
      csrf,
    ),
    { status: 'unauthenticated' },
  );
  assert.equal(csrfCalls, 0);
  for (const error of [new Error('offline'), new CommerceError(503, 'ServiceUnavailable', 'test')])
    assert.deepEqual(await loadAdminSession(() => Promise.reject(error), csrf), {
      status: 'error',
    });
  assert.deepEqual(
    await loadAdminSession(
      () => Promise.resolve(session),
      () => Promise.reject(new CommerceError(401, 'AuthenticationRequired', 'test')),
    ),
    { status: 'error' },
  );
});
