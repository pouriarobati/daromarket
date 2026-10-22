import test from 'node:test';
import assert from 'node:assert/strict';
import { latinDigits, validMobile } from '../src/ui/form-validation.ts';

await test('mobile validation accepts Persian and Arabic digits before requesting OTP', () => {
  for (const mobile of ['۰۹۱۲۱۲۳۴۵۶۷', '٠٩١٢١٢٣٤٥٦٧', '+۹۸۹۱۲۱۲۳۴۵۶۷', '00989121234567'])
    assert.equal(validMobile(mobile), true, mobile);
  for (const mobile of ['', '123', '0912123456', '091212345678', '02112345678', '<09121234567>'])
    assert.equal(validMobile(mobile), false, mobile);
  assert.equal(latinDigits('کد ۱۲٣'), 'کد 123');
});
