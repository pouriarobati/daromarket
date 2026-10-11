import assert from 'node:assert/strict';
import test from 'node:test';
import { storefrontMetadataBase } from '../src/config/server.ts';

await test('metadata origin stays inside Storefront config and defaults to canonical Daromarket', () => {
  assert.equal(storefrontMetadataBase({}).origin, 'https://daromarket.com');
  assert.equal(
    storefrontMetadataBase({ DARO_PUBLIC_ORIGIN: 'https://staging.daromarket.example' }).origin,
    'https://staging.daromarket.example',
  );
  assert.throws(
    () => storefrontMetadataBase({ DARO_PUBLIC_ORIGIN: 'javascript:alert(1)' }),
    /Invalid DARO_PUBLIC_ORIGIN/,
  );
  assert.throws(
    () => storefrontMetadataBase({ DARO_PUBLIC_ORIGIN: 'https://daromarket.com/other' }),
    /Invalid DARO_PUBLIC_ORIGIN/,
  );
});
