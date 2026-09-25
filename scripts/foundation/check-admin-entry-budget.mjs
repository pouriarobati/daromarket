import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const dist = resolve(repositoryRoot, 'apps/admin/dist');
const html = await readFile(resolve(dist, 'index.html'), 'utf8');
const match = html.match(/<script[^>]+type="module"[^>]+src="([^"]+\.js)"/);

if (!match) throw new Error('Admin entry script was not found in dist/index.html');

const relative = match[1].replace(/^\//, '');
const entry = resolve(dist, relative);
const bytes = (await stat(entry)).size;
const budget = 450 * 1024;
const kib = (bytes / 1024).toFixed(1);

if (bytes > budget)
  throw new Error(`Admin entry bundle ${kib} KiB exceeds the 450 KiB performance budget`);

console.log(`Admin entry bundle: ${kib} KiB (budget: 450 KiB)`);
