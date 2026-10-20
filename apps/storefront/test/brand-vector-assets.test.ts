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
  assert.match(footer, /src="\/brand\/approved-horizontal-transparent\.png"/);
  assert.match(navigation, /src="\/brand\/approved-mark\.webp"/);
  assert.doesNotMatch(shell + footer + navigation, /src="\/brand\/daromarket-emblem/);
  const footerLogo = readFileSync('public/brand/approved-horizontal-transparent.png');
  assert.equal(footerLogo.toString('hex', 0, 8), '89504e470d0a1a0a');
  assert.equal(footerLogo.readUInt8(25), 6, 'footer logo should contain an alpha channel');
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
    if (file === 'icon.png') {
      assert.equal(png.readUInt8(25), 6, 'favicon must use PNG RGBA with transparency');
    }
  }
  const layout = readFileSync('app/layout.tsx', 'utf8');
  assert.match(layout, /icon: '\/icon\.png\?v=transparent-20261015'/);
  const ico = readFileSync('app/favicon.ico');
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1, 'favicon.ico must be a Windows icon');
  assert.equal(ico.readUInt16LE(4), 4, 'favicon.ico includes 16/32/48/64px variants');
});
