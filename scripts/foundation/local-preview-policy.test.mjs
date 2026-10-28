import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { protectedLocalEnvironment, verifiedSupervisor } from './local-preview-policy.mjs';

test('local-only preview cutover is allowed without invoking the GitHub publish path', () => {
  const source = readFileSync(new URL('./local-preview-release.mjs', import.meta.url), 'utf8');
  assert.match(
    source,
    /mode === '--publish' \|\| mode === '--check' \|\| mode === '--deploy-local'/,
  );
  assert.match(
    source,
    /const remote = offlineLocalOnly\s*\?\s*tracked\s*:\s*git\(root, 'ls-remote'/,
  );
  assert.match(
    source,
    /if \(mode === '--publish'\) \{[\s\S]*?git\(root, 'push', 'origin', 'main'\)/,
  );
  assert.match(
    source,
    /if \(mode === '--deploy' \|\| mode === '--deploy-local' \|\| mode === '--publish'\)/,
  );
});

test('provider safety overrides both local profiles and per-process overrides', () => {
  const supplied = {
    DARO_NIKSMS_CONTACT_SYNC_ENABLED: 'true',
    DARO_SMS_OUTBOUND_ENABLED: 'true',
    DARO_TAPIN_ENABLED: 'true',
    DARO_ZIBAL_ENABLED: 'true',
    DARO_DIGIPAY_ENABLED: 'true',
    DARO_PUBLIC_ORIGIN: 'https://example.invalid',
    DARO_API_ORIGIN: 'https://example.invalid',
    DARO_DB_URL: 'postgresql://local-only.invalid',
  };
  const environment = protectedLocalEnvironment(
    supplied,
    {
      DARO_TAPIN_ENABLED: 'true',
      DARO_API_PORT: '3310',
    },
    'http://localhost:3300',
    'http://127.0.0.1:3310',
  );
  for (const field of [
    'DARO_NIKSMS_CONTACT_SYNC_ENABLED',
    'DARO_SMS_OUTBOUND_ENABLED',
    'DARO_TAPIN_ENABLED',
    'DARO_ZIBAL_ENABLED',
    'DARO_DIGIPAY_ENABLED',
  ])
    assert.equal(environment[field], 'false', field);
  assert.equal(environment.DARO_PUBLIC_ORIGIN, 'http://localhost:3300');
  assert.equal(environment.DARO_API_ORIGIN, 'http://127.0.0.1:3310');
  assert.equal(environment.DARO_API_PORT, '3310');
  assert.equal(environment.DARO_DB_URL, supplied.DARO_DB_URL);
  assert.equal(supplied.DARO_TAPIN_ENABLED, 'true', 'original profile is untouched');
});

test('unknown, mixed or partial port owners are rejected before cutover', () => {
  const owner = {
    parent: 1234,
    command: 'node.exe scripts/foundation/local-preview-supervisor.mjs --live',
  };
  assert.equal(verifiedSupervisor(Array(4).fill(null)), null);
  assert.equal(verifiedSupervisor(Array(4).fill(owner)), 1234);
  assert.throws(() => verifiedSupervisor([owner, null, owner, owner]), /same preview/);
  assert.throws(
    () => verifiedSupervisor([owner, owner, { ...owner, parent: 5678 }, owner]),
    /same preview/,
  );
  assert.throws(
    () => verifiedSupervisor(Array(4).fill({ parent: 1234, command: 'node.exe unrelated.mjs' })),
    /Unknown/,
  );
  assert.throws(
    () => verifiedSupervisor(Array(4).fill({ parent: 0, command: owner.command })),
    /same preview/,
  );
  assert.throws(() => verifiedSupervisor([]), /four local service/);
});

test('recognized legacy launcher is supported only with all four owned ports', () => {
  const owner = {
    parent: 22396,
    command: '"C:\\Program Files\\nodejs\\node.exe" .runtime-preview/launch-local-main-safe.mjs',
  };
  assert.equal(verifiedSupervisor(Array(4).fill(owner)), 22396);
});
