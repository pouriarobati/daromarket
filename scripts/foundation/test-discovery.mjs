import { readdir, access } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ignored = new Set(['node_modules', 'dist', '.next', '.test-build', '.pnpm-store', '.git']);
export function testOwner(file) {
  if (file === 'scripts/foundation/admin-browser.test.mjs') return 'admin-browser';
  if (/^apps\/api\/src\/test\/integration\/.+\.test\.ts$/.test(file)) return 'integration';
  if (/^apps\/api\/src\/(test\/unit|modules)\/.+\.test\.ts$/.test(file)) return 'apps/api';
  if (/^apps\/(admin|storefront)\/test\/.+\.test\.tsx?$/.test(file))
    return file.split('/').slice(0, 2).join('/');
  if (/^packages\/api-client\/src\/test\/.+\.test\.ts$/.test(file)) return 'packages/api-client';
  if (/^scripts\/foundation\/(boundaries|proxy-network)\.test\.mjs$/.test(file))
    return 'packages/tooling';
  if (/^(scripts\/(foundation|migration)|apps\/api\/scripts)\/.+\.test\.mjs$/.test(file))
    return 'scripts';
  throw new Error('Test has no standard runner: ' + file);
}
export async function discoverTests(root) {
  const tests = [];
  async function visit(folder) {
    for (const entry of await readdir(resolve(root, folder), { withFileTypes: true })) {
      if (ignored.has(entry.name) || entry.isSymbolicLink()) continue;
      const file = folder ? folder + '/' + entry.name : entry.name;
      if (entry.isDirectory()) await visit(file);
      else if (/\.(test|spec)\.(ts|tsx|js|mjs|cjs)$/.test(file))
        tests.push({ file, owner: testOwner(file) });
    }
  }
  for (const folder of ['apps', 'packages', 'scripts']) await visit(folder);
  return tests.sort((a, b) => a.file.localeCompare(b.file));
}
export async function runnerFiles(root, owner) {
  const tests = (await discoverTests(root)).filter((test) => test.owner === owner);
  if (!tests.length) throw new Error('Required test suite is empty: ' + owner);
  const files = tests.map(({ file }) => {
    if (owner === 'scripts' || owner === 'admin-browser') return file;
    const workspace = owner === 'integration' ? 'apps/api' : owner;
    const local = relative(resolve(root, workspace), resolve(root, file)).replaceAll('\\', '/');
    return local.startsWith('src/')
      ? local.replace(/^src\//, 'dist/').replace(/\.ts$/, '.js')
      : '.test-build/' + local.replace(/\.tsx?$/, '.js');
  });
  const cwd = ['scripts', 'admin-browser'].includes(owner)
    ? root
    : resolve(root, owner === 'integration' ? 'apps/api' : owner);
  for (const file of files) await access(resolve(cwd, file));
  return files;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tests = await discoverTests(resolve(import.meta.dirname, '../..'));
  for (const owner of [...new Set(tests.map((test) => test.owner))])
    console.log(owner + ': ' + tests.filter((test) => test.owner === owner).length + ' files');
}
