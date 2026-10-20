import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { adminMediaUrl } from '../src/media-url.js';

const path = '/api/v1/media/63c33036-95e4-44da-8cbb-5025d6a10144/1/webp-1280';

await test('Admin CSP allows only same-origin remote media and local file previews', () => {
  const server = readFileSync('../../scripts/foundation/serve-admin.mjs', 'utf8');
  assert.match(server, /img-src 'self' blob:/);
  assert.doesNotMatch(server, /img-src[^;]*https?:/);
});

await test('Admin media thumbnails use the same-origin public media proxy', () => {
  assert.equal(adminMediaUrl('http://localhost:3100' + path), path);
  assert.equal(adminMediaUrl('https://media.example.com' + path), path);
  assert.equal(adminMediaUrl(path), path);
});

await test('Admin media normalization does not rewrite unrelated or unsafe URLs', () => {
  assert.equal(adminMediaUrl('blob:http://localhost:4173/abc'), 'blob:http://localhost:4173/abc');
  assert.equal(
    adminMediaUrl('https://media.example.com/image.jpg'),
    'https://media.example.com/image.jpg',
  );
  assert.equal(
    adminMediaUrl('http://localhost:3100' + path + '?download=1'),
    'http://localhost:3100' + path + '?download=1',
  );
  assert.equal(
    adminMediaUrl('http://localhost:3100/api/v1/media/invalid/1/webp-1280'),
    'http://localhost:3100/api/v1/media/invalid/1/webp-1280',
  );
  assert.equal(adminMediaUrl('javascript:alert(1)'), 'javascript:alert(1)');
});
