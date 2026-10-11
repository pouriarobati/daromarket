import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { platform } from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const workflow = readFileSync(
  fileURLToPath(new URL('../../.github/workflows/ci.yml', import.meta.url)),
  'utf8',
);
const matched = workflow.match(
  /      - name: Tear down isolated CI infrastructure\r?\n        if: always\(\)\r?\n        run: \|\r?\n((?:          [^\r\n]*\r?\n?)*)/,
);
const cleanup = matched?.[1]
  .split(/\r?\n/)
  .map((line) => (line.startsWith('          ') ? line.slice(10) : line))
  .join('\n');

test('CI teardown is present and guarded by a generated local fixture', () => {
  assert.ok(matched, 'Expected a teardown that runs after canceled and failed jobs');
  assert.match(cleanup, /if \[ ! -f \.local\/compose\.env \]; then/);
  assert.match(cleanup, /docker compose --env-file \.local\/compose\.env/);
  assert.doesNotMatch(cleanup, /pnpm infra:down/);
});

test(
  'CI teardown skips absent fixtures and only invokes the scoped Docker project when present',
  { skip: platform === 'win32' },
  () => {
    const temporary = mkdtempSync(join(tmpdir(), 'daromarket-ci-teardown-'));
    const executable = join(temporary, 'bin', 'docker');
    const trace = join(temporary, 'invocations.txt');
    try {
      mkdirSync(join(temporary, 'bin'));
      writeFileSync(executable, '#!/bin/sh\nprintf "%s\\n" "$*" >> "$DOCKER_TRACE"\n', {
        mode: 0o755,
      });
      const environment = {
        ...process.env,
        PATH: join(temporary, 'bin') + delimiter + process.env.PATH,
        DOCKER_TRACE: trace,
      };
      const run = () =>
        spawnSync('bash', ['-eu', '-o', 'pipefail', '-c', cleanup], {
          cwd: temporary,
          env: environment,
          encoding: 'utf8',
          timeout: 12000,
        });
      const empty = run();
      assert.equal(empty.status, 0, empty.stderr);
      assert.match(empty.stdout, /No CI compose\.env/);
      assert.equal(
        existsSync(trace),
        false,
        'No Docker operations without a provisioned CI fixture',
      );
      mkdirSync(join(temporary, '.local'));
      writeFileSync(join(temporary, '.local', 'compose.env'), 'CI_TEST_ONLY=1\n');
      const prepared = run();
      assert.equal(prepared.status, 0, prepared.stderr);
      const commands = readFileSync(trace, 'utf8').trim().split('\n');
      assert.deepEqual(commands, [
        'compose --env-file .local/compose.env -f infrastructure/compose.yaml down --volumes --remove-orphans',
      ]);
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  },
);
