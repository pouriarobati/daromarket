import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join, resolve } from 'node:path';
import { retiredReleasePaths } from './local-preview-retention.mjs';

function record(path, hash, detached = true) {
  return [
    'worktree ' + path,
    'HEAD ' + hash.repeat(40),
    detached ? 'detached' : 'branch refs/heads/unmerged',
  ].join('\n');
}

await test('local release retention protects active, rollback and every non-detached branch', () => {
  const releases = resolve('D:/Daromarket/releases');
  const active = join(releases, 'aaaaaaaaaaaa');
  const previous = join(releases, 'bbbbbbbbbbbb');
  const old = join(releases, 'cccccccccccc');
  const workingBranch = join(releases, 'dddddddddddd');
  const unrelated = resolve(dirname(releases), 'worktrees', 'eeeeeeeeeeee');
  const nested = join(releases, 'nested', 'ffffffffffff');
  const mismatch = join(releases, '999999999999');
  const data = [
    record(active, 'a'),
    record(previous, 'b'),
    record(old, 'c'),
    record(workingBranch, 'd', false),
    record(unrelated, 'e'),
    record(nested, 'f'),
    record(mismatch, '0'),
  ].join('\n\n');
  assert.deepEqual(retiredReleasePaths(data, releases, [active, previous]), [old]);
  assert.deepEqual(retiredReleasePaths(data, releases, [active, previous, old]), []);
});

await test('local release retention rejects unverified and malformed git worktrees', () => {
  const releases = resolve('D:/Daromarket/releases');
  const data = [
    'worktree ' + join(releases, '1234') + '\nHEAD ' + '1'.repeat(40) + '\ndetached',
    'worktree ' + join(releases, 'a'.repeat(40)) + '\nHEAD ' + 'a'.repeat(40) + '\ndetached',
    'worktree ' + join(releases, 'abababababab') + '\nHEAD abc\ndetached',
    'worktree ' + join(releases, 'abababababab') + '\nHEAD ' + 'ab'.repeat(20),
  ].join('\n\n');
  assert.deepEqual(retiredReleasePaths(data, releases, []), []);
});

await test(
  'disposable git release cleanup does not remove the shared junction destination',
  { skip: process.platform !== 'win32', timeout: 60000 },
  async () => {
    const { mkdtemp, mkdir, writeFile, readFile, rm, symlink } = await import('node:fs/promises');
    const { existsSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { execFileSync } = await import('node:child_process');
    const { cleanupRetiredReleases } = await import('./local-preview-retention.mjs');
    const temp = await mkdtemp(join(tmpdir(), 'daro-retention-'));
    const main = join(temp, 'main');
    const releases = join(temp, 'releases');
    const registry = join(temp, 'project');
    const dependencies = join(registry, 'node_modules');
    const git = (cwd, ...args) =>
      execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', windowsHide: true }).trim();
    try {
      await mkdir(main);
      await mkdir(releases);
      await mkdir(dependencies, { recursive: true });
      await writeFile(join(dependencies, 'shared-marker.txt'), 'keep-the-shared-dependency');
      git(main, 'init', '-q');
      await writeFile(join(main, 'README.md'), '# isolated local release');
      await writeFile(join(main, '.gitignore'), 'node_modules/\n');
      git(main, 'add', 'README.md', '.gitignore');
      git(
        main,
        '-c',
        'user.name=Release Test',
        '-c',
        'user.email=release-test@example.invalid',
        'commit',
        '-qm',
        'initial',
      );
      git(main, 'branch', '-M', 'main');
      const sha = git(main, 'rev-parse', 'HEAD');
      const old = join(releases, sha.slice(0, 12));
      git(main, 'worktree', 'add', '--detach', old, sha);
      await symlink(dependencies, join(old, 'node_modules'), 'junction');
      const report = await cleanupRetiredReleases({
        main,
        releases,
        registry,
        protectedPaths: [],
      });
      assert.deepEqual(report.skipped, []);
      assert.deepEqual(
        report.removed.map((path) => path.slice(-12)),
        [sha.slice(0, 12)],
      );
      assert.equal(existsSync(old), false);
      assert.equal(
        await readFile(join(dependencies, 'shared-marker.txt'), 'utf8'),
        'keep-the-shared-dependency',
      );
    } finally {
      await rm(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    }
  },
);
