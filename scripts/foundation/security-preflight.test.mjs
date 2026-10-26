import assert from 'node:assert/strict';
import test from 'node:test';
import { assertEmptyExampleSecrets } from './security-preflight.mjs';

test('empty secret placeholders and nonsecret switches are allowed', () => {
  const apiKey = ['DARO', 'KAVENEGAR', 'API', 'KEY'].join('_');
  assert.doesNotThrow(() =>
    assertEmptyExampleSecrets(
      'apps/api/.env.example',
      [
        '# ' + apiKey + '=ignored-example',
        apiKey + '=',
        apiKey + '=""',
        'DARO_TAPIN_ENABLED=false',
        'DARO_SMS_OUTBOUND_ENABLED=false',
      ].join('\n'),
    ),
  );
});

test('populated provider keys, passwords and runtime database URLs are rejected', () => {
  const names = [
    ['DARO', 'KAVENEGAR', 'API', 'KEY'].join('_'),
    ['DARO', 'TAPIN', 'AUTHORIZATION'].join('_'),
    ['DARO', 'DIGIPAY', 'CLIENT', 'SECRET'].join('_'),
    ['DARO', 'NIKSMS', 'PASSWORD'].join('_'),
    ['DARO', 'DB', 'URL'].join('_'),
  ];
  for (const name of names) {
    assert.throws(
      () => assertEmptyExampleSecrets('apps/api/.env.example', name + '=example-placeholder'),
      (error) =>
        error instanceof Error &&
        error.message.includes(name) &&
        !error.message.includes('example-placeholder'),
    );
  }
});
