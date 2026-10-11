import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeArticleSlug } from '../../modules/content/application.js';

test('WordPress article slugs normalize Persian and Arabic numerals before lookup', () => {
  const imported = 'فواید-امگا3-کپسول-امگا3-کیمیاگر-طوس';
  assert.equal(normalizeArticleSlug('فواید-امگا3-کپسول-امگا۳-کیمیاگر-طوس'), imported);
  assert.equal(normalizeArticleSlug('فواید-امگا٣-کپسول-امگا۳-کیمیاگر-طوس'), imported);
});

test('Arabic kaf and yeh map to Persian equivalents without altering canonical slugs', () => {
  assert.equal(normalizeArticleSlug('كيميا'), 'کیمیا');
  assert.equal(normalizeArticleSlug('کیمیاگر-طوس'), 'کیمیاگر-طوس');
});
