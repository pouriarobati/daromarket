import test from 'node:test';
import assert from 'node:assert/strict';
import { createNetworkResolver } from './proxy-network.mjs';
import { singleFlight } from './single-flight.mjs';

test('untrusted clients cannot choose a network identity', () => {
  const resolve = createNetworkResolver();
  assert.equal(resolve('192.0.2.1', '198.51.100.1'), '192.0.2.1');
  assert.equal(resolve('192.0.2.2', '198.51.100.1'), '192.0.2.2');
});
test('health checks share only in-flight work and failures do not poison the next probe', async () => {
  let calls = 0;
  let release;
  const barrier = new Promise((resolve) => {
    release = resolve;
  });
  const probe = singleFlight(async () => {
    calls++;
    await barrier;
    if (calls === 1) throw new Error('offline');
  });
  const first = probe();
  const second = probe();
  assert.equal(first, second);
  release();
  await assert.rejects(first, /offline/);
  await probe();
  assert.equal(calls, 2);
});
test('trust ends at the nearest untrusted hop', () => {
  const resolve = createNetworkResolver('127.0.0.1/32,10.0.0.0/24');
  assert.equal(resolve('::ffff:127.0.0.1', '203.0.113.1, 192.0.2.8, 10.0.0.2'), '192.0.2.8');
  assert.throws(() => resolve('127.0.0.1', 'invalid'));
  assert.throws(() => createNetworkResolver('0.0.0.0/0'));
});
