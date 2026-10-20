/**
 * Promote an already-reviewed/pushed local main to localhost on Windows.
 * No database migration, production deployment, third-party requests or
 * feature-branch push is performed. It stages and health-checks a NEW worktree
 * while the previous local preview remains online, then performs a bounded
 * cutover with automatic rollback on failed live health checks.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync, lstatSync, readdirSync, realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { assertRuntime, root } from './process.mjs';
import { verifiedSupervisor } from './local-preview-policy.mjs';
import { cleanupRetiredReleases } from './local-preview-retention.mjs';

const mode = process.argv[2];
if (!['--check', '--prepare', '--deploy', '--publish'].includes(mode))
  throw new Error('Use --check, --prepare, --deploy, or --publish');
assertRuntime();
if (process.platform !== 'win32') throw new Error('Localhost release script requires Windows');
const workspace = resolve(root, '..');
const registry = resolve(workspace, 'project');
const releases = resolve(workspace, 'releases');
const local = resolve(registry, '.local');
const stateFile = resolve(local, 'preview-release-state.json');
const lockFile = resolve(local, 'preview-release.lock');
const dependencies = [
  'node_modules',
  'packages/api-contracts/node_modules',
  'packages/api-client/node_modules',
  'packages/tooling/node_modules',
  'apps/api/node_modules',
  'apps/storefront/node_modules',
  'apps/admin/node_modules',
];

function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    timeout: 45000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}
function command(exe, args, cwd, options = {}) {
  execFileSync(exe, args, {
    cwd,
    stdio: 'inherit',
    timeout: options.timeout ?? 180000,
    windowsHide: true,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
  });
}
function expectedCommit(allowUnpublished = false) {
  if (resolve(root).toLowerCase() !== resolve(workspace, 'main').toLowerCase())
    throw new Error('Run the release command from the stable D:\\Daromarket\\main worktree');
  if (git(root, 'branch', '--show-current') !== 'main')
    throw new Error('Local release may only operate from the checked-out main branch');
  if (git(root, 'status', '--porcelain'))
    throw new Error('Main contains local changes; release is blocked');
  const head = git(root, 'rev-parse', 'HEAD');
  const tracked = git(root, 'rev-parse', 'refs/remotes/origin/main');
  const remote = git(root, 'ls-remote', '--heads', 'origin', 'main').split(/\s+/)[0];
  if (tracked !== remote)
    throw new Error('Cached origin/main differs from GitHub; fetch and reconcile');
  if (allowUnpublished) {
    try {
      git(root, 'merge-base', '--is-ancestor', remote, head);
    } catch {
      throw new Error('Local main diverged from GitHub; rebase feature and reconcile first');
    }
  } else if (head !== remote) {
    throw new Error('Local main is not yet pushed or GitHub advanced; publish safely first');
  }
  return head;
}
function inside(candidate, directory) {
  const normalized = resolve(candidate).toLowerCase();
  const prefix = resolve(directory).toLowerCase() + '\\';
  if (!normalized.startsWith(prefix))
    throw new Error('Path is outside approved preview release directory');
}
// Link only immutable external dependencies from the shared pnpm installation.
// Each local @daromarket package must resolve inside this *release* worktree.
// Linking entire app node_modules directories to an older worktree causes stale
// API schema resolution and breaks atomic release/rollback isolation.
async function linkReleaseDependencies(target) {
  const rootLink = resolve(target, 'node_modules');
  const rootSource = resolve(registry, 'node_modules');
  if (!existsSync(rootSource)) throw new Error('Shared dependencies missing: node_modules');
  if (!existsSync(rootLink)) {
    command('cmd.exe', ['/d', '/s', '/c', 'mklink', '/J', rootLink, rootSource], target);
  } else if (realpathSync(rootLink).toLowerCase() !== realpathSync(rootSource).toLowerCase()) {
    throw new Error('Release root dependencies do not reference the pinned shared store');
  }

  for (const relative of dependencies.slice(1)) {
    const destination = resolve(target, relative);
    const shared = resolve(registry, relative);
    if (!existsSync(shared)) throw new Error('Shared dependency missing: ' + relative);
    await mkdir(dirname(destination), { recursive: true });
    if (existsSync(destination) && lstatSync(destination).isSymbolicLink()) {
      if (realpathSync(destination).toLowerCase() !== realpathSync(shared).toLowerCase())
        throw new Error('Unexpected existing release dependency junction: ' + relative);
      // Remove only the worktree-local junction, never its shared destination.
      command('cmd.exe', ['/d', '/s', '/c', 'rmdir', destination], target);
    }
    await mkdir(destination, { recursive: true });
    for (const entry of readdirSync(shared, { withFileTypes: true })) {
      // Vite temporary build files belong to the release itself, not another worktree.
      if (entry.name === '.vite-temp') continue;
      if (entry.name === '@daromarket') {
        const scope = resolve(destination, entry.name);
        await mkdir(scope, { recursive: true });
        for (const localPackage of readdirSync(resolve(shared, entry.name), {
          withFileTypes: true,
        })) {
          const name = localPackage.name;
          const releasePackage = resolve(target, 'packages', name);
          if (
            !existsSync(releasePackage) ||
            JSON.parse(await readFile(resolve(releasePackage, 'package.json'), 'utf8')).name !==
              '@daromarket/' + name
          )
            throw new Error('Unknown internal workspace dependency: ' + name);
          const packageLink = resolve(scope, name);
          if (!existsSync(packageLink)) {
            command(
              'cmd.exe',
              ['/d', '/s', '/c', 'mklink', '/J', packageLink, releasePackage],
              target,
            );
          }
          if (
            realpathSync(packageLink).toLowerCase() !== realpathSync(releasePackage).toLowerCase()
          )
            throw new Error('Release dependency escaped its worktree: ' + name);
        }
        continue;
      }
      const targetLink = resolve(destination, entry.name);
      const sourceLink = resolve(shared, entry.name);
      if (!existsSync(targetLink)) {
        if (!entry.isDirectory() && !entry.isSymbolicLink())
          throw new Error('Unexpected non-directory dependency: ' + sourceLink);
        command('cmd.exe', ['/d', '/s', '/c', 'mklink', '/J', targetLink, sourceLink], target);
      }
      if (realpathSync(targetLink).toLowerCase() !== realpathSync(sourceLink).toLowerCase())
        throw new Error('Release external dependency changed unexpectedly: ' + entry.name);
    }
  }
}

async function prepareDirectory(sha) {
  await mkdir(releases, { recursive: true });
  const target = resolve(releases, sha.slice(0, 12));
  inside(target, releases);
  if (!existsSync(target)) {
    git(root, 'worktree', 'add', '--detach', target, sha);
  } else if (
    git(target, 'rev-parse', 'HEAD') !== sha ||
    git(target, 'status', '--porcelain', '--untracked-files=no')
  ) {
    throw new Error(
      'Existing preview candidate is not clean or not at the intended SHA; inspect manually',
    );
  }
  // Next Turbopack cannot build through cross-worktree junctions on Windows; use webpack.
  await linkReleaseDependencies(target);
  const envLink = resolve(target, '.local');
  if (!existsSync(envLink))
    command('cmd.exe', ['/d', '/s', '/c', 'mklink', '/J', envLink, local], target);
  const manifest = createRequire(resolve(target, 'apps/storefront/package.json'))(
    'next/package.json',
  );
  const pinned = JSON.parse(await readFile(resolve(target, 'apps/storefront/package.json'), 'utf8'))
    .dependencies.next;
  if (manifest.version !== pinned)
    throw new Error('Shared Next dependencies differ from candidate lockfile pins');
  return target;
}
function build(target) {
  for (const pkg of [
    'packages/tooling',
    'packages/api-contracts',
    'packages/api-client',
    'apps/api',
  ]) {
    console.log('BUILD ' + pkg);
    const args =
      pkg === 'packages/tooling'
        ? ['verify.mjs']
        : pkg === 'packages/api-contracts'
          ? ['scripts/generate.mjs', '--check']
          : ['../../scripts/foundation/workspace.mjs', 'build'];
    command(process.execPath, args, resolve(target, pkg));
  }
  console.log('BUILD apps/admin');
  command(
    process.execPath,
    ['../../scripts/foundation/workspace.mjs', 'build'],
    resolve(target, 'apps/admin'),
    { timeout: 240000 },
  );
  console.log('BUILD apps/storefront (Windows webpack fallback)');
  // Webpack avoids invalid cross-worktree junctions under the Turbopack root.
  command(
    process.execPath,
    [resolve(registry, 'apps/storefront/node_modules/next/dist/bin/next'), 'build', '--webpack'],
    resolve(target, 'apps/storefront'),
    { timeout: 300000 },
  );
}
async function portOpen(port) {
  const server = createServer();
  return new Promise((resolveResult, reject) => {
    server.once('error', (error) =>
      error.code === 'EADDRINUSE' || error.code === 'EACCES' ? resolveResult(true) : reject(error),
    );
    server.listen(port, '127.0.0.1', () =>
      server.close((error) => (error ? reject(error) : resolveResult(false))),
    );
  });
}
async function requireAvailablePorts(ports) {
  // The process owner is checked separately during cutover; never kill an unknown listener.
  const occupied = [];
  for (const port of ports) if (await portOpen(port)) occupied.push(port);
  if (occupied.length) throw new Error('Required preview port(s) occupied: ' + occupied.join(', '));
}
async function waitHealthy(port, route, timeoutMs, child) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (child && (child.exitCode !== null || child.signalCode !== null))
      throw new Error('Local preview supervisor exited before readiness');
    try {
      const response = await fetch('http://127.0.0.1:' + port + route, {
        redirect: 'manual',
        cache: 'no-store',
        signal: AbortSignal.timeout(1800),
      });
      await response.body?.cancel();
      if (response.ok) return;
    } catch {
      // Wait for local startup and bounded transient connection errors.
    }
    await delay(500);
  }
  throw new Error('Health check timed out on port ' + port + route);
}
async function verifyStage(child) {
  await waitHealthy(3310, '/api/v1/health/ready', 60000, child);
  await waitHealthy(3300, '/', 60000, child);
  await waitHealthy(3300, '/cart/', 20000, child);
  await waitHealthy(14174, '/shipping', 20000, child);
  await waitHealthy(14174, '/favicon.png', 20000, child);
}
async function verifyLive() {
  await waitHealthy(3100, '/api/v1/health/ready', 60000);
  await waitHealthy(3101, '/health/ready', 60000);
  await waitHealthy(3000, '/', 60000);
  await waitHealthy(3000, '/cart/', 20000);
  await waitHealthy(4173, '/shipping', 20000);
  await waitHealthy(4173, '/favicon.png', 20000);
}
function spawnSupervisor(target, phase, detached) {
  const name = resolve(target, 'scripts/foundation/local-preview-supervisor.mjs');
  const child = spawn(process.execPath, [name, phase], {
    cwd: target,
    detached,
    windowsHide: true,
    stdio: 'ignore',
    env: process.env,
  });
  if (detached) child.unref();
  return child;
}
function killTree(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('Invalid supervisor PID');
  command('taskkill.exe', ['/PID', String(pid), '/T', '/F'], root, { timeout: 30000 });
}
async function stageCandidate(target) {
  await requireAvailablePorts([3310, 3300, 3302, 14174]);
  const child = spawnSupervisor(target, '--stage', false);
  try {
    await verifyStage(child);
    console.log('STAGED_VALIDATED ' + target);
  } finally {
    if (child.exitCode === null) killTree(child.pid);
    await delay(650);
  }
}
function parentForPort(port) {
  // The PowerShell result includes *no* environment variables, secrets or HTTP data.
  const cmd = `$c=Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if(!$c){'null';exit};$p=Get-CimInstance Win32_Process -Filter ("ProcessId="+$c.OwningProcess);$q=Get-CimInstance Win32_Process -Filter ("ProcessId="+$p.ParentProcessId);[pscustomobject]@{child=$p.ProcessId;parent=$q.ProcessId;command=$q.CommandLine}|ConvertTo-Json -Compress`;
  const output = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', cmd],
    {
      encoding: 'utf8',
      timeout: 10000,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  ).trim();
  return JSON.parse(output);
}
async function previousRuntime() {
  const states = [3000, 3100, 3101, 4173].map(parentForPort);
  const pid = verifiedSupervisor(states);
  if (pid === null) return null;
  const persisted = existsSync(stateFile) ? JSON.parse(await readFile(stateFile, 'utf8')) : null;
  const legacyPath = resolve(workspace, 'worktrees/local-main-preview-20261016');
  const path = persisted?.current?.path ?? legacyPath;
  const launcher = persisted?.current?.managed
    ? resolve(path, 'scripts/foundation/local-preview-supervisor.mjs')
    : resolve(path, '.runtime-preview/launch-local-main-safe.mjs');
  if (!existsSync(launcher))
    throw new Error('Previous preview launcher missing; cannot guarantee rollback');
  if (!existsSync(path) || !git(path, 'rev-parse', 'HEAD'))
    throw new Error('Previous preview source missing');
  if (persisted && persisted.current.pid !== pid)
    throw new Error('Persisted preview PID differs from listener owner; refuse cutover');
  return { pid, path, launcher, managed: Boolean(persisted?.current?.managed) };
}
async function startDetached(path, launcher, managed) {
  const child = spawn(process.execPath, managed ? [launcher, '--live'] : [launcher], {
    cwd: path,
    windowsHide: true,
    detached: true,
    stdio: 'ignore',
  });
  if (!child.pid) throw new Error('Could not start local preview supervisor');
  child.unref();
  return child.pid;
}
async function persist(snapshot) {
  const tmp = stateFile + '.tmp';
  await writeFile(tmp, JSON.stringify(snapshot, null, 2) + '\n', { mode: 0o600 });
  await rename(tmp, stateFile);
}
async function deploy(target, sha) {
  const prior = await previousRuntime();
  let launched;
  try {
    if (prior) {
      console.log('CUTOVER retiring verified existing local preview PID=' + prior.pid);
      killTree(prior.pid);
      await delay(1200);
    }
    await requireAvailablePorts([3100, 3101, 3000, 3002, 4173]);
    launched = await startDetached(
      target,
      resolve(target, 'scripts/foundation/local-preview-supervisor.mjs'),
      true,
    );
    await verifyLive();
    await persist({
      version: 1,
      current: { sha, path: target, pid: launched, managed: true },
      previous: prior && { path: prior.path, pid: prior.pid, managed: prior.managed },
      lastSuccessfulAt: new Date().toISOString(),
    });
    console.log('LOCALHOST_RELEASE_OK ' + sha.slice(0, 12));
  } catch (error) {
    console.error('CUTOVER_FAILED; attempting to restore previously healthy preview');
    if (launched) {
      try {
        killTree(launched);
      } catch {
        /* already terminated */
      }
    }
    await delay(1100);
    if (prior) {
      const restoredPid = await startDetached(prior.path, prior.launcher, prior.managed);
      try {
        await verifyLive();
        await persist({
          version: 1,
          current: {
            path: prior.path,
            sha: git(prior.path, 'rev-parse', 'HEAD'),
            pid: restoredPid,
            managed: prior.managed,
          },
          lastSuccessfulAt: new Date().toISOString(),
          restoredAfterFailure: true,
        });
        console.log('LOCALHOST_ROLLBACK_OK previous revision restored');
      } catch (rollbackError) {
        console.error('ROLLBACK_FAILED ' + rollbackError.message);
      }
    }
    throw error;
  }
}
let lock;
try {
  const head = expectedCommit(mode === '--publish' || mode === '--check');
  console.log('RELEASE_MAIN ' + head);
  if (mode === '--check') {
    const prior = await previousRuntime();
    console.log(
      'RUNNING_LOCAL_PREVIEW ' + (prior ? git(prior.path, 'rev-parse', '--short', 'HEAD') : 'none'),
    );
    console.log('RELEASE_CHECK_OK; no files or processes modified');
  } else {
    lock = await open(lockFile, 'wx', 0o600);
    const target = await prepareDirectory(head);
    build(target);
    await stageCandidate(target);
    if (mode === '--publish') {
      // The new application passed isolated staging before publication.
      // No force push and no cutover on a rejected push.
      git(root, 'push', 'origin', 'main');
      const remote = git(root, 'ls-remote', '--heads', 'origin', 'main').split(/\s+/)[0];
      if (remote !== head) throw new Error('Published main SHA does not match local main');
      console.log('GITHUB_MAIN_PUBLISHED ' + head);
    }
    if (mode === '--deploy' || mode === '--publish') {
      await deploy(target, head);
      // Retain only current + one rollback snapshot. Cleanup failures are nonfatal
      // after a healthy cutover and never remove a dirty/running/unknown worktree.
      try {
        const state = JSON.parse(await readFile(stateFile, 'utf8'));
        const retention = await cleanupRetiredReleases({
          main: root,
          releases,
          registry,
          protectedPaths: [state.current?.path, state.previous?.path],
        });
        console.log('LOCAL_RELEASE_RETENTION_REMOVED ' + retention.removed.length);
        for (const skipped of retention.skipped)
          console.warn('LOCAL_RELEASE_RETENTION_SKIPPED ' + skipped.path + ': ' + skipped.reason);
      } catch (error) {
        console.warn('LOCAL_RELEASE_RETENTION_UNAVAILABLE ' + error.message);
      }
    } else console.log('PREPARE_OK (no live process modified); candidate=' + target);
  }
} finally {
  if (lock) {
    await lock.close();
    await rm(lockFile, { force: true });
  }
}
