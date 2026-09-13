import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { initializeTelemetry } from '../../foundation/telemetry.js';
import type { BackendConfig } from '../../config/environment.js';
await test(
  'stable trace/metric export and collector outage have bounded shutdown',
  { timeout: 10000 },
  async () => {
    const requests: string[] = [];
    const server = createServer((req, res) => {
      requests.push(req.url ?? '');
      req.resume();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{}');
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const config = {
      environment: 'test',
      release: 'test',
      telemetry: { enabled: true, endpoint: 'http://127.0.0.1:' + address.port },
    } satisfies Pick<BackendConfig, 'environment' | 'release' | 'telemetry'>;
    const telemetry = initializeTelemetry(config, 'api');
    telemetry.tracer.startSpan('foundation').end();
    telemetry.requests.add(1);
    await telemetry.shutdown();
    assert.ok(requests.includes('/v1/traces'));
    assert.ok(requests.includes('/v1/metrics'));
    server.close();
    await once(server, 'close');
    const outage = initializeTelemetry(config, 'api');
    const start = performance.now();
    outage.tracer.startSpan('unavailable').end();
    outage.requests.add(1);
    assert.ok(performance.now() - start < 100);
    await outage.shutdown();
    assert.ok(performance.now() - start < 3000);
  },
);
