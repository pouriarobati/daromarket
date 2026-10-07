import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { completion, spawnCommand } from './process.mjs';
import { inspectSource, graphCycles, checkBoundaries } from './boundaries.mjs';
await test('actual workspace/import graph passes', checkBoundaries);
await test(
  'supervisor reports a child that exited before monitoring was attached',
  { timeout: 3000 },
  async () => {
    for (const code of [0, 7]) {
      const child = spawnCommand(process.execPath, ['-e', 'process.exit(' + code + ')'], {
        stdio: 'ignore',
      });
      await once(child, 'close');
      if (code === 0) await completion(child);
      else await assert.rejects(completion(child), /failed \(7\)/);
    }
  },
);
await test('UI persistence, relative escapes, deep exports, dynamic bypasses and env reads fail', () => {
  const manifest = { dependencies: { pg: '8.23.0', '@daromarket/api-client': 'workspace:*' } };
  for (const source of [
    "import pg from 'pg'",
    "export * from '../../api/src/main.js'",
    "import x from '@daromarket/api-client/private'",
    'const x = import(name)',
    'const x = process.env.DARO_DB_URL',
    "const x = process['env']",
    'const x = import.meta.env',
  ])
    assert.ok(inspectSource('apps/admin/src/example.ts', source, manifest).length, source);
  assert.deepEqual(
    inspectSource(
      'apps/admin/src/example.ts',
      "import {createApiClient} from '@daromarket/api-client'",
      manifest,
    ),
    [],
  );
  assert.deepEqual(
    inspectSource('apps/admin/src/config/browser.ts', 'const x = import.meta.env', manifest),
    [],
  );
  for (const source of [
    'const {env}=process',
    'const alias=process',
    "import {env} from 'node:process'",
    'const meta=import.meta',
  ])
    assert.ok(inspectSource('apps/api/src/example.ts', source, {}).length, source);
  assert.ok(
    inspectSource(
      'apps/admin/src/example.ts',
      "import {document} from '@daromarket/api-contracts'",
      { dependencies: { '@daromarket/api-contracts': 'workspace:*' } },
    ).length,
  );
});
await test('API domain modules cannot depend on HTTP or workflow coordination', () => {
  assert.ok(
    inspectSource(
      'apps/api/src/modules/catalog/example.ts',
      "import {x} from '../../http/example.js'",
      {},
    ).some((error) => error.includes('Domain modules cannot depend')),
  );
  assert.ok(
    inspectSource(
      'apps/api/src/modules/catalog/example.ts',
      "import {x} from '../../workflows/example.js'",
      {},
    ).some((error) => error.includes('Domain modules cannot depend')),
  );
  assert.deepEqual(
    inspectSource(
      'apps/api/src/modules/catalog/example.ts',
      "import {DomainError} from '../../foundation/domain-error.js'",
      {},
    ),
    [],
  );
});

await test('cycles cannot hide behind legal package names', () => {
  assert.equal(graphCycles({ a: ['b'], b: ['a'] }).length, 1);
  assert.deepEqual(graphCycles({ a: ['b'], b: [] }), []);
});
