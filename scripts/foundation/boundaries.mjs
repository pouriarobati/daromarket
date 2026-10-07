import ts from 'typescript';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, relative, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root } from './process.mjs';
import { workspaces } from './workspace.mjs';
const graph = {
  'apps/api': ['packages/api-contracts'],
  'apps/storefront': ['packages/api-client', 'packages/api-contracts'],
  'apps/admin': ['packages/api-client', 'packages/api-contracts'],
  'packages/api-client': ['packages/api-contracts'],
  'packages/api-contracts': [],
  'packages/tooling': [],
};
const names = Object.fromEntries(workspaces.map((w) => ['@daromarket/' + w.split('/')[1], w]));
const ignored = new Set(['node_modules', 'dist', '.next', '.test-build']);
export async function sourceFiles() {
  const files = [];
  async function visit(dir) {
    for (const entry of await readdir(resolve(root, dir), { withFileTypes: true })) {
      if (ignored.has(entry.name)) continue;
      const path = dir + '/' + entry.name;
      if (entry.isDirectory()) await visit(path);
      else if (
        /\.(?:mjs|ts|tsx)$/.test(path) &&
        !/(?:generated|schema.generated)\.ts$/.test(path) &&
        !path.endsWith('next-env.d.ts')
      )
        files.push(path);
    }
  }
  for (const dir of ['apps', 'packages', 'scripts/foundation']) await visit(dir);
  return files;
}
export function inspectSource(file, source, manifest = { dependencies: {}, devDependencies: {} }) {
  const errors = [];
  const owner = workspaces.find((w) => file.startsWith(w + '/'));
  const tooling =
    file.startsWith('scripts/') ||
    file.startsWith('packages/tooling/') ||
    file.includes('/scripts/') ||
    file.endsWith('.config.ts') ||
    file.endsWith('.config.mjs');
  const test = file.includes('/test/');
  const environmentAllowed =
    tooling ||
    test ||
    file.includes('/config/') ||
    file === 'apps/api/src/main.ts' ||
    file === 'apps/api/src/provision.ts' ||
    file === 'apps/api/src/cli.ts';
  const ast = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  function checkImport(spec, typeOnly = false) {
    if (!owner) return;
    if (spec.startsWith('.')) {
      const target = relative(root, resolve(root, dirname(file), spec))
        .split(sep)
        .join('/');
      if (!target.startsWith(owner + '/') && !(tooling && target.startsWith('scripts/foundation/')))
        errors.push('Relative import escapes workspace: ' + spec);
      if (
        file.startsWith('apps/api/src/modules/') &&
        (target.startsWith('apps/api/src/http/') || target.startsWith('apps/api/src/workflows/'))
      )
        errors.push('Domain modules cannot depend on HTTP/workflow coordination');
      return;
    }
    if (spec.startsWith('node:')) {
      if (spec === 'node:process' && !environmentAllowed)
        errors.push('Environment module outside configuration boundary');
      if (
        owner.startsWith('apps/') &&
        owner !== 'apps/api' &&
        !test &&
        !tooling &&
        file !== 'apps/storefront/src/config/server.ts'
      )
        errors.push('UI cannot import Node internals: ' + spec);
      return;
    }
    const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    const target = names[pkg];
    if (
      (file.startsWith('apps/api/src/http/') || file.startsWith('apps/api/src/workflows/')) &&
      !typeOnly &&
      ['pg', 'kysely'].includes(pkg)
    )
      errors.push(
        'HTTP/workflow coordination must call owner application interfaces, not SQL adapters',
      );
    if (
      (owner === 'apps/storefront' || owner === 'apps/admin' || owner === 'packages/api-client') &&
      pkg === '@daromarket/api-contracts' &&
      !typeOnly
    )
      errors.push('UI/transport contract imports must be type-only');
    if (target) {
      if (!graph[owner].includes(target) && !(tooling && target === 'packages/tooling'))
        errors.push('Forbidden workspace dependency: ' + spec);
      if (spec !== pkg) errors.push('Private workspace deep import: ' + spec);
    }
    if (!manifest.dependencies?.[pkg] && !((tooling || test) && manifest.devDependencies?.[pkg]))
      errors.push('Undeclared dependency: ' + pkg);
    if (
      (owner === 'apps/storefront' || owner === 'apps/admin' || owner === 'packages/api-client') &&
      /^(pg|pg-boss|kysely|sharp|@aws-sdk\/|@nestjs\/)/.test(pkg)
    )
      errors.push('UI/transport cannot import backend adapter: ' + spec);
  }
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      checkImport(
        node.moduleSpecifier.text,
        ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly,
      );
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.getText(ast) === 'require')
    ) {
      if (node.arguments.length !== 1 || !ts.isStringLiteral(node.arguments[0])) {
        if (!tooling && file !== 'apps/api/src/cli.ts') errors.push('Nonliteral runtime import');
      } else checkImport(node.arguments[0].text);
    }
    if (
      !environmentAllowed &&
      (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node))
    ) {
      const expression = node.getText(ast);
      if (
        /\bprocess\s*(?:\.\s*env|\[\s*['"]env['"]\s*\])|import\.meta\s*(?:\.\s*env|\[\s*['"]env['"]\s*\])/.test(
          expression,
        )
      )
        errors.push('Environment access outside configuration boundary');
    }
    if (!environmentAllowed && ts.isIdentifier(node) && node.text === 'process') {
      const parent = node.parent;
      if (!(
        ts.isPropertyAccessExpression(parent) &&
        parent.expression === node &&
        ['stdout', 'stderr'].includes(parent.name.text)
      ))
        errors.push('Process alias outside configuration boundary');
    }
    if (!environmentAllowed && ts.isMetaProperty(node))
      errors.push('Import metadata outside configuration boundary');
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return [...new Set(errors)];
}
export function graphCycles(edges) {
  const active = new Set(),
    done = new Set(),
    errors = [];
  function visit(node) {
    if (active.has(node)) {
      errors.push('Dependency cycle: ' + node);
      return;
    }
    if (done.has(node)) return;
    active.add(node);
    for (const next of edges[node] ?? []) visit(next);
    active.delete(node);
    done.add(node);
  }
  for (const node of Object.keys(edges)) visit(node);
  return errors;
}
export async function checkBoundaries() {
  const errors = [],
    manifests = {},
    edges = {};
  for (const workspace of workspaces) {
    const manifest = JSON.parse(
      (await readFile(resolve(root, workspace, 'package.json'), 'utf8')).replace(/^\uFEFF/, ''),
    );
    manifests[workspace] = manifest;
    edges[workspace] = [];
    if (workspace !== 'packages/tooling') {
      const config = JSON.parse(await readFile(resolve(root, workspace, 'tsconfig.json'), 'utf8'));
      if (config.compilerOptions?.paths || config.compilerOptions?.baseUrl)
        errors.push(workspace + ': path aliases cannot bypass package exports');
    }
    for (const [name, version] of Object.entries(manifest.dependencies ?? {})) {
      const target = names[name];
      if (target) {
        edges[workspace].push(target);
        if (!graph[workspace].includes(target) || version !== 'workspace:*')
          errors.push(workspace + ': invalid workspace dependency ' + name);
      } else if (!/^\d+\.\d+\.\d+$/.test(version))
        errors.push(workspace + ': dependency must be exactly pinned ' + name);
    }
    for (const task of ['build', 'lint', 'typecheck', 'test'])
      if (!manifest.scripts?.[task]) errors.push(workspace + ': missing required ' + task);
  }
  errors.push(...graphCycles(edges));
  for (const file of await sourceFiles()) {
    const owner = workspaces.find((w) => file.startsWith(w + '/'));
    errors.push(
      ...inspectSource(file, await readFile(resolve(root, file), 'utf8'), manifests[owner]).map(
        (e) => file + ': ' + e,
      ),
    );
  }
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Workspace graph, import ownership, exact pins and environment boundaries PASS');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await checkBoundaries();
