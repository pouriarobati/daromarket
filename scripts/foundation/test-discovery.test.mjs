import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { testOwner, discoverTests, runnerFiles } from './test-discovery.mjs';

test('payment adapters and integration tests have distinct standard owners', () => {
  for (const provider of ['zibal', 'digipay'])
    assert.equal(testOwner(`apps/api/src/modules/payment/${provider}.test.ts`), 'apps/api');
  assert.equal(testOwner('apps/api/src/test/integration/payment.test.ts'), 'integration');
  assert.equal(testOwner('scripts/migration/new-import.test.mjs'), 'scripts');
  assert.throws(() => testOwner('apps/admin/src/unregistered.test.ts'), /no standard runner/);
});
test('discovery is recursive, ignores generated files, rejects orphan tests and empty suites', async () => {
  const root = await mkdtemp(join(tmpdir(), 'daro-discovery-'));
  try {
    for (const folder of [
      'apps/api/src/modules/payment',
      'apps/api/dist/modules/payment',
      'packages',
      'scripts',
    ])
      await mkdir(join(root, folder), { recursive: true });
    await writeFile(join(root, 'apps/api/src/modules/payment/zibal.test.ts'), '');
    await writeFile(join(root, 'apps/api/dist/stale.test.js'), '');
    await assert.rejects(runnerFiles(root, 'apps/api'), /ENOENT/);
    await writeFile(join(root, 'apps/api/dist/modules/payment/zibal.test.js'), '');
    assert.deepEqual(await runnerFiles(root, 'apps/api'), ['dist/modules/payment/zibal.test.js']);
    await assert.rejects(runnerFiles(root, 'apps/admin'), /suite is empty/);
    await writeFile(join(root, 'scripts/orphan.test.mjs'), '');
    await assert.rejects(discoverTests(root), /no standard runner/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test('Node test runner propagates assertion failure exits', async () => {
  const root = await mkdtemp(join(tmpdir(), 'daro-runner-'));
  try {
    const file = join(root, 'failure.test.mjs');
    await writeFile(
      file,
      "import test from 'node:test'; test('intentional failure', () => { throw new Error('fixture'); });",
    );
    for (const target of [file]) {
      const child = spawnSync(process.execPath, ['--test', target], {
        encoding: 'utf8',
        windowsHide: true,
        env: Object.fromEntries(
          Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'),
        ),
      });
      assert.equal(child.error, undefined);
      assert.notEqual(child.status, 0);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
