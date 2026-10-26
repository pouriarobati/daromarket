import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  SectionBackgroundPicker,
  type SectionBackground,
} from '../src/merchandising/SectionBackgroundPicker.js';
import { assertLinkTarget, UrlTargetPicker } from '../src/merchandising/LinkTargetPicker.js';

function renderBackground(value: SectionBackground): string {
  return renderToStaticMarkup(
    createElement(SectionBackgroundPicker, {
      value,
      onChange: () => undefined,
      title: 'پس‌زمینه کالکشن',
      previewLabel: 'Product Collection',
    }),
  );
}

const gradient: SectionBackground = {
  backgroundType: 'linear_gradient',
  backgroundColor: null,
  gradientFrom: '#123456',
  gradientTo: '#abcdef',
  gradientAngle: 42,
};

await test('shared background picker previews solid and both gradient kinds', () => {
  const linear = renderBackground(gradient);
  assert.match(linear, /linear-gradient\(42deg, #123456, #abcdef\)/);
  assert.match(linear, /رنگ شروع گرادیانت/);
  assert.match(linear, /رنگ پایان گرادیانت/);
  assert.match(linear, /زاویه گرادیانت/);
  assert.match(linear, /Product Collection/);

  const radial = renderBackground({ ...gradient, backgroundType: 'radial_gradient' });
  assert.match(radial, /radial-gradient\(circle, #123456, #abcdef\)/);
  assert.doesNotMatch(radial, /زاویه گرادیانت/);

  const solid = renderBackground({
    ...gradient,
    backgroundType: 'solid',
    backgroundColor: '#13579b',
  });
  assert.match(solid, /#13579b/);
  assert.doesNotMatch(solid, /رنگ شروع گرادیانت/);
});

await test('external target picker exposes HTTPS and new-tab controls', () => {
  const html = renderToStaticMarkup(
    createElement(UrlTargetPicker, {
      kind: 'external',
      onKindChange: () => undefined,
      value: 'https://example.com/shop',
      onValueChange: () => undefined,
      openInNewTab: true,
      onOpenInNewTab: () => undefined,
    }),
  );
  assert.match(html, /https:\/\/example.com\/shop/);
  assert.match(html, /type="url"/);
  assert.match(html, /تب جدید/);
});

await test('external links accept HTTPS and reject unsafe or malformed targets', () => {
  assert.doesNotThrow(() => assertLinkTarget('https://example.com/shop', 'external'));
  assert.doesNotThrow(() => assertLinkTarget('/category/sample', 'internal'));
  for (const target of [
    'http://example.com/',
    'javascript:alert(1)',
    'https://name:secret@example.com/',
    'https://localhost/',
    'https://sub.localhost/',
    'not a url',
  ]) {
    assert.throws(() => assertLinkTarget(target, 'external'), target);
  }
  assert.throws(() => assertLinkTarget('//example.com', 'internal'));
});
