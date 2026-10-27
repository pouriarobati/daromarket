import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dependencies = process.env.DARO_IMAGE_DEPENDENCY_ROOT || repo;
const requireApi = createRequire(path.join(dependencies, 'apps/api/package.json'));
const sharp = requireApi('sharp');
const index = process.argv.indexOf('--assets');
assert.ok(index >= 0 && process.argv[index + 1], 'Supply --assets directory');
const dir = path.resolve(process.argv[index + 1]);
const manifest = JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8'));
assert.equal(manifest.length, 25);
assert.equal(new Set(manifest.map((x) => x.name)).size, 25);
assert.equal(new Set(manifest.map((x) => x.filename)).size, 25);

for (const { name, filename, contentType } of manifest) {
  const filepath = path.join(dir, filename);
  const bytes = await fs.readFile(filepath);
  const image = sharp(bytes);
  const metadata = await image.metadata();
  assert.equal(contentType, 'image/webp');
  assert.equal(metadata.format, 'webp', name);
  assert.equal(metadata.width, 512, name);
  assert.equal(metadata.height, 512, name);
  assert.equal(metadata.hasAlpha, true, `${name}: backdrop must be transparent`);
  assert.ok(
    bytes.length >= 1500 && bytes.length < 250_000,
    `${name}: unexpected size ${bytes.length}`,
  );
  const corner = await image
    .extract({ left: 0, top: 0, width: 1, height: 1 })
    .ensureAlpha()
    .raw()
    .toBuffer();
  assert.equal(corner[3], 0, `${name}: top-left pixel must be fully transparent`);
}
console.log(
  `PASS: all ${manifest.length} images are distinct, 512px, WebP-alpha with transparent corners.`,
);
