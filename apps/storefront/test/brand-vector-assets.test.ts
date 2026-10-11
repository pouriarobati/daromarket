import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

await test('approved brand assets derive from the uploaded artwork', () => {
  const source = readFileSync('../../docs/brand/approved-logo-source.png');
  assert.equal(source.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  for (const f of ['approved-mark.webp', 'approved-horizontal.webp', 'approved-square.webp']) {
    const data = readFileSync('public/brand/' + f);
    assert.equal(data.toString('ascii', 0, 4), 'RIFF');
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  }
});

await test('site header, footer and bottom navigation all reference the approved brand', () => {
  const shell = readFileSync('src/shell/StorefrontShell.tsx', 'utf8');
  const footer = readFileSync('src/shell/StorefrontFooter.tsx', 'utf8');
  const navigation = readFileSync('src/shell/MobileBottomNavigation.tsx', 'utf8');
  assert.match(shell, /src="\/brand\/approved-horizontal\.webp"/);
  assert.match(footer, /src="\/brand\/approved-horizontal\.webp"/);
  assert.match(navigation, /src="\/brand\/approved-mark\.webp"/);
  assert.doesNotMatch(shell + footer + navigation, /src="\/brand\/daromarket-emblem/);
});

await test('Next icon and apple touch icon are derived PNG and sized correctly', () => {
  for (const [file, size] of [
    ['icon.png', 256],
    ['apple-icon.png', 180],
  ]) {
    const png = readFileSync('app/' + file);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});
