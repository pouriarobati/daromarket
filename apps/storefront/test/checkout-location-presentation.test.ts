import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const form = readFileSync('src/cart/CheckoutForm.tsx', 'utf8');
await test('delivery form has no geolocation capture and keeps coordinates optional', () => {
  assert.doesNotMatch(form, /navigator.geolocation|captureDeliveryLocation|موقعیت مکانی تحویل/);
  assert.match(form, /latitude: null/);
  assert.match(form, /longitude: null/);
});
