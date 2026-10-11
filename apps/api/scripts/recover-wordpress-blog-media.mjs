import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const snapshot = path.resolve(process.argv[2] || '.local/migration/wordpress-blog/2026-10-11');
const readJsonl = async (name) =>
  (await fs.readFile(path.join(snapshot, name), 'utf8')).trim().split(/\r?\n/).map(JSON.parse);
const [errors, posts] = await Promise.all([
  readJsonl('media-errors.jsonl'),
  readJsonl('posts.jsonl'),
]);
const sourcePost = posts.find((p) => p.id === 5892);
if (!sourcePost || errors.length !== 3)
  throw new Error('Source evidence differs: manual re-review required');
const directory = path.join(snapshot, 'recovered-media');
await fs.mkdir(directory, { recursive: true });
const rows = [];
for (const error of errors) {
  const failed = new URL(error.url);
  if (
    failed.origin !== 'https://daromarket.com' ||
    !failed.pathname.startsWith('/wp-content/uploads/2021/05/')
  )
    throw new Error('Unexpected missing asset URL');
  const alias = 'https://seebmagazine.com' + decodeURI(failed.pathname);
  if (!sourcePost.content.rendered.includes(alias))
    throw new Error('Image is not explicitly linked by WordPress post 5892: ' + alias);
  const response = await fetch(alias, { signal: AbortSignal.timeout(20000) });
  if (
    !response.ok ||
    new URL(response.url).hostname !== 'seebmagazine.com' ||
    !response.headers.get('content-type')?.startsWith('image/jpeg')
  )
    throw new Error('Recovery source unavailable or unexpected: ' + alias + ' ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  const dim = await sharp(bytes).metadata();
  if (bytes.length > 10485760 || !dim.width || !dim.height || dim.width < 100 || dim.height < 100)
    throw new Error('Invalid recovered image: ' + alias);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const file = 'recovered-media/' + sha256 + '.jpg';
  await fs.writeFile(path.join(snapshot, file), bytes);
  rows.push({
    url: error.url,
    alias,
    file,
    bytes: bytes.length,
    sha256,
    sourceArticleId: 5892,
    recoveredFrom: response.url,
    width: dim.width,
    height: dim.height,
  });
}
await fs.writeFile(
  path.join(snapshot, 'media-recovery.jsonl'),
  rows.map((x) => JSON.stringify(x)).join('\n') + '\n',
);
console.log(
  JSON.stringify(
    {
      recovered: rows.length,
      source: 'original WordPress article 5892 data-src/data-srcset',
      assets: rows.map((x) => ({ url: x.url, sha256: x.sha256, width: x.width, height: x.height })),
    },
    null,
    2,
  ),
);
