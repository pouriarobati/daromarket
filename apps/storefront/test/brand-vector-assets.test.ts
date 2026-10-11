import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const directory = 'public/brand/';
const variants = [
  'daromarket-emblem.svg',
  'daromarket-emblem-small.svg',
  'daromarket-emblem-mono-green.svg',
  'daromarket-emblem-mono-black.svg',
  'daromarket-emblem-reversed.svg',
] as const;

await test('production logo assets are self-contained vector files', () => {
  for (const filename of variants) {
    const svg = readFileSync(directory + filename, 'utf8');
    assert.match(svg, /^<svg\b/);
    assert.match(svg, /viewBox="0 0 128 128"/);
    assert.match(svg, /<circle\b/);
    assert.match(svg, /<path\b/);
    assert.doesNotMatch(
      svg,
      /<image\b|<script\b|foreignObject|data:image|(?:href|xlink:href)=["']https?:/i,
    );
  }
  const primary = readFileSync(directory + variants[0], 'utf8');
  const small = readFileSync(directory + variants[1], 'utf8');
  assert.match(primary, /#ED3542/);
  assert.match(small, /#ED3542/);
  assert.ok(small.length < primary.length, 'small emblem must remain simplified');
  assert.doesNotMatch(readFileSync(directory + variants[2], 'utf8'), /#ED3542/);
  assert.doesNotMatch(readFileSync(directory + variants[3], 'utf8'), /#ED3542/);
  assert.doesNotMatch(readFileSync(directory + variants[4], 'utf8'), /#ED3542/);
});

await test('header and footer use the full vector identity while mobile uses the small emblem', () => {
  const shell = readFileSync('src/shell/StorefrontShell.tsx', 'utf8');
  const footer = readFileSync('src/shell/StorefrontFooter.tsx', 'utf8');
  const navigation = readFileSync('src/shell/MobileBottomNavigation.tsx', 'utf8');
  assert.match(shell, /src="\/brand\/daromarket-emblem\.svg"/);
  assert.match(footer, /src="\/brand\/daromarket-emblem\.svg"/);
  assert.match(navigation, /src="\/brand\/daromarket-emblem-small\.svg"/);
  assert.match(shell, /shell-brand__wordmark/);
  assert.match(footer, /shell-footer__wordmark/);
  assert.match(navigation, /<span>دارومارکت<\/span>/);
});

await test('Next metadata icon matches the vector and Apple touch icon has valid dimensions', () => {
  assert.equal(
    readFileSync('app/icon.svg', 'utf8'),
    readFileSync(directory + 'daromarket-emblem-small.svg', 'utf8'),
  );
  const png = readFileSync('app/apple-icon.png');
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 180);
  assert.equal(png.readUInt32BE(20), 180);
});
