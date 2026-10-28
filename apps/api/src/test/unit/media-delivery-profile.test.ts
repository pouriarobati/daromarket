import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validPublicMediaProfile } from '../../modules/media/delivery-profile.js';

void test('allows product and homepage wide immutable media derivatives', () => {
  for (const value of [
    'webp-320',
    'webp-480',
    'jpeg-1280',
    'png-640',
    'home-wide-webp-1280',
    'home-wide-jpeg-960',
  ])
    assert.equal(validPublicMediaProfile(value), true, value);
});
void test('rejects traversal, unsupported formats and malformed derivatives', () => {
  for (const value of [
    '../webp-320',
    'home-wide-png-960',
    'home-wide-webp-1280/secret',
    'webp-',
    'home-wide-webp-0x32',
  ])
    assert.equal(validPublicMediaProfile(value), false, value);
});
