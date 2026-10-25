import assert from 'node:assert/strict';
import test from 'node:test';
import { document } from '@daromarket/api-contracts';
import { validateExternalTargetUrl } from '../../modules/merchandising/application.js';

await test('merchandising accepts only safe HTTPS destinations for external links', () => {
  for (const valid of [
    'https://example.com/',
    'https://example.com/path?utm_source=home&utm_campaign=landing',
    'https://www.example.com/a%20b',
  ])
    assert.doesNotThrow(() => validateExternalTargetUrl(valid));

  for (const invalid of [
    'http://example.com/',
    'javascript:alert(1)',
    '//example.com/',
    'https://user:password@example.com/',
    'https://localhost/',
    'https://test.localhost/',
    'https://example.com/\n',
    'https://example.com/\\foo',
    '',
  ])
    assert.throws(() => validateExternalTargetUrl(invalid));
});

await test('banner and landing admin contracts expose external links and visual background', () => {
  const schemas = document.components.schemas;
  for (const name of [
    'MerchandisingBannerCreate',
    'MerchandisingBannerPatch',
    'MerchandisingBannerAdmin',
  ] as const) {
    assert.ok(schemas[name].properties.openInNewTab);
  }
  for (const name of [
    'MerchandisingLandingCreate',
    'MerchandisingLandingPatch',
    'MerchandisingLandingAdmin',
  ] as const) {
    assert.ok(schemas[name].properties.displayStyle);
    assert.ok(schemas[name].properties.backgroundType);
    assert.ok(schemas[name].properties.gradientFrom);
    assert.ok(schemas[name].properties.gradientTo);
    assert.ok(schemas[name].properties.gradientAngle);
  }
  for (const name of ['MerchandisingLandingItemWrite', 'MerchandisingLandingItemAdmin'] as const) {
    assert.deepEqual(schemas[name].properties.targetType.enum, [
      'brand',
      'category',
      'subcategory',
      'product_collection',
      'external',
    ]);
    assert.ok(schemas[name].properties.targetUrl);
    assert.ok(schemas[name].properties.openInNewTab);
    assert.equal(
      schemas[name].properties.background.$ref,
      '#/components/schemas/LandingItemBackground',
    );
  }
  assert.equal(
    schemas.HomeLandingView.properties.background.$ref,
    '#/components/schemas/LandingItemBackground',
  );
  assert.ok(schemas.MerchandisingLandingItemAdmin.required.includes('background'));
  assert.ok(schemas.HomeLandingView.required.includes('background'));
  assert.ok(
    !(schemas.MerchandisingLandingItemWrite.required as readonly string[]).includes('background'),
  );
  assert.deepEqual(schemas.LandingItemBackground.properties.backgroundType.enum, [
    'none',
    'solid',
    'linear_gradient',
    'radial_gradient',
  ]);
});
