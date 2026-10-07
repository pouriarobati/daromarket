import test from 'node:test';
import assert from 'node:assert/strict';
import { nextMediaManifestVersion } from '../../modules/media/application.js';

void test('media manifest version starts at one and increments on reprocess', () => {
  assert.equal(nextMediaManifestVersion(null), '1');
  assert.equal(nextMediaManifestVersion('1'), '2');
  assert.equal(nextMediaManifestVersion('9'), '10');
});
