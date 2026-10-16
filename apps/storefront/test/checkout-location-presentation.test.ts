import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const form = readFileSync('src/cart/CheckoutForm.tsx', 'utf8');
const css = readFileSync('src/cart/cart.css', 'utf8');

await test('Checkout location is optional, accessible and uses shared button styling', () => {
  const section = form.match(
    /<section\s+className="checkout-form__location"[\s\S]*?<\/section>/,
  )?.[0];
  assert.ok(section, 'location panel should be a labelled section');
  assert.match(section, /aria-labelledby="checkout-location-heading"/);
  assert.match(
    section,
    /className="ui-button ui-button--secondary checkout-form__location-action"/,
  );
  assert.match(section, /aria-describedby="checkout-location-description"/);
  assert.match(section, /<span>اختیاری<\/span>/);
  assert.match(section, /locationState === 'loading'/);
  assert.match(section, /aria-busy=\{locationState === 'loading'\}/);
  assert.match(section, /role="status"/);
  assert.doesNotMatch(section, /className="button"/);
  assert.match(css, /\.checkout-form__location-action\s*\{[\s\S]*?min-block-size: 3rem;/);
  assert.match(
    css,
    /@media \(max-width: 48rem\)\s*\{\s*\.checkout-form__location-action\s*\{\s*inline-size: 100%/,
  );
});

await test('Geolocation requires explicit user activation, never blocks postal checkout', () => {
  assert.match(form, /onClick=\{captureDeliveryLocation\}/);
  assert.match(form, /getCurrentPosition\(/);
  assert.match(form, /latitude: coordinates\?\.latitude \?\? null/);
  assert.match(form, /longitude: coordinates\?\.longitude \?\? null/);
  assert.match(form, /ثبت موقعیت برای ارسال با پست الزامی نیست/);
  assert.match(
    form,
    /coordinates\s*\?\s*'دریافت موقعیت جدید انجام نشد؛ موقعیت ثبت‌شده قبلی حفظ شد.'/,
  );
  assert.match(css, /\.checkout-form__location-status\[data-state='error'\]/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

await test('Only Checkout receives first-party geolocation permission policy', () => {
  const config = readFileSync('next.config.ts', 'utf8');
  assert.match(config, /source: '\/:path\*'/);
  assert.match(config, /geolocation=\(\)/);
  assert.match(config, /source: '\/checkout\/:path\*'/);
  assert.match(config, /geolocation=\(self\)/);
});
