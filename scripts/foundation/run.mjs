import { resolve, relative, isAbsolute } from 'node:path';
import { rm } from 'node:fs/promises';
import { root, assertRuntime, runNode, runTool, runPnpm, localEnvironment } from './process.mjs';
import { workspaces, runWorkspace } from './workspace.mjs';
import { discoverTests, runnerFiles } from './test-discovery.mjs';
async function shared() {
  for (const workspace of workspaces.filter((x) => x.startsWith('packages/')))
    await runWorkspace(workspace, 'build');
}
async function localEnvironmentWith(profile, prefix) {
  const environment = await localEnvironment(profile);
  for (const [key, value] of Object.entries(process.env))
    if (key.startsWith(prefix) && value !== undefined) environment[key] = value;
  return environment;
}
async function main() {
  assertRuntime();
  const task = process.argv[2];
  if (
    task === 'provision:references' ||
    task === 'provision:staff' ||
    task === 'provision:disable-staff'
  ) {
    await shared();
    await runWorkspace('apps/api', 'build');
    await runNode(['apps/api/dist/provision.js', task.slice(10), ...process.argv.slice(3)], {
      env: await localEnvironment('api'),
    });
    return;
  }
  if (task === 'contracts:generate' || task === 'contracts:check') {
    await runNode(['scripts/generate.mjs', ...(task.endsWith('check') ? ['--check'] : [])], {
      cwd: resolve(root, 'packages/api-contracts'),
    });
    return;
  }
  if (task === 'build') {
    for (const workspace of workspaces) await runWorkspace(workspace, 'build');
    return;
  }
  if (task === 'typecheck' || task === 'test') {
    if (task === 'test') await discoverTests(root);
    await shared();
    for (const workspace of workspaces) await runWorkspace(workspace, task);
    if (task === 'test') await runNode(['--test', ...(await runnerFiles(root, 'scripts'))]);
    return;
  }
  if (task === 'lint') {
    await shared();
    await runNode(['scripts/foundation/boundaries.mjs']);
    await runTool('eslint', 'eslint', ['apps', 'packages']);
    const { sourceFiles } = await import('./boundaries.mjs');
    for (const file of await sourceFiles())
      if (file.endsWith('.mjs')) await runNode(['--check', file]);
    return;
  }
  if (task === 'format' || task === 'format:check') {
    await runTool('prettier', 'prettier', [
      task === 'format' ? '--write' : '--check',
      'apps',
      'packages',
      'scripts/foundation',
      'infrastructure',
      'package.json',
      'pnpm-workspace.yaml',
      'eslint.config.mjs',
      '.prettierrc.json',
      '.github/workflows/ci.yml',
    ]);
    return;
  }
  if (task === 'env:init' || task?.startsWith('infra:')) {
    const { infrastructure } = await import('./infrastructure.mjs');
    await infrastructure(task);
    if (task === 'env:init') await runNode(['scripts/foundation/phase05-configure.mjs']);
    return;
  }
  if (task?.startsWith('db:')) {
    await shared();
    await runWorkspace('apps/api', 'build');
    await runNode(['apps/api/dist/cli.js', task], { env: await localEnvironment('migration') });
    return;
  }
  if (task === 'performance:discovery') {
    await shared();
    await runWorkspace('apps/api', 'build');
    await runNode(['scripts/foundation/discovery-performance.mjs'], {
      env: await localEnvironmentWith('test', 'DARO_PERF_'),
    });
    return;
  }
  if (task === 'performance:rum-gate') {
    await shared();
    await runWorkspace('apps/api', 'build');
    await runNode(['scripts/foundation/rum-release-gate.mjs'], {
      env: await localEnvironmentWith('api', 'DARO_RUM_GATE_'),
    });
    return;
  }
  if (task === 'retention:preview' || task === 'retention:cleanup') {
    await shared();
    await runWorkspace('apps/api', 'build');
    const env = await localEnvironmentWith('api', 'DARO_RETENTION_');
    await runNode(
      [
        'scripts/foundation/retention-cleanup.mjs',
        ...(task === 'retention:cleanup' ? ['--execute'] : []),
      ],
      { env },
    );
    return;
  }
  if (task === 'test:integration') {
    await shared();
    await runWorkspace('apps/api', 'build');
    // Integration files share one hardened local test database and intentionally exercise
    // privilege boundaries. Run files serially so fixture cleanup and privilege tests cannot race.
    await runNode(
      [
        '--test',
        '--test-concurrency=1',
        ...(await runnerFiles(root, 'integration')).map((file) => 'apps/api/' + file),
      ],
      {
        env: await localEnvironment('test'),
      },
    );
    await runNode(['scripts/foundation/validate-migrations.mjs'], {
      env: await localEnvironment('test'),
    });
    return;
  }
  if (task === 'test:admin:browser') {
    await shared();
    await runNode(['--test', ...(await runnerFiles(root, 'admin-browser'))]);
    return;
  }
  if (task === 'test:ux:audit') {
    await runNode(['scripts/foundation/test-ui-ux-audit.mjs']);
    return;
  }
  if (task === 'test:e2e') {
    await runNode(['scripts/foundation/e2e.mjs', ...process.argv.slice(3)]);
    return;
  }
  if (task === 'catalog:enrich-presentation') {
    await runNode(
      ['apps/api/scripts/product-presentation-enrichment.mjs', ...process.argv.slice(3)],
      { env: await localEnvironment('api') },
    );
    return;
  }
  if (task === 'media:normalize:preview' || task === 'media:normalize:apply') {
    await shared();
    await runWorkspace('apps/api', 'build');
    await runNode(
      [
        'apps/api/scripts/product-media-normalization.mjs',
        ...(task === 'media:normalize:apply' ? ['--apply'] : []),
        ...process.argv.slice(3),
      ],
      { env: await localEnvironment('api') },
    );
    return;
  }
  if (task === 'accessibility:check') {
    const browserArgs = process.argv
      .slice(3)
      .filter((arg) => arg === '--' || arg.startsWith('--channel='))
      .filter((arg) => arg !== '--');
    await runNode(['scripts/foundation/test-storefront-ui.mjs', ...browserArgs]);
    return;
  }
  if (task === 'dev' || task?.startsWith('start:')) {
    const { startApplications } = await import('./applications.mjs');
    await startApplications(task);
    return;
  }
  if (task === 'audit') {
    await runPnpm(['audit', '--audit-level=low']);
    return;
  }
  if (task === 'staging:smoke') {
    await runNode(['scripts/foundation/staging-smoke.mjs'], { env: process.env });
    return;
  }
  if (task === 'recovery:rehearsal') {
    await runNode(['scripts/foundation/recovery-rehearsal.mjs']);
    return;
  }
  if (task === 'launch:preflight') {
    const args = process.argv.slice(3);
    await runNode([
      'scripts/foundation/launch-preflight.mjs',
      ...args.filter((arg) => arg !== '--environment' && arg !== '--'),
    ]);
    if (args.includes('--environment')) {
      await shared();
      await runWorkspace('apps/api', 'build');
      await runNode(['scripts/foundation/launch-environment-preflight.mjs'], {
        env: process.env,
      });
    }
    return;
  }
  if (task === 'clean') {
    const targets = workspaces.flatMap((workspace) =>
      ['dist', '.next', '.test-build', 'tsconfig.tsbuildinfo'].map((output) =>
        resolve(root, workspace, output),
      ),
    );
    targets.push(resolve(root, 'test-results'), resolve(root, 'playwright-report'));
    // Every target is constructed from a closed workspace/output list and checked before removal.
    for (const target of targets) {
      const suffix = relative(root, target);
      if (!suffix || suffix.startsWith('..') || isAbsolute(suffix))
        throw new Error('Unsafe cleanup target');
    }
    console.log('Removing ' + targets.length + ' verified generated paths under ' + root);
    for (const target of targets) await rm(target, { recursive: true, force: true });
    return;
  }
  if (task === 'check') {
    for (const command of [
      'contracts:check',
      'lint',
      'typecheck',
      'test',
      'test:integration',
      'build',
      'test:e2e',
      'test:admin:browser',
      'test:ux:audit',
      'accessibility:check',
      'format:check',
      'audit',
    ])
      await runNode(['scripts/foundation/run.mjs', command]);
    return;
  }
  throw new Error('Unknown foundation command');
}
await main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Foundation command failed');
  process.exitCode = 1;
});
