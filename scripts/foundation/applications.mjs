import { setTimeout as delay } from 'node:timers/promises';
import { root, runNode, spawnCommand, localEnvironment, completion } from './process.mjs';
export async function launchApplications(options = {}) {
  const children = [];
  try {
    for (const name of ['api', 'worker', 'storefront', 'admin'])
      children.push(await launch(name, options));
    return { children, close: () => closeChildren(children) };
  } catch (error) {
    await closeChildren(children);
    throw error;
  }
}
export async function waitReady(url, children, timeout = 45000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (children.some((child) => child.exitCode !== null || child.signalCode !== null))
      throw new Error('Required application exited before readiness');
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {
      /* Readiness polling is bounded by the deadline. */
    }
    await delay(250);
  }
  throw new Error('Application readiness timeout: ' + url);
}
export async function closeChildren(children) {
  await Promise.all(
    children.map(async (child) => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const stopped = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      const force = setTimeout(() => child.kill('SIGKILL'), 9000);
      force.unref();
      await stopped;
      clearTimeout(force);
    }),
  );
}
async function launch(name, options = {}) {
  const testRuntime = options.test && ['api', 'worker'].includes(name);
  const env = await localEnvironment(testRuntime ? 'test' : name);
  if (options.test && name === 'storefront') env.DARO_ENV = 'test';
  if (testRuntime) {
    env.DARO_TRUST_PROXY_CIDRS = '127.0.0.1/32,::1/128';
    delete env.DARO_MIGRATION_DB_URL;
    delete env.DARO_TEST_MIGRATION_DB_URL;
  }
  let args,
    cwd = root;
  if (name === 'api' || name === 'worker') args = ['apps/api/dist/main.js', name];
  else if (name === 'storefront') {
    args = ['scripts/foundation/serve-storefront.mjs'];
    env.NODE_ENV = 'production';
    env.HOSTNAME = '127.0.0.1';
    env.PORT = '3000';
  } else if (name === 'admin') {
    args = ['scripts/foundation/serve-admin.mjs'];
    env.DARO_ADMIN_PORT = '4173';
    env.DARO_API_ORIGIN = 'http://127.0.0.1:3100';
  } else throw new Error('Unknown application');
  const child = spawnCommand(process.execPath, args, { cwd, env });
  await new Promise((ok, fail) => {
    child.once('spawn', ok);
    child.once('error', fail);
  });
  return child;
}
export async function startApplications(task) {
  if (task === 'dev') await runNode(['scripts/foundation/run.mjs', 'build']);
  const children =
    task === 'dev' ? (await launchApplications()).children : [await launch(task.slice(6))];
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    await closeChildren(children);
  };
  process.once('SIGINT', () => {
    void close();
  });
  process.once('SIGTERM', () => {
    void close();
  });
  try {
    await Promise.race(children.map((child) => completion(child, 'required application')));
    if (!closing) throw new Error('A required application stopped');
  } finally {
    await close();
  }
}
