import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../foundation/domain-error.js';
import {
  normalizeDecimalDigits,
  normalizeIranMobile,
  normalizeOtpCode,
} from '../../foundation/locale-input.js';

void test('Iranian numeric inputs normalize Persian, Arabic-Indic and ASCII digits identically', () => {
  assert.equal(normalizeDecimalDigits('۱۲۳٤٥6'), '123456');
  assert.equal(normalizeIranMobile('۰۹۱۲ ۳۴۵ ۶۷۸۹'), '09123456789');
  assert.equal(normalizeIranMobile('+۹۸۹۱۲۳۴۵۶۷۸۹'), '09123456789');
  assert.equal(normalizeIranMobile('00989123456789'), '09123456789');
  assert.equal(normalizeIranMobile('۹۸۹۱۲۳۴۵۶۷۸۹'), '09123456789');
  assert.equal(normalizeOtpCode('۱۲٣۴٥۶'), '123456');
});

void test('numeric input normalization remains strict after normalization', () => {
  assert.throws(() => normalizeIranMobile('۰۹۱۲۳۴۵۶۷۸'), DomainError);
  assert.throws(() => normalizeIranMobile('0912ABC6789'), DomainError);
  assert.throws(() => normalizeOtpCode('۱۲۳۴۵'), DomainError);
  assert.throws(() => normalizeOtpCode('۱۲۳۴۵A'), DomainError);
});
