import assert from 'node:assert/strict';
import test from 'node:test';
import { backInStockCooldownHours, contactHint } from '../../modules/back-in-stock/application.js';

await test('back-in-stock contact hint reveals only the final four verified-mobile digits', () => {
  assert.equal(contactHint('09121234567'), '••••4567');
  assert.equal(contactHint('1234'), '••••');
});

await test('back-in-stock cooldown is explicit and bounded', () => {
  assert.equal(backInStockCooldownHours, 6);
  assert.ok(backInStockCooldownHours >= 1 && backInStockCooldownHours <= 24);
});
