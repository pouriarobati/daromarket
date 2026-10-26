import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { alertTransition, localTarget, probe } from './local-reliability.mjs';
import { stagingTargets } from './staging-smoke.mjs';
import { kavenegarAlertConfig, sendKavenegarAlert } from './ops-kavenegar-sms.mjs';

const REPORT_DIR = resolve(import.meta.dirname, '../..', '.local', 'monitoring');
const STATE_FILE = resolve(REPORT_DIR, 'ops-alert-state.json');
const ALERT_FILE = resolve(REPORT_DIR, 'alerts.jsonl');
const MAX_PENDING = 200;

function integer(value, fallback, min, max, name) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) throw new Error(name + ' must be an integer');
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error(name + ' out of bounds');
  return n;
}

function origin(raw, name) {
  if (!raw) throw new Error(name + ' is required');
  const url = new URL(raw);
  if (
    url.protocol !== 'https:' ||
    url.origin !== raw ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error(name + ' must be a credential-free HTTPS origin');
  return url.origin;
}

export function monitorTargets(env) {
  const scope = env.DARO_OPS_MONITOR_SCOPE ?? 'local';
  if (scope === 'local') {
    return [
      { name: 'api', url: localTarget('http://127.0.0.1:3100', '/api/v1/health/ready') },
      { name: 'storefront', url: localTarget('http://127.0.0.1:3000', '/') },
      { name: 'admin', url: localTarget('http://127.0.0.1:4173', '/') },
    ];
  }
  let api;
  let publicOrigin;
  let admin;
  if (scope === 'staging') {
    ({ apiOrigin: api, publicOrigin, adminOrigin: admin } = stagingTargets(env));
  } else if (scope === 'production') {
    if (env.DARO_OPS_MONITOR_CONFIRM !== 'production-read-only')
      throw new Error('Explicit production read-only monitor confirmation required');
    api = origin(env.DARO_OPS_API_ORIGIN, 'DARO_OPS_API_ORIGIN');
    publicOrigin = origin(env.DARO_OPS_PUBLIC_ORIGIN, 'DARO_OPS_PUBLIC_ORIGIN');
    admin = origin(env.DARO_OPS_ADMIN_ORIGIN, 'DARO_OPS_ADMIN_ORIGIN');
  } else throw new Error('Invalid monitoring scope');
  if (new Set([api, publicOrigin, admin]).size !== 3)
    throw new Error('Monitored origins must be distinct');
  return [
    { name: 'api', url: new URL(api + '/api/v1/health/ready') },
    { name: 'storefront', url: new URL(publicOrigin + '/') },
    { name: 'admin', url: new URL(admin + '/') },
  ];
}

export function webhookConfig(env) {
  const value = env.DARO_OPS_ALERT_WEBHOOK_URL;
  if (!value) return null;
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    !url.hostname ||
    /^(?:localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|\[::1\])/.test(
      url.hostname,
    )
  )
    throw new Error('Alert webhook must use external HTTPS without embedded credentials');
  const token = env.DARO_OPS_ALERT_WEBHOOK_TOKEN;
  if (token !== undefined && (!token || /[\r\n]/.test(token)))
    throw new Error('Invalid alert webhook token');
  return { url: url.href, token };
}

export function alertDeliveryConfig(env) {
  const channel = env.DARO_OPS_ALERT_CHANNEL ?? 'off';
  if (channel === 'off') return null;
  if (channel === 'kavenegar') return kavenegarAlertConfig(env);
  if (channel === 'webhook') {
    const config = webhookConfig(env);
    if (!config) throw new Error('DARO_OPS_ALERT_WEBHOOK_URL is required');
    return { kind: 'webhook', ...config };
  }
  throw new Error('DARO_OPS_ALERT_CHANNEL must be off, kavenegar or webhook');
}

export function advanceMonitorState(previous = { failures: 0 }, success) {
  const transition = alertTransition(previous.failures ?? 0, success);
  return { failures: Math.min(transition.failures, 100000), event: transition.event };
}

function emptyState() {
  return { version: 1, targets: {}, pending: [] };
}

async function readState(path = STATE_FILE) {
  try {
    const value = JSON.parse(await readFile(path, 'utf8'));
    if (
      value.version !== 1 ||
      !value.targets ||
      typeof value.targets !== 'object' ||
      Array.isArray(value.targets) ||
      !Array.isArray(value.pending) ||
      value.pending.length > MAX_PENDING
    )
      throw new Error('Unsupported monitor state');
    return value;
  } catch (error) {
    if (error?.code === 'ENOENT') return emptyState();
    throw error;
  }
}

