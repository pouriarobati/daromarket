import test from 'node:test';
import assert from 'node:assert/strict';
import { latinDigits } from '../src/digits.js';

await test('Persian and Arabic-Indic digits become ASCII without changing other text', () => {
  assert.equal(latinDigits('۱۲۵۰۰۰'), '125000');
  assert.equal(latinDigits('٢٥٠٠٠٠'), '250000');
  assert.equal(latinDigits('۱2٣'), '123');
  assert.equal(latinDigits('12.5'), '12.5');
  assert.equal(latinDigits('-۵'), '-5');
  assert.equal(latinDigits(''), '');
});
