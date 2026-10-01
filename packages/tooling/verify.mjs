import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const config = JSON.parse(
  await readFile(new URL('tsconfig.base.json', import.meta.url), 'utf8'),
).compilerOptions;
for (const key of [
  'strict',
  'noUncheckedIndexedAccess',
  'exactOptionalPropertyTypes',
  'noUnusedLocals',
  'noUnusedParameters',
  'isolatedModules',
])
  assert.equal(config[key], true, key);
assert.equal(config.skipLibCheck, false);
if (process.argv.includes('--test')) await import('../../scripts/foundation/boundaries.test.mjs');
if (process.argv.includes('--test'))
  await import('../../scripts/foundation/proxy-network.test.mjs');
console.log('Shared tooling configuration verified');
