import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { monitorOnce } from './ops-alerts.mjs';
import {
  kavenegarAlertConfig,
  kavenegarAlertText,
  sendKavenegarAlert,
} from './ops-kavenegar-sms.mjs';

const production = {
  DARO_OPS_MONITOR_SCOPE: 'production',
  DARO_OPS_KAVENEGAR_API_KEY: 'safe-api-key-example',
  DARO_OPS_ALERT_SMS_RECIPIENTS: '09123456789',
};
const critical = {
  scope: 'production',
  component: 'api',
  event: 'down',
  severity: 'critical',
  status: 503,
  timestamp: '2026-10-26T12:23:00.000Z',
};

test('SMS is opt-in, production only, private, and capped', () => {
  assert.throws(
    () => kavenegarAlertConfig({ ...production, DARO_OPS_MONITOR_SCOPE: 'local' }),
    /production/,
  );
  assert.throws(
    () => kavenegarAlertConfig({ ...production, DARO_OPS_ALERT_SMS_RECIPIENTS: '092' }),
    /RECIPIENTS/,
  );
  assert.throws(
    () =>
      kavenegarAlertConfig({
        ...production,
        DARO_OPS_ALERT_SMS_RECIPIENTS: '09123456789,09123456789',
      }),
    /RECIPIENTS/,
  );
  assert.throws(
    () => kavenegarAlertConfig({ ...production, DARO_OPS_ALERT_SMS_DAILY_CAP: '51' }),
    /CAP/,
  );
  assert.equal(kavenegarAlertConfig(production).dailyCap, 10);
});

test('SMS content excludes PII and cannot be used for recovered events', () => {
  assert.equal(
    kavenegarAlertText(critical),
    'DaroMarket PROD: api DOWN (HTTP 503). 2026-10-26T12:23 UTC',
  );
  assert.throws(() => kavenegarAlertText({ ...critical, event: 'recovered' }), /critical/);
  assert.throws(() => kavenegarAlertText({ ...critical, scope: 'local' }), /critical/);
});

test('provider request uses POST, no redirects and API response acceptance', async () => {
  const config = kavenegarAlertConfig(production);
  const ok = await sendKavenegarAlert(config, critical, async (url, options) => {
    assert.equal(url, 'https://api.kavenegar.com/v1/safe-api-key-example/sms/send.json');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(options.body.get('receptor'), '09123456789');
    assert.equal(options.body.get('message'), kavenegarAlertText(critical));
    return Response.json({ return: { status: 200 }, entries: [{ messageid: 123 }] });
  });
  assert.equal(ok, true);
  assert.equal(
    await sendKavenegarAlert(config, critical, async () =>
      Response.json({ return: { status: 418 } }, { status: 200 }),
    ),
    false,
  );
  assert.equal(
    await sendKavenegarAlert(config, critical, async () => {
      throw new Error('network timeout');
    }),
    false,
  );
});

test('uncertain SMS response is sent once, retained for manual review, and recovery is log-only', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'daro-sms-alert-'));
  const stateFile = join(dir, 'state.json');
  const alertFile = join(dir, 'events.jsonl');
  const env = {
    ...production,
    DARO_OPS_ALERT_CHANNEL: 'kavenegar',
    DARO_OPS_MONITOR_CONFIRM: 'production-read-only',
    DARO_OPS_API_ORIGIN: 'https://api.example.org',
    DARO_OPS_PUBLIC_ORIGIN: 'https://www.example.org',
    DARO_OPS_ADMIN_ORIGIN: 'https://admin.example.org',
  };
  let apiDown = true;
  let sends = 0;
  const options = {
    stateFile,
    alertFile,
    probeImpl: async (url) => ({
      ok: url.hostname !== 'api.example.org' || !apiDown,
      status: url.hostname === 'api.example.org' && apiDown ? 503 : 200,
      durationMs: 3,
    }),
    sendImpl: async () => {
      sends += 1;
      return false;
    },
  };
  try {
    assert.equal((await monitorOnce(env, options)).events.length, 0);
    const alert = await monitorOnce(env, options);
    assert.equal(alert.events[0].event, 'down');
    assert.equal(alert.pendingDeliveries, 1);
    await monitorOnce(env, options);
    assert.equal(sends, 1);
    apiDown = false;
    const recovered = await monitorOnce(env, options);
    assert.equal(recovered.events[0].event, 'recovered');
    assert.equal(sends, 1);
    const state = JSON.parse(await readFile(stateFile, 'utf8'));
    assert.equal(state.smsDaily.attempts, 1);
    assert.equal(state.pending[0].smsDeliveryIssue, 'unconfirmed-manual-review');
    assert.ok(state.pending[0].smsAttemptedAt);
    assert.match(await readFile(alertFile, 'utf8'), /sms_delivery_needs_review/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('daily cap counts recipients and prevents further provider calls', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'daro-sms-cap-'));
  const env = {
    ...production,
    DARO_OPS_ALERT_CHANNEL: 'kavenegar',
    DARO_OPS_ALERT_SMS_DAILY_CAP: '1',
    DARO_OPS_MONITOR_CONFIRM: 'production-read-only',
    DARO_OPS_API_ORIGIN: 'https://api.example.org',
    DARO_OPS_PUBLIC_ORIGIN: 'https://www.example.org',
    DARO_OPS_ADMIN_ORIGIN: 'https://admin.example.org',
  };
  let sends = 0;
  const options = {
    stateFile: join(dir, 'state.json'),
    alertFile: join(dir, 'events.jsonl'),
    probeImpl: async () => ({ ok: false, status: 503, durationMs: 3 }),
    sendImpl: async () => {
      sends += 1;
      return true;
    },
  };
  try {
    await monitorOnce(env, options);
    const result = await monitorOnce(env, options);
    assert.equal(result.events.length, 3);
    assert.equal(sends, 1);
    assert.equal(result.pendingDeliveries, 2);
    const state = JSON.parse(await readFile(options.stateFile, 'utf8'));
    assert.equal(state.smsDaily.attempts, 1);
    assert.ok(state.pending.every((event) => event.smsDeliveryIssue === 'daily-cap-manual-review'));
    await monitorOnce(env, options);
    assert.equal(sends, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
