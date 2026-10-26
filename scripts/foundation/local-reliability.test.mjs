import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { localTarget, summarize, loadTest, alertTransition, probe } from './local-reliability.mjs';

await test('Only known GET routes on loopback are allowed', () => {
  assert.equal(
    localTarget('http://127.0.0.1:3100', '/api/v1/health/ready').pathname,
    '/api/v1/health/ready',
  );
  for (const base of [
    'https://127.0.0.1:3100',
    'http://example.com:3100',
    'http://127.0.0.1:3100/private',
    'http://user:secret@127.0.0.1:3100',
    'http://localhost:3100?key=secret',
  ])
    assert.throws(() => localTarget(base, '/api/v1/health/ready'));
  assert.throws(() => localTarget('http://localhost:3100', '/api/v1/admin/orders'));
});

await test('Percentiles, errors and recovery transition are deterministic', () => {
  const summary = summarize(
    [
      { status: 200, ok: true, durationMs: 10 },
      { status: 503, ok: false, durationMs: 20 },
      { status: 'network_error', ok: false, durationMs: 30 },
    ],
    100,
  );
  assert.equal(summary.p95Ms, 30);
  assert.equal(summary.errorRatePercent, 66.67);
  assert.equal(summary.statusCounts[200], 1);
  assert.equal(alertTransition(1, false).event, 'down');
  assert.equal(alertTransition(3, true).event, 'recovered');
  assert.equal(alertTransition(0, true).event, null);
});

await test('Bounded load uses read-only GET and does not follow redirects', async () => {
  let received = 0;
  const server = createServer((req, res) => {
    assert.equal(req.method, 'GET');
    received++;
    if (received % 3 === 0) {
      res.writeHead(302, { location: 'https://not-allowed.example/' }).end();
    } else {
      res.writeHead(200).end('ok');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  try {
    const url = localTarget('http://127.0.0.1:' + address.port, '/api/v1/health/live');
    const summary = await loadTest(url, { count: 12, concurrency: 2 });
    assert.equal(summary.count, 12);
    assert.equal(summary.errorCount, 4);
    assert.equal(received, 12);
    const one = await probe(url);
    assert.equal(one.status, 200);
    await assert.rejects(loadTest(url, { count: 1000 }), /bounds exceeded/);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
