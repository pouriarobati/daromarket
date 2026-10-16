/**
 * Local-only preview supervisor. Not an ingress or a production deployment.
 * This process owns every child it starts, so an authorized cutover can retire
 * one complete preview instance without touching Docker or unrelated tasks.
 */
import { spawn } from 'node:child_process';
import { open, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { assertRuntime, localEnvironment, root } from './process.mjs';
import { protectedLocalEnvironment } from './local-preview-policy.mjs';

assertRuntime();
const stage = process.argv[2] === '--stage';
if (!stage && process.argv[2] !== '--live') throw new Error('Use --stage or --live');
if (process.platform !== 'win32')
  throw new Error('This local preview supervisor is currently Windows-only');

const ports = stage
  ? { api: 3310, worker: 3311, storefront: 3300, next: 3302, admin: 14174 }
  : { api: 3100, worker: 3101, storefront: 3000, next: 3002, admin: 4173 };
const origin = 'http://localhost:' + ports.storefront;
const api = 'http://127.0.0.1:' + ports.api;
const folder = resolve(root, '.local', 'runtime-logs');
await mkdir(folder, { recursive: true });
const children = [];
const files = [];
let stopping = false;

async function healthy(url, child, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error('Local preview child exited before readiness: ' + url);
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        signal: AbortSignal.timeout(1500),
      });
      await response.body?.cancel();
      if (response.ok) return;
    } catch {
      // Retry bounded connection failures while the local service starts.
    }
    await delay(350);
  }
  throw new Error('Local preview readiness timeout: ' + url);
}

async function start(name, args, checkUrl, extra = {}) {
  const log = await open(
    resolve(folder, 'preview-' + (stage ? 'stage-' : 'live-') + name + '.log'),
    'a',
  );
  files.push(log);
  const profile = await localEnvironment(name);
  const environment = protectedLocalEnvironment(profile, extra, origin, api);
  const child = spawn(process.execPath, args, {
    cwd: root,
    env: environment,
    stdio: ['ignore', log.fd, log.fd],
    windowsHide: true,
    shell: false,
  });
  children.push(child);
  await new Promise((ok, fail) => {
    child.once('spawn', ok);
    child.once('error', fail);
  });
  await healthy(checkUrl, child);
  console.log('PREVIEW_READY ' + name + ' ' + checkUrl);
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  // The release controller terminates the entire Windows process tree;
  // this handler also gives normal foreground development a graceful path.
  for (const child of [...children].reverse())
    if (child.exitCode === null && !child.killed) child.kill('SIGTERM');
  await delay(350);
  await Promise.allSettled(files.map((file) => file.close()));
}

process.once('SIGTERM', () => void shutdown().then(() => process.exit(0)));
process.once('SIGINT', () => void shutdown().then(() => process.exit(0)));
try {
  await start('api', ['apps/api/dist/main.js', 'api'], api + '/api/v1/health/ready', {
    DARO_API_PORT: String(ports.api),
    DARO_WORKER_PORT: String(ports.worker),
  });
  if (!stage)
    await start(
      'worker',
      ['apps/api/dist/main.js', 'worker'],
      'http://127.0.0.1:' + ports.worker + '/health/ready',
      { DARO_API_PORT: String(ports.api), DARO_WORKER_PORT: String(ports.worker) },
    );
  await start(
    'storefront',
    ['scripts/foundation/serve-storefront.mjs'],
    'http://127.0.0.1:' + ports.storefront + '/foundation',
    {
      NODE_ENV: 'production',
      HOSTNAME: '127.0.0.1',
      PORT: String(ports.storefront),
      DARO_STOREFRONT_INTERNAL_PORT: String(ports.next),
    },
  );
  await start(
    'admin',
    ['scripts/foundation/serve-admin.mjs'],
    'http://127.0.0.1:' + ports.admin + '/',
    {
      DARO_ADMIN_PORT: String(ports.admin),
    },
  );
  console.log('PREVIEW_ALL_READY ' + (stage ? 'stage' : 'live'));
  await new Promise((_, reject) => {
    for (const child of children)
      child.once('exit', (code) => {
        if (!stopping) reject(new Error('Local preview child unexpectedly stopped: ' + code));
      });
  });
} catch (error) {
  console.error('PREVIEW_FAILED: ' + error.message);
  await shutdown();
  process.exitCode = 1;
}