async function saveState(state, path = STATE_FILE) {
  const tmp = path + '.' + randomUUID() + '.tmp';
  await writeFile(tmp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  await rename(tmp, path);
}

export async function sendAlert(config, event, fetchImpl = fetch) {
  if (config.kind === 'kavenegar') return sendKavenegarAlert(config, event, fetchImpl);
  const headers = { 'content-type': 'application/json' };
  if (config.token) headers.authorization = 'Bearer ' + config.token;
  try {
    const response = await fetchImpl(config.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ source: 'daromarket', schemaVersion: 1, ...event }),
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    await response.body?.cancel();
    return response.status >= 200 && response.status < 300;
  } catch {
    return false;
  }
}

export async function monitorOnce(env = process.env, options = {}) {
  const targets = monitorTargets(env);
  const config = alertDeliveryConfig(env);
  const stateFile = options.stateFile ?? STATE_FILE;
  const alertFile = options.alertFile ?? ALERT_FILE;
  const probeImpl = options.probeImpl ?? probe;
  const sendImpl = options.sendImpl ?? sendAlert;
  await mkdir(resolve(stateFile, '..'), { recursive: true });
  const lockPath = stateFile + '.lock';
  const lock = await open(lockPath, 'wx');
  try {
    const state = await readState(stateFile);
    const current = await Promise.all(
      targets.map(async ({ name, url }) => ({ name, ...(await probeImpl(url)) })),
    );
    const events = [];
    const scope = env.DARO_OPS_MONITOR_SCOPE ?? 'local';
    for (const item of current) {
      const key = scope + ':' + item.name;
      const next = advanceMonitorState(state.targets[key], item.ok);
      state.targets[key] = { failures: next.failures };
      if (next.event) {
        const event = {
          id: randomUUID(),
          timestamp: new Date().toISOString(),
          scope,
          component: item.name,
          event: next.event,
          severity: next.event === 'down' ? 'critical' : 'info',
          status: item.status,
          durationMs: item.durationMs,
        };
        events.push(event);
        if (config && (config.kind !== 'kavenegar' || event.severity === 'critical')) {
          if (state.pending.length >= MAX_PENDING)
            throw new Error('Alert delivery backlog full: operator intervention required');
          state.pending.push(event);
        }
      }
    }
    await saveState(state, stateFile);
    for (const event of events) await appendFile(alertFile, JSON.stringify(event) + '\n');
    if (config) {
      const remaining = [];
      const today = new Date().toISOString().slice(0, 10);
      if (config.kind === 'kavenegar' && state.smsDaily?.date !== today)
        state.smsDaily = { date: today, attempts: 0 };
      for (const event of state.pending) {
        if (config.kind === 'kavenegar') {
          // A pending webhook recovery must never become a paid SMS.
          if (
            event.scope !== 'production' ||
            event.event !== 'down' ||
            event.severity !== 'critical'
          ) {
            continue;
          }
          // Persist the first attempt before sending. If the provider accepted
          // a POST but the response was lost, never silently send it twice.
          if (event.smsAttemptedAt) {
            remaining.push(event);
            continue;
          }
          event.smsAttemptedAt = new Date().toISOString();
          if (state.smsDaily.attempts + config.recipients.length > config.dailyCap) {
            event.smsDeliveryIssue = 'daily-cap-manual-review';
          } else {
            state.smsDaily.attempts += config.recipients.length;
            await saveState(state, stateFile);
            if (await sendImpl(config, event)) {
              continue;
            }
            event.smsDeliveryIssue = 'unconfirmed-manual-review';
          }
          await appendFile(
            alertFile,
            JSON.stringify({
              id: event.id,
              timestamp: new Date().toISOString(),
              event: 'sms_delivery_needs_review',
              component: event.component,
              scope,
              reason: event.smsDeliveryIssue,
            }) + '\n',
          );
          remaining.push(event);
          continue;
        }
        if (!(await sendImpl(config, event))) remaining.push(event);
      }
      state.pending = remaining;
      await saveState(state, stateFile);
    }
    return { current, events, pendingDeliveries: state.pending.length };
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}

async function main() {
  const samples = integer(process.env.DARO_OPS_MONITOR_SAMPLES, 6, 1, 1440, 'samples');
  const interval = integer(
    process.env.DARO_OPS_MONITOR_INTERVAL_MS,
    10000,
    1000,
    300000,
    'interval',
  );
  let pending = 0;
  for (let i = 0; i < samples; i++) {
    const result = await monitorOnce();
    pending = result.pendingDeliveries;
    process.stdout.write(
      '[ops-monitor] ' +
        result.current.map((x) => x.name + ':' + x.status).join(' ') +
        ' alerts=' +
        result.events.length +
        ' pending=' +
        pending +
        '\n',
    );
    if (i + 1 < samples) await new Promise((r) => setTimeout(r, interval));
  }
  if (pending) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main().catch((error) => {
    process.stderr.write((error instanceof Error ? error.message : 'Monitoring failed') + '\n');
    process.exitCode = 1;
  });
