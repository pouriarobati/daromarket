import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GeoLocationFields } from '../src/geo/GeoLocationFields.js';

await test('geo location fields use native cascading selects without city search', () => {
  const markup = renderToStaticMarkup(createElement(GeoLocationFields));

  assert.match(markup, /name="provinceId"/);
  assert.match(markup, /name="cityId"/);
  assert.match(markup, /autoComplete="address-level1"/);
  assert.match(markup, /autoComplete="address-level2"/);
  assert.doesNotMatch(markup, /type="search"/);
  assert.doesNotMatch(markup, /geo-city-search/);
  assert.match(markup, /geo-select-chevron/);

  const citySelect = markup.match(/<select[^>]*name="cityId"[^>]*>/)?.[0] ?? '';
  assert.match(citySelect, /disabled=""/);
});
