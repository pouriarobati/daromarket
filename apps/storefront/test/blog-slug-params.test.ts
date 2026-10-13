import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeBlogSlugParam } from '../src/content/blogSlug.ts';

await test('encoded Persian route slugs decode exactly once', () => {
  const slug = 'هرآنچه-که-درباره-ویتامین-c-باید-بدانید';
  assert.equal(decodeBlogSlugParam(slug), slug);
  assert.equal(decodeBlogSlugParam(encodeURIComponent(slug)), slug);
  assert.equal(
    encodeURIComponent(decodeBlogSlugParam(encodeURIComponent(slug))),
    encodeURIComponent(slug),
  );
});
await test('invalid blog slugs are rejected', () => {
  for (const value of ['%', '', 'a%2Fb', '%5C', 'x'.repeat(181), 'a'.repeat(2049)]) {
    assert.throws(() => decodeBlogSlugParam(value), URIError);
  }
});
