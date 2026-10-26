import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { CommerceError } from '@daromarket/api-client';
import { adminErrorText, describeAdminError } from '../src/errors/admin-errors.js';

await test('Admin errors explain how to resolve a banner-media validation failure', () => {
  const error = new CommerceError(409, 'Conflict', 'req-123', {
    reasonCode: 'BannerMediaRequired',
  });
  const detail = describeAdminError(error);
  assert.match(detail.message, /بنر/);
  assert.match(detail.nextStep ?? '', /تصویر/);
  assert.equal(detail.requestId, 'req-123');
  assert.equal(detail.code, 'Conflict');
  assert.doesNotMatch(adminErrorText(error), /Conflict|req-123/);
});

await test('Admin error details retain a safe field identifier for focus management', () => {
  const detail = describeAdminError(
    new CommerceError(400, 'ValidationError', 'req-200', {
      field: 'weightGrams',
      reasonCode: 'ShippingWeightRequiredForProductEdit',
    }),
  );
  assert.equal(detail.field, 'weightGrams');
  assert.match(detail.message, /وزن/);
  assert.match(detail.nextStep ?? '', /صفر/);
  assert.equal(
    describeAdminError(
      new CommerceError(400, 'ValidationError', 'req-200', { field: '<script>alert(1)</script>' }),
    ).field,
    null,
  );
});

await test('Expired sessions and permission errors have distinct remediation', () => {
  const auth = describeAdminError(new CommerceError(401, 'AuthenticationRequired', 'req-1'));
  const denied = describeAdminError(new CommerceError(403, 'PermissionDenied', 'req-2'));
  assert.match(auth.nextStep ?? '', /وارد/);
  assert.match(denied.nextStep ?? '', /مدیر/);
  assert.notEqual(auth.title, denied.title);
});

await test('Unexpected server failures include safe tracking details, not raw stack traces', () => {
  const error = new CommerceError(500, 'DatabaseConstraintFailed', 'req-500', {
    sql: 'DELETE FROM users',
  });
  const detail = describeAdminError(error);
  assert.match(detail.title, /سرویس/);
  assert.equal(detail.requestId, 'req-500');
  assert.equal(detail.code, 'DatabaseConstraintFailed');
  assert.match(adminErrorText(error), /req-500/);
  assert.doesNotMatch(adminErrorText(error), /DELETE|DatabaseConstraintFailed/);
});

await test('Network, timeout and unexpected coding failures have safe user-facing language', () => {
  const network = describeAdminError(new TypeError('Failed to fetch'));
  const timeout = describeAdminError(new Error('request aborted', { cause: 'secret' }));
  const abort = Object.assign(new Error('Abort operation'), { name: 'AbortError' });
  const unexpected = describeAdminError(new Error('password=secret, SQL failed'));
  assert.match(network.title, /ارتباط/);
  assert.match(describeAdminError(abort).title, /زمان/);
  assert.doesNotMatch(timeout.message, /request aborted|secret/);
  assert.doesNotMatch(unexpected.message, /password|SQL|secret/);
});

await test('Local image, banner and landing validation errors explain concrete next steps', () => {
  const expectations = [
    ['Invalid image', /PNG، JPEG یا WebP/, /فرمت و حجم/],
    ['Image required', /تصویر/, /بارگذاری/],
    ['Dynamic target required', /مقصد/, /انتخاب/],
    ['At least one item required', /لندینگ/, /آیتم/],
    ['Media permission required', /دسترسی/, /مدیر/],
    ['Media processing failed', /پردازش/, /دوباره/],
    ['Media processing pending', /پردازش/, /وضعیت تصویر/],
    ['Invalid slug', /اسلاگ/, /اصلاح/],
  ] as const;
  for (const [source, message, remediation] of expectations) {
    const detail = describeAdminError(new Error(source));
    assert.match(detail.message, message, source);
    assert.match(detail.nextStep ?? '', remediation, source);
    assert.equal(detail.requestId, null);
    assert.doesNotMatch(adminErrorText(new Error(source)), /Invalid|Media|slug|permission/i);
  }
});

await test('Form surfaces display actionable alerts and preserve entered values on errors', () => {
  const actionForm = readFileSync('src/forms/ActionForm.tsx', 'utf8');
  const adminForm = readFileSync('src/merchandising/AdminUi.tsx', 'utf8');
  const notice = readFileSync('src/errors/AdminErrorNotice.tsx', 'utf8');
  for (const source of [actionForm, adminForm]) {
    assert.match(source, /<AdminErrorNotice/);
    assert.match(source, /setFailure\(describeAdminError\(error\)\)/);
    assert.match(source, /aria-invalid/);
    assert.doesNotMatch(source, /form\.reset\(/);
  }
  assert.match(notice, /role="alert"/);
  assert.match(notice, /اطلاعات پیگیری برای پشتیبانی/);
});
