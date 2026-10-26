import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  advanceMonitorState,
  alertDeliveryConfig,
  monitorOnce,
  monitorTargets,
  sendAlert,
  webhookConfig,
} from './ops-alerts.mjs';

test('external monitoring requires an explicit, valid scope', () => {
  assert.equal(monitorTargets({}).length, 3);
  assert.throws(() => monitorTargets({ DARO_OPS_MONITOR_SCOPE: 'production' }), /confirmation/);
  assert.throws(() => monitorTargets({ DARO_OPS_MONITOR_SCOPE: 'unexpected' }), /scope/);
  const targets = monitorTargets({
    DARO_OPS_MONITOR_SCOPE: 'production',
    DARO_OPS_MONITOR_CONFIRM: 'production-read-only',
    DARO_OPS_API_ORIGIN: 'https://api.example.org',
    DARO_OPS_PUBLIC_ORIGIN: 'https://www.example.org',
    DARO_OPS_ADMIN_ORIGIN: 'https://admin.example.org',
  });
  assert.equal(targets[0].url.pathname, '/api/v1/health/ready');
});

test('webhook is opt-in, HTTPS only and never accepts inline credentials', () => {
  assert.equal(webhookConfig({}), null);
  assert.throws(
    () => webhookConfig({ DARO_OPS_ALERT_WEBHOOK_URL: 'http://localhost/hook' }),
    /HTTPS/,
  );
  assert.throws(
    () => webhookConfig({ DARO_OPS_ALERT_WEBHOOK_URL: 'https://127.0.0.1/hook' }),
    /HTTPS/,
  );
  assert.throws(
    () => webhookConfig({ DARO_OPS_ALERT_WEBHOOK_URL: 'https://a:b@hooks.example.org/' }),
    /HTTPS/,
  );
  assert.equal(
    webhookConfig({ DARO_OPS_ALERT_WEBHOOK_URL: 'https://hooks.example.org/hook' }).url,
    'https://hooks.example.org/hook',
  );
});

test('outbound delivery stays disabled unless a channel is explicitly selected', () => {
  assert.equal(
    alertDeliveryConfig({ DARO_OPS_ALERT_WEBHOOK_URL: 'https://hooks.example.org/receive' }),
    null,
  );
  assert.equal(alertDeliveryConfig({ DARO_OPS_ALERT_CHANNEL: 'off' }), null);
  assert.throws(() => alertDeliveryConfig({ DARO_OPS_ALERT_CHANNEL: 'telegram' }), /CHANNEL/);
});

test('alerts fire once on the second failure and once on recovery', () => {
  const first = advanceMonitorState(undefined, false);
  assert.equal(first.event, null);
  const second = advanceMonitorState(first, false);
  assert.equal(second.event, 'down');
  assert.equal(advanceMonitorState(second, false).event, null);
  assert.equal(advanceMonitorState(second, true).event, 'recovered');
});

test('outbound alert sends only bounded JSON and never follows redirects', async () => {
  const event = {
    id: 'evt-1',
    scope: 'local',
    component: 'api',
    event: 'down',
    severity: 'critical',
  };
  const config = { url: 'https://hooks.example.org/receive', token: 'example-token' };
  let calls = 0;
  const sent = await sendAlert(config, event, async (url, options) => {
    calls += 1;
    assert.equal(url, config.url);
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.authorization, 'Bearer example-token');
    assert.equal(JSON.parse(options.body).id, 'evt-1');
    return new Response(null, { status: 204 });
  });
  assert.equal(sent, true);
  assert.equal(calls, 1);
  assert.equal(
    await sendAlert(config, event, async () => new Response(null, { status: 302 })),
    false,
  );
});

test('monitor persists state and retries a failed webhook without losing alerts', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'daro-alert-test-'));
  const stateFile = join(dir, 'state.json');
  const alertFile = join(dir, 'events.jsonl');
  const env = {
    DARO_OPS_ALERT_CHANNEL: 'webhook',
    DARO_OPS_ALERT_WEBHOOK_URL: 'https://hooks.example.org/receive',
  };
  let apiOk = false;
  let deliver = false;
  const delivered = [];
  const options = {
    stateFile,
    alertFile,
    probeImpl: async (url) => ({
      ok: url.port === '3100' ? apiOk : true,
      status: url.port === '3100' && !apiOk ? 503 : 200,
      durationMs: 2,
    }),
    sendImpl: async (_config, event) => {
      if (!deliver) return false;
      delivered.push(event.event);
      return true;
    },
  };
  try {
    assert.equal((await monitorOnce(env, options)).events.length, 0);
    const down = await monitorOnce(env, options);
    assert.equal(down.events[0].event, 'down');
    assert.equal(down.pendingDeliveries, 1);
    apiOk = true;
    deliver = true;
    const recovered = await monitorOnce(env, options);
    assert.equal(recovered.events[0].event, 'recovered');
    assert.equal(recovered.pendingDeliveries, 0);
    assert.deepEqual(delivered, ['down', 'recovered']);
    assert.equal((await readFile(alertFile, 'utf8')).trim().split('\n').length, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
