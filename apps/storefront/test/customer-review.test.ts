import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDraft, reviewDraftError } from '../src/reviews/review-draft.ts';

const valid = { rating: 4, text: 'به موقع رسید و کیفیت خوبی داشت.', displayName: 'سارا' };

await test('a complete review draft has no error', () => {
  assert.equal(reviewDraftError(valid), null);
});

await test('review drafts use the same limits as the API', () => {
  assert.match(reviewDraftError({ ...valid, rating: 0 })!, /امتیاز/);
  assert.match(reviewDraftError({ ...valid, text: '   خوب   ' })!, /۱۰ نویسه/);
  assert.match(reviewDraftError({ ...valid, text: 'ب'.repeat(2001) })!, /۲۰۰۰/);
  assert.match(reviewDraftError({ ...valid, displayName: ' س ' })!, /نام نمایشی/);
  assert.match(reviewDraftError({ ...valid, displayName: 'س'.repeat(41) })!, /نام نمایشی/);
  assert.equal(reviewDraftError({ ...valid, text: 'ب'.repeat(2000) }), null);
});

await test('drafts are trimmed and names collapse inner whitespace before sending', () => {
  assert.deepEqual(
    normalizeDraft({ rating: 5, text: ' خیلی خوب بود\r\n ', displayName: ' سارا   م ' }),
    {
      rating: 5,
      text: 'خیلی خوب بود',
      displayName: 'سارا م',
    },
  );
});
