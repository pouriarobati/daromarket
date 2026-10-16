import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import test from 'node:test';

const hooks = resolve(import.meta.dirname, '../../.githooks');
const shell = process.platform === 'win32' ? 'C:/Program Files/Git/bin/sh.exe' : 'sh';

test('local Git hooks enforce feature branches and fast-forward main publication', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'daromarket-git-policy-'));
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  const hook = (name, input = '') =>
    spawnSync(shell, [resolve(hooks, name), 'origin', 'https://example.invalid/repo.git'], {
      cwd: dir,
      encoding: 'utf8',
      input,
    });

  try {
    git('init', '-b', 'main');
    git('config', 'user.name', 'Daromarket Git workflow test');
    git('config', 'user.email', 'git-workflow@example.invalid');
    writeFileSync(resolve(dir, 'fixture.txt'), 'v1\n');
    git('add', 'fixture.txt');
    git('commit', '-m', 'baseline');
    const initial = git('rev-parse', 'HEAD');

    assert.equal(hook('pre-commit').status, 1, 'committing on main must be blocked');
    assert.equal(
      hook('pre-push', `refs/heads/main ${initial} refs/heads/main ${initial}\n`).status,
      0,
      'main may be published from main when fast-forward-safe',
    );
    git('switch', '-c', 'feat/isolated-task');
    assert.equal(hook('pre-commit').status, 0, 'feature commits remain allowed');
    assert.equal(
      hook('pre-push', `HEAD ${initial} refs/heads/main ${initial}\n`).status,
      1,
      'a feature HEAD must not be pushed directly to main',
    );
    assert.equal(
      hook(
        'pre-push',
        `refs/heads/feat/isolated-task ${initial} refs/heads/feat/isolated-task 0000000000000000000000000000000000000000\n`,
      ).status,
      0,
      'publishing an ordinary feature branch remains allowed',
    );

    git('switch', 'main');
    writeFileSync(resolve(dir, 'fixture.txt'), 'v2\n');
    git('add', 'fixture.txt');
    git('commit', '-m', 'newer-main');
    const newer = git('rev-parse', 'HEAD');
    assert.equal(
      hook('pre-push', `refs/heads/main ${initial} refs/heads/main ${newer}\n`).status,
      1,
      'a non-fast-forward main update is rejected',
    );

    writeFileSync(resolve(dir, 'fixture.txt'), 'dirty\n');
    assert.equal(
      hook('pre-push', `refs/heads/main ${newer} refs/heads/main ${initial}\n`).status,
      1,
      'a dirty main must not publish',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
