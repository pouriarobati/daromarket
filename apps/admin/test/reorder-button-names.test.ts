import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(dir, entry.name))
      : entry.name.endsWith('.tsx')
        ? [join(dir, entry.name)]
        : [],
  );
}

// Arrow-only buttons are announced as "up arrow"; each needs a name saying what moves where.
await test('arrow-only Admin buttons have an accessible name', () => {
  const unnamed: string[] = [];
  let arrows = 0;
  for (const file of sources('src')) {
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      if (!/^\s*[↑↓]\s*$/.test(line)) return;
      arrows += 1;
      let start = index;
      while (start > 0 && !lines[start]!.includes('<button')) start -= 1;
      if (!lines.slice(start, index).join('\n').includes('aria-label='))
        unnamed.push(file + ':' + (index + 1));
    });
  }
  assert.ok(arrows >= 16, 'expected the existing reorder controls to be scanned');
  assert.deepEqual(unnamed, []);
});
