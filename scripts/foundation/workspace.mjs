import { resolve, relative } from 'node:path';
import { access, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { root, assertRuntime, runNode, runTool } from './process.mjs';
import { runnerFiles } from './test-discovery.mjs';
export const workspaces = [
  'packages/tooling',
  'packages/api-contracts',
  'packages/api-client',
  'apps/api',
  'apps/storefront',
  'apps/admin',
];
export async function runWorkspace(workspace, task) {
  if (!workspaces.includes(workspace) || !['build', 'typecheck', 'lint', 'test'].includes(task))
    throw new Error('Unknown workspace task');
  const cwd = resolve(root, workspace);
  console.log(workspace + ' ' + task);
  if (workspace === 'packages/tooling') {
    await runNode(['verify.mjs', ...(task === 'test' ? ['--test'] : [])], { cwd });
    return;
  }
  if (workspace === 'packages/api-contracts') {
    await runNode(['scripts/generate.mjs', '--check'], { cwd });
    if (task === 'test') return;
  }
  if (task === 'lint') {
    await runTool('eslint', 'eslint', [workspace], root);
    return;
  }
  if (task === 'typecheck') {
    if (workspace === 'apps/storefront') await runTool('next', 'next', ['typegen'], cwd);
    const project = workspace === 'apps/storefront' ? 'tsconfig.typecheck.json' : 'tsconfig.json';
    await runTool('typescript', 'tsc', ['-p', project, '--noEmit'], cwd);
    return;
  }
  if (task === 'test') {
    if (workspace === 'apps/storefront' || workspace === 'apps/admin') {
      if (workspace === 'apps/storefront') await runTool('next', 'next', ['typegen'], cwd);
      await runTool('typescript', 'tsc', ['-p', 'tsconfig.test.json'], cwd);
      await runNode(['--test', ...(await runnerFiles(root, workspace))], { cwd });
    } else {
      await runTool('typescript', 'tsc', ['-p', 'tsconfig.json'], cwd);
      await runNode(['--test', ...(await runnerFiles(root, workspace))], { cwd });
    }
    return;
  }
  if (workspace === 'apps/storefront') {
    await rm(resolve(cwd, '.next/dev/types'), { recursive: true, force: true });
    await runTool('next', 'next', ['build'], cwd);
    const standaloneServer = resolve(cwd, '.next/standalone/apps/storefront/server.js');
    try {
      await access(standaloneServer);
      await cp(
        resolve(cwd, '.next/static'),
        resolve(cwd, '.next/standalone/apps/storefront/.next/static'),
        { recursive: true },
      );
      // Next standalone output does not include public/; serve-storefront uses this
      // renderer on Linux, so copy it as the runtime image does.
      await cp(resolve(cwd, 'public'), resolve(cwd, '.next/standalone/apps/storefront/public'), {
        recursive: true,
      });
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  } else if (workspace === 'apps/admin') {
    await runTool('typescript', 'tsc', ['-p', 'tsconfig.json'], cwd);
    await runTool('vite', 'vite', ['build'], cwd);
  } else await runTool('typescript', 'tsc', ['-p', 'tsconfig.json'], cwd);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assertRuntime();
  await runWorkspace(relative(root, process.cwd()).replaceAll('\\', '/'), process.argv[2]).catch(
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
}
