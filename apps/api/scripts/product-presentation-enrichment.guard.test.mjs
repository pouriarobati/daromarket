import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./product-presentation-enrichment.mjs', import.meta.url));
function run(args, url) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    timeout: 12_000,
    env: {
      ...process.env,
      DARO_ENV: 'development',
      DARO_DB_URL: url,
      DARO_DB_TLS: 'disable',
    },
  });
}

test('enrichment refuses an apply without source-backed web matching', () => {
  const result = run(['--apply', '--no-web'], 'postgresql://local@127.0.0.1/daromarket');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /requires source-backed web matching/);
});

test('enrichment refuses to write to staging or production databases', () => {
  const result = run(['--apply'], 'postgresql://local@db.example.invalid/daromarket');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /explicit local development database/);
});
