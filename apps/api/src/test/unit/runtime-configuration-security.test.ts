import test from 'node:test';
import assert from 'node:assert/strict';
import {
  configField,
  editableConfigFields,
  protectedConfigFields,
} from '../../modules/configuration/catalog.js';
import { decryptConfigValue, encryptConfigValue } from '../../modules/configuration/vault.js';
import { document } from '@daromarket/api-contracts';
import { roleTemplates } from '../../modules/identity/permissions.js';

await test('Admin read contract is redacted and credential rotation is not a default administrator grant', () => {
  const list = document.paths['/api/v1/admin/system-configuration'].get;
  const replace = document.paths['/api/v1/admin/system-configuration/{id}'].put;
  assert.deepEqual(list['x-capabilities'], ['system.config.read']);
  assert.deepEqual(replace['x-capabilities'], ['system.config.manage']);
  assert.equal(replace['x-if-match'], true);
  assert.equal(roleTemplates.administrator?.includes('system.config.rotate'), false);
  const output = document.components.schemas.SystemConfigurationItem.properties;
  assert.equal('secret' in output, false);
  assert.equal('cipherText' in output, false);
  assert.equal('value' in output, true, 'only non-secret settings may expose a value');
});

await test('configuration editor is an explicit allowlist, not arbitrary environment editing', () => {
  const names = editableConfigFields.map((item) => item.key);
  assert.equal(new Set(names).size, names.length);
  assert.equal(configField('DARO_ZIBAL_MERCHANT')?.kind, 'secret');
  for (const protectedField of protectedConfigFields)
    for (const name of protectedField.keys) assert.equal(configField(name), undefined);
  for (const name of [
    'DARO_DB_URL',
    'DARO_CONFIG_VAULT_KEY',
    'DARO_IDENTITY_LOOKUP_KEY',
    'DARO_IDENTITY_ENCRYPTION_KEY',
    'DARO_S3_SECRET_KEY',
    '__proto__',
    'DARO_ZIBAL_ENABLED',
  ])
    assert.equal(configField(name), undefined);
});

await test('provider key and setting validation rejects malformed values', () => {
  assert.equal(configField('DARO_KAVENEGAR_API_KEY')?.validate('valid_API-Key_123'), true);
  assert.equal(configField('DARO_KAVENEGAR_API_KEY')?.validate('invalid key'), false);
  assert.equal(configField('DARO_ZIBAL_TIMEOUT_MS')?.validate('500'), true);
  assert.equal(configField('DARO_ZIBAL_TIMEOUT_MS')?.validate('15001'), false);
  assert.equal(configField('DARO_SMS_DAILY_CAP')?.validate('-1'), false);
  assert.equal(configField('DARO_NIKSMS_PASSWORD')?.validate('bad\nvalue'), false);
});

await test('vault uses authenticated, randomized encryption with scoped associated data', () => {
  const key = Buffer.alloc(32, 4);
  const raw = 'credential-only-for-unit-tests';
  const first = encryptConfigValue(raw, 'staging', 'DARO_TAPIN_AUTHORIZATION', key);
  const second = encryptConfigValue(raw, 'staging', 'DARO_TAPIN_AUTHORIZATION', key);
  assert.notEqual(first, second, 'each encryption must use a new nonce');
  assert.ok(!first.includes(raw), 'plaintext must never appear in ciphertext');
  assert.equal(decryptConfigValue(first, 'staging', 'DARO_TAPIN_AUTHORIZATION', key), raw);
  assert.throws(() => decryptConfigValue(first, 'production', 'DARO_TAPIN_AUTHORIZATION', key));
  assert.throws(() => decryptConfigValue(first, 'staging', 'DARO_KAVENEGAR_API_KEY', key));
  assert.throws(() =>
    decryptConfigValue(first, 'staging', 'DARO_TAPIN_AUTHORIZATION', Buffer.alloc(32)),
  );
});
