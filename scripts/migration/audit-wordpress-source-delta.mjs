import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}
function canonicalSlug(slug) {
  if (typeof slug !== 'string' || !slug) throw new Error('Invalid Blog slug');
  return decodeURIComponent(slug).normalize('NFC').toLowerCase();
}
function uniquePosts(posts, label) {
  if (!Array.isArray(posts)) throw new Error(label + ' posts must be an array');
  const map = new Map();
  for (const post of posts) {
    if (!Number.isSafeInteger(post?.id) || post.id <= 0 || map.has(post.id))
      throw new Error(label + ' duplicate/invalid Post ID');
    map.set(post.id, post);
  }
  return map;
}
export function compareBlogSources(snapshotPosts, livePosts) {
  const before = uniquePosts(snapshotPosts, 'Snapshot');
  const after = uniquePosts(livePosts, 'Live');
  const ids = (rows) => rows.map((post) => post.id).sort((a, b) => a - b);
  const added = ids([...after.values()].filter((post) => !before.has(post.id)));
  const removed = ids([...before.values()].filter((post) => !after.has(post.id)));
  const modified = ids(
    [...after.values()].filter((post) => {
      const original = before.get(post.id);
      return (
        original &&
        (post.modified_gmt !== original.modified_gmt ||
          canonicalSlug(post.slug) !== canonicalSlug(original.slug))
      );
    }),
  );
  return {
    readOnly: true,
    snapshotCount: before.size,
    liveCount: after.size,
    added,
    removed,
    modified,
    passed: added.length === 0 && removed.length === 0 && modified.length === 0,
  };
}
function ignoredOutput(filename) {
  const output = path.resolve(filename);
  const parent = path.resolve(root, '.local');
  const rel = path.relative(parent, output);
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel))
    throw new Error('Output must be a distinct path within this worktree .local');
  return output;
}
async function run() {
  const snapshot = argument('--snapshot');
  const filename = argument('--output');
  if (!snapshot || !filename) throw new Error('Require --snapshot and --output');
  const output = ignoredOutput(filename);
  const source = path.resolve(snapshot);
  if (output.startsWith(source + path.sep))
    throw new Error('Do not write audit artifacts into the immutable source snapshot');
  const original = (await fs.readFile(path.join(source, 'posts.jsonl'), 'utf8'))
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse);
  const base = new URL('https://daromarket.com/wp-json/wp/v2/posts');
  base.searchParams.set('status', 'publish');
  base.searchParams.set('per_page', '100');
  base.searchParams.set('_fields', 'id,modified_gmt,slug,link');
  const live = [];
  let totalPages;
  for (let page = 1; page <= 20; page++) {
    base.searchParams.set('page', String(page));
    const response = await fetch(base, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw new Error('WordPress read-only list HTTP ' + response.status);
    const declaredPages = Number(response.headers.get('x-wp-totalpages'));
    if (Number.isSafeInteger(declaredPages) && declaredPages >= 1) {
      if (totalPages !== undefined && totalPages !== declaredPages)
        throw new Error('Source page count changed during capture; retry later');
      totalPages = declaredPages;
      if (totalPages > 20) throw new Error('Blog corpus exceeds bounded read limit');
    }
    const items = await response.json();
    if (!Array.isArray(items) || !items.length) throw new Error('Unexpected empty WordPress page');
    live.push(...items);
    if (totalPages !== undefined ? page === totalPages : items.length < 100) {
      const report = {
        checkedAt: new Date().toISOString(),
        origin: 'https://daromarket.com',
        ...compareBlogSources(original, live),
      };
      await fs.mkdir(path.dirname(output), { recursive: true });
      await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n', {
        flag: 'wx',
        mode: 0o600,
      });
      console.log(JSON.stringify(report, null, 2));
      if (!report.passed) process.exitCode = 2;
      return;
    }
  }
  throw new Error('Live WordPress pagination did not terminate within safe bounds');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  run().catch((error) => {
    console.error(error?.message ?? String(error));
    process.exitCode = 1;
  });
