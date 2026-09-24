import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../foundation/domain-error.js';
import {
  normalizeRequiredText,
  parseInstant,
  preferPromotion,
  promotionPhase,
  validatePromotionWindow,
} from '../../modules/promotion/policy.js';

await test('promotion text normalization rejects blank and oversized values', () => {
  assert.equal(normalizeRequiredText('  DaroTime  ', 20), 'DaroTime');
  assert.throws(() => normalizeRequiredText('   ', 20), DomainError);
  assert.throws(() => normalizeRequiredText('x'.repeat(21), 20), DomainError);
});

await test('promotion window validation is strict and rejects invalid instants', () => {
  assert.doesNotThrow(() =>
    validatePromotionWindow('2026-09-24T12:00:00.000Z', '2026-09-24T13:00:00.000Z'),
  );
  assert.throws(() =>
    validatePromotionWindow('2026-09-24T13:00:00.000Z', '2026-09-24T13:00:00.000Z'),
  );
  assert.throws(() => parseInstant('not-a-date'), DomainError);
});

await test('promotion phase is deterministic at interval boundaries', () => {
  const starts = new Date('2026-09-24T12:00:00.000Z');
  const ends = new Date('2026-09-24T13:00:00.000Z');
  assert.equal(promotionPhase('draft', starts, ends, starts), 'draft');
  assert.equal(promotionPhase('retired', starts, ends, starts), 'retired');
  assert.equal(
    promotionPhase('active', starts, ends, new Date('2026-09-24T11:59:59.999Z')),
    'scheduled',
  );
  assert.equal(promotionPhase('active', starts, ends, starts), 'running');
  assert.equal(promotionPhase('active', starts, ends, ends), 'expired');
});

await test('overlap policy chooses lowest payable price then earliest expiry then stable id', () => {
  const current = {
    promotionId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    effectiveSellingMinor: '9000',
    endsAt: '2026-09-24T15:00:00.000Z',
  };
  assert.equal(
    preferPromotion(current, {
      promotionId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      effectiveSellingMinor: '8990',
      endsAt: '2026-09-24T16:00:00.000Z',
    }),
    true,
  );
  assert.equal(
    preferPromotion(current, {
      promotionId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      effectiveSellingMinor: '9000',
      endsAt: '2026-09-24T14:00:00.000Z',
    }),
    true,
  );
  assert.equal(
    preferPromotion(current, {
      promotionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      effectiveSellingMinor: '9000',
      endsAt: current.endsAt,
    }),
    true,
  );
  assert.equal(
    preferPromotion(current, {
      promotionId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      effectiveSellingMinor: '9010',
      endsAt: '2026-09-24T13:00:00.000Z',
    }),
    false,
  );
});
