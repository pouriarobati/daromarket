import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { installReleaseDependencies } from './local-preview-dependencies.mjs';

async function fixture(t) {
  const root = await mkdtemp(resolve(tmpdir(), 'daro-release-deps-'));
  t.after(async () => {
    assert.ok(resolve(root).startsWith(resolve(tmpdir()) + sep));
    await rm(root, { recursive: true, force: true });
  });
  for (const workspace of [
    '',
    'apps/api',
    'apps/admin',
    'apps/storefront',
    'packages/api-client',
    'packages/api-contracts',
    'packages/tooling',
  ]) {
    await mkdir(resolve(root, workspace), { recursive: true });
    await writeFile(
      resolve(root, workspace, 'package.json'),
      JSON.stringify({
        dependencies: workspace === 'apps/api' ? { 'sanitize-html': '2.18.0' } : {},
      }),
    );
  }
  return root;
}

test('release uses frozen installation and rejects stale or missing direct pins', async (t) => {
  const root = await fixture(t);
  const calls = [];
  const install = (...args) => calls.push(args);
  await assert.rejects(installReleaseDependencies(root, install), /ENOENT/);
  const folder = resolve(root, 'apps/api/node_modules/sanitize-html');
  await mkdir(folder, { recursive: true });
  await writeFile(resolve(folder, 'package.json'), '{"version":"2.17.7"}');
  await assert.rejects(installReleaseDependencies(root, install), /differs from exact pin/);
  await writeFile(resolve(folder, 'package.json'), '{"version":"2.18.0"}');
  await installReleaseDependencies(root, install);
  assert.deepEqual(calls[0].slice(0, 3), [
    'cmd.exe',
    ['/d', '/s', '/c', 'pnpm', 'install', '--frozen-lockfile'],
    root,
  ]);
});

test('release refuses a shared installation before invoking the installer', async (t) => {
  const root = await fixture(t);
  const shared = resolve(root, 'shared');
  await mkdir(shared);
  await symlink(
    shared,
    resolve(root, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  let called = false;
  await assert.rejects(
    installReleaseDependencies(root, () => {
      called = true;
    }),
    /another checkout/,
  );
  assert.equal(called, false);
});
