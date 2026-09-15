import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { parseEnv } from 'node:util';
export const root = resolve(import.meta.dirname, '../..');
export function assertRuntime() {
  if (process.version !== 'v24.21.0')
    throw new Error('Node 24.21.0 is required; current ' + process.version);
}
export function toolBin(packageName, command, cwd = root) {
  const require = createRequire(resolve(cwd, 'package.json'));
  const manifestPath = require.resolve(packageName + '/package.json');
  const manifest = require(manifestPath);
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.[command];
  if (!bin) throw new Error('Missing tool binary ' + packageName + '/' + command);
  return resolve(dirname(manifestPath), bin);
}
export function spawnCommand(
  command,
  args,
  { cwd = root, env = process.env, stdio = 'inherit' } = {},
) {
  return spawn(command, args, { cwd, env, stdio, windowsHide: true, shell: false });
}
export function completion(child, label = 'command') {
  return new Promise((ok, fail) => {
    const finish = (code, signal) => {
      if (code === 0) ok();
      else fail(new Error(label + ' failed (' + (signal ?? code) + ')'));
    };
    if (child.exitCode !== null || child.signalCode !== null) {
      finish(child.exitCode, child.signalCode);
      return;
    }
    child.once('error', fail);
    child.once('exit', finish);
  });
}
export async function runNode(args, options) {
  await completion(spawnCommand(process.execPath, args, options), 'node ' + args[0]);
}
export async function runTool(pkg, bin, args = [], cwd = root) {
  await runNode([toolBin(pkg, bin, cwd), ...args], { cwd });
}
export async function localEnvironment(profile) {
  if (!['api', 'worker', 'storefront', 'admin', 'test', 'migration'].includes(profile))
    throw new Error('Invalid local environment profile');
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(DARO_|VITE_|NEXT_PUBLIC_)/.test(key)),
  );
  const values = {
    ...inherited,
    ...parseEnv(await readFile(resolve(root, '.local', profile + '.env'), 'utf8')),
  };
  if (['api', 'worker', 'test', 'migration'].includes(profile)) {
    try {
      Object.assign(values, parseEnv(await readFile(resolve(root, '.local/security.env'), 'utf8')));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (process.env.DARO_DOCKER_LOCAL === 'true')
    for (const key of [
      'DARO_DB_URL',
      'DARO_MIGRATION_DB_URL',
      'DARO_TEST_MIGRATION_DB_URL',
      'DARO_S3_ENDPOINT',
    ])
      if (values[key]) {
        const url = new URL(values[key]);
        if (url.hostname === '127.0.0.1') {
          if (key === 'DARO_S3_ENDPOINT') {
            url.hostname = 's3';
            url.port = '3900';
          } else {
            url.hostname = url.pathname === '/daromarket_test' ? 'postgres-test' : 'postgres';
            url.port = '5432';
          }
        }
        values[key] = url.href;
      }
  return values;
}
export function packageManager() {
  const executable = process.env.npm_execpath;
  if (!executable) throw new Error('Run this command through pinned pnpm 12.3.4');
  return executable;
}
export async function runPnpm(args, options) {
  const executable = packageManager();
  await completion(
    spawnCommand(
      executable.endsWith('.cjs') || executable.endsWith('.js') ? process.execPath : executable,
      executable.endsWith('.cjs') || executable.endsWith('.js') ? [executable, ...args] : args,
      options,
    ),
    'pnpm',
  );
}
