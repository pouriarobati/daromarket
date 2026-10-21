import { lstat, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// A release owns its installation: changing main or the historical registry must
// never swap the dependencies underneath an active or rollback release.
export async function installReleaseDependencies(target, command) {
  const roots = [
    '',
    'apps/api',
    'apps/admin',
    'apps/storefront',
    'packages/api-client',
    'packages/api-contracts',
    'packages/tooling',
  ];
  for (const workspace of roots) {
    const modules = await lstat(resolve(target, workspace, 'node_modules')).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (modules?.isSymbolicLink())
      throw new Error('Release dependencies reference another checkout; refusing installation');
  }
  command('cmd.exe', ['/d', '/s', '/c', 'pnpm', 'install', '--frozen-lockfile'], target, {
    timeout: 300000,
  });
  for (const workspace of roots) {
    const manifest = JSON.parse(await readFile(resolve(target, workspace, 'package.json'), 'utf8'));
    for (const [name, pin] of Object.entries({
      ...manifest.dependencies,
      ...manifest.devDependencies,
    })) {
      if (pin.startsWith('workspace:')) continue;
      const installed = JSON.parse(
        await readFile(resolve(target, workspace, 'node_modules', name, 'package.json'), 'utf8'),
      );
      if (installed.version !== pin)
        throw new Error('Release dependency differs from exact pin: ' + name);
    }
  }
}
