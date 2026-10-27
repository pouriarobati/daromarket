import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

await test('SEO editor treats rendered fallback as preview, not an explicit metadata override', () => {
  const source = readFileSync('src/seo/SeoControlCenter.tsx', 'utf8');
  assert.match(source, /defaultValue=\{selected\.title \?\? ''\}/);
  assert.match(source, /defaultValue=\{selected\.description \?\? ''\}/);
  assert.match(source, /placeholder=\{metadata\.title\}/);
  assert.match(source, /placeholder=\{metadata\.description\}/);
  assert.match(source, /!item\.metadataVersion/);
  assert.doesNotMatch(source, /defaultValue=\{metadata\.(title|description)/);
});

await test('SEO health dashboard distinguishes technical defects from editorial improvements', () => {
  const source = readFileSync('src/seo/SeoHealthDashboard.tsx', 'utf8');
  assert.match(source, /وضعیت فنی SEO/);
  assert.match(source, /فرصت‌های بهبود محتوای SEO/);
  assert.match(source, /technicalFindings/);
  assert.match(source, /contentWarnings/);
  assert.match(source, /Routeهای دارای خطای فنی/);
  assert.match(source, /خطاهای فنی \(پیش‌فرض\)/);
});
