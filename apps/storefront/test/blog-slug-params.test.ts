import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeBlogSlugParam } from '../src/content/blogSlug.ts';

test('Persian route params arrive encoded or decoded and are decoded only once for API clients', () => {
  const slug = 'هرآنچه-که-درباره-ویتامین-c-باید-بدانید';
  assert.equal(decodeBlogSlugParam(slug), slug);
  assert.equal(decodeBlogSlugParam(encodeURIComponent(slug)), slug);
  const encoded = encodeURIComponent(decodeBlogSlugParam(encodeURIComponent(slug)));
  assert.equal(encoded, encodeURIComponent(slug));
  assert.ok(encoded.length > 100, 'exercise long encoded Fastify route');
});

test('reject malicious, oversized and malformed blog route segments', () => {
  for (const invalid of ['%', '', 'a%2Fb', '%5C', 'x'.repeat(181), 'a'.repeat(2049)]) {
    assert.throws(() => decodeBlogSlugParam(invalid), URIError);
  }
});
