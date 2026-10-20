/**
 * Post-cutover retention for Windows localhost release snapshots.
 * Only immutable clean, inactive detached release worktrees may be removed.
 * Never follow or recursively delete shared dependency junction targets.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { lstat, readdir, readlink, unlink } from 'node:fs/promises';
import { resolve, dirname, basename, sep } from 'node:path';

// Git emits expanded Windows paths, while node:os may return their 8.3 aliases.
function canonical(path) {
  const absolute = resolve(path);
  try {
    return realpathSync.native(absolute).toLowerCase();
  } catch {
    return absolute.toLowerCase();
  }
}
function samePath(a, b) {
  return canonical(a) === canonical(b);
}
function within(candidate, parent) {
  const child = canonical(candidate);
  const base = canonical(parent);
  return child === base || child.startsWith(base + sep);
}

/** Parse Git's machine-readable list without accepting nested/non-hash paths. */
export function retiredReleasePaths(porcelain, releaseDir, protectedPaths) {
  const protectedSet = new Set(protectedPaths.filter(Boolean).map(canonical));
  const paths = [];
  for (const record of porcelain.trim().split(/\r?\n\r?\n/)) {
    const lines = record.split(/\r?\n/);
    const worktree = lines.find((line) => line.startsWith('worktree '));
    const head = lines.find((line) => /^HEAD [0-9a-f]{40}$/i.test(line));
    if (!worktree || !head || !lines.includes('detached')) continue;
    const path = resolve(worktree.slice('worktree '.length));
    const sha = head.slice('HEAD '.length);
    if (
      !samePath(dirname(path), releaseDir) ||
      !/^[0-9a-f]{12}$/i.test(basename(path)) ||
      basename(path).toLowerCase() !== sha.slice(0, 12).toLowerCase() ||
      protectedSet.has(canonical(path))
    )
      continue;
    paths.push(path);
  }
  return paths;
}

function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    timeout: 45000,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  }).trim();
}

async function linksWithin(target) {
  const remaining = [target];
  const links = [];
  while (remaining.length) {
    const directory = remaining.pop();
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = resolve(directory, entry.name);
      if (entry.isSymbolicLink()) links.push(path);
      else if (entry.isDirectory()) remaining.push(path);
    }
  }
  return links;
}

function runningReleasePaths() {
  // Never log command lines: these may include private runtime arguments.
  const output = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      'Get-CimInstance Win32_Process -Filter "Name = \'node.exe\'" | Select-Object -ExpandProperty CommandLine',
    ],
    { encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return output.toLowerCase();
}

export async function cleanupRetiredReleases({ main, releases, registry, protectedPaths }) {
  if (process.platform !== 'win32') throw new Error('Windows-only release retention');
  if (!samePath(resolve(main, '..'), resolve(releases, '..')) || basename(releases) !== 'releases')
    throw new Error('Release directory is outside the expected workspace');

  const candidates = retiredReleasePaths(
    git(main, 'worktree', 'list', '--porcelain'),
    releases,
    protectedPaths,
  );
  if (!candidates.length) return { removed: [], skipped: [] };

  const running = runningReleasePaths();
  const removed = [];
  const skipped = [];
  for (const path of candidates) {
    try {
      if (!existsSync(path)) throw new Error('Missing release directory');
      if (running.includes(path.toLowerCase())) throw new Error('Release still referenced by Node');
      if (git(path, 'status', '--porcelain=v1', '--untracked-files=normal'))
        throw new Error('Release has uncommitted or untracked files');
      const sha = git(path, 'rev-parse', 'HEAD');
      try {
        git(main, 'merge-base', '--is-ancestor', sha, 'main');
      } catch {
        throw new Error('Detached release commit is not merged into main');
      }
      const links = await linksWithin(path);
      // Validate *all* link targets before removing any.
      for (const link of links) {
        const info = await lstat(link);
        if (!info.isSymbolicLink()) throw new Error('Unexpected link type');
        const rawTarget = await readlink(link);
        const destination = resolve(dirname(link), rawTarget);
        if (!within(destination, registry) && !within(destination, path))
          throw new Error('Unexpected dependency link target');
      }
      for (const link of links) {
        // fs.unlink removes the reparse point itself, never the shared target.
        await unlink(link);
      }
      git(main, 'worktree', 'remove', '--force', path);
      removed.push(path);
    } catch (error) {
      // Fail closed for this candidate; do not jeopardize a healthy localhost cutover.
      skipped.push({ path, reason: error instanceof Error ? error.message : 'Unknown error' });
    }
  }
  return { removed, skipped };
}
