import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const arg = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
};
const flag = (name) => process.argv.includes(name);
const origin = 'https://daromarket.com';
const timeout = 30000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sourceUrl(route, params = {}) {
  const url = new URL(route, origin);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
  return url.toString();
}

async function request(url, attempts = 4) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        headers: {
          accept: 'application/json, text/html;q=0.8',
          'user-agent': 'DaromarketBlogMigration/1.0',
        },
        signal: AbortSignal.timeout(timeout),
      });
      if (response.ok) return response;
      if (
        attempt === attempts - 1 ||
        ![408, 425, 429, 500, 502, 503, 504].includes(response.status)
      )
        throw new Error('Source HTTP ' + response.status + ' for ' + new URL(url).pathname);
    } catch (error) {
      if (attempt === attempts - 1) throw error;
    }
    await sleep(600 * 2 ** attempt);
  }
  throw new Error('Unreachable');
}

async function page(kind, pageNumber, perPage = 25) {
  const response = await request(
    sourceUrl('/wp-json/wp/v2/' + kind, {
      per_page: perPage,
      page: pageNumber,
      orderby: 'id',
      order: 'asc',
      _embed: '1',
    }),
  );
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('Expected array for ' + kind);
  return {
    rows,
    total: Number(response.headers.get('x-wp-total')),
    pages: Number(response.headers.get('x-wp-totalpages')),
  };
}

async function downloadCollection(kind, directory) {
  const first = await page(kind, 1);
  if (!Number.isSafeInteger(first.total) || !Number.isSafeInteger(first.pages))
    throw new Error(kind + ': missing pagination headers');
  const rows = [...first.rows];
  let previous = rows.at(-1)?.id ?? 0;
  for (let index = 2; index <= first.pages; index++) {
    const batch = await page(kind, index);
    if (batch.total !== first.total || batch.pages !== first.pages)
      throw new Error(kind + ' changed during capture; repeat after editorial freeze');
    if (batch.rows.length && batch.rows[0].id <= previous)
      throw new Error(kind + ': unstable ID order at page ' + index);
    rows.push(...batch.rows);
    previous = batch.rows.at(-1)?.id ?? previous;
  }
  if (rows.length !== first.total || new Set(rows.map((row) => row.id)).size !== first.total)
    throw new Error(kind + ': total/unique reconciliation failed');
  await writeJsonl(path.join(directory, kind + '.jsonl'), rows);
  process.stdout.write(kind + ': ' + rows.length + '/' + first.total + '\n');
  return rows;
}

async function writeJsonl(file, rows) {
  const partial = file + '.partial';
  await fs.writeFile(
    partial,
    rows.map((row) => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : ''),
  );
  await fs.rename(partial, file);
}

const entityDecode = (v) =>
  v
    .replace(/&amp;/g, '&')
    .replace(/&#038;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
function attrs(tag) {
  const result = {};
  const rx = /([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  for (const item of tag.matchAll(rx))
    result[item[1].toLowerCase()] = entityDecode(item[2] ?? item[3] ?? item[4]);
  return result;
}
export function parseHead(html) {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1];
  if (!head) throw new Error('Missing HTML head; cannot validate SEO metadata');
  const metas = [];
  for (const item of head.matchAll(/<meta\b[^>]*>/gi)) metas.push(attrs(item[0]));
  const links = [];
  for (const item of head.matchAll(/<link\b[^>]*>/gi)) links.push(attrs(item[0]));
  const jsonLd = [];
  for (const item of head.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    jsonLd.push(item[1]);
  }
  return {
    headHtml: head,
    title: entityDecode(head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? ''),
    metas,
    links,
    jsonLd,
    description: metas.find((meta) => meta.name?.toLowerCase() === 'description')?.content ?? null,
    canonical: links.find((link) => link.rel?.toLowerCase() === 'canonical')?.href ?? null,
    robots: metas.find((meta) => meta.name?.toLowerCase() === 'robots')?.content ?? null,
    ogTitle: metas.find((meta) => meta.property?.toLowerCase() === 'og:title')?.content ?? null,
    ogDescription:
      metas.find((meta) => meta.property?.toLowerCase() === 'og:description')?.content ?? null,
    ogImage: metas.find((meta) => meta.property?.toLowerCase() === 'og:image')?.content ?? null,
  };
}

export function collectMediaUrls(post, seo) {
  const sources = [
    post.content?.rendered ?? '',
    post.excerpt?.rendered ?? '',
    post._embedded?.['wp:featuredmedia']?.[0]?.source_url ?? '',
    seo?.ogImage ?? '',
  ].join('\n');
  const urls = new Set();
  const regex =
    /(?:https?:\\?\/\\?\/daromarket\.com)?\\?\/wp-content\\?\/uploads\\?\/[^\s"'<>\\)]+/gi;
  for (const item of sources.matchAll(regex)) {
    try {
      const raw = entityDecode(item[0])
        .replaceAll('\\/', '/')
        .replace(/[,;]+$/, '');
      const url = new URL(raw, origin);
      if (url.origin === origin && url.pathname.startsWith('/wp-content/uploads/')) {
        url.search = '';
        url.hash = '';
        urls.add(url.href);
      }
    } catch {
      /* Report only valid public media URLs. */
    }
  }
  return [...urls].sort();
}

async function concurrent(items, n, fn) {
  let offset = 0;
  const values = new Array(items.length);
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (offset < items.length) {
        const index = offset++;
        values[index] = await fn(items[index], index);
      }
    }),
  );
  return values;
}

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}
async function hashFile(file) {
  return sha256(await fs.readFile(file));
}
function safeAssetName(url) {
  const parsed = new URL(url);
  const ext = path.posix.extname(parsed.pathname).toLowerCase();
  return sha256(url).slice(0, 32) + (ext.match(/^\.[a-z0-9]{1,8}$/) ? ext : '.bin');
}

async function captureImages(urls, directory) {
  await fs.mkdir(path.join(directory, 'media'), { recursive: true });
  const results = await concurrent(urls, 5, async (url, i) => {
    const filename = safeAssetName(url);
    const filepath = path.join(directory, 'media', filename);
    try {
      const existing = await fs.stat(filepath).catch(() => null);
      if (!existing || existing.size === 0) {
        const response = await request(url);
        const type = response.headers.get('content-type') ?? '';
        if (!/^(image\/|application\/octet-stream)/i.test(type))
          throw new Error('Unexpected content type: ' + type);
        if (!response.body) throw new Error('Empty media stream');
        await pipeline(response.body, createWriteStream(filepath + '.partial'));
        const stat = await fs.stat(filepath + '.partial');
        if (stat.size < 1 || stat.size > 50 * 1024 * 1024) throw new Error('Invalid media length');
        await fs.rename(filepath + '.partial', filepath);
      }
      const stat = await fs.stat(filepath);
      return { url, file: 'media/' + filename, bytes: stat.size, sha256: await hashFile(filepath) };
    } catch (error) {
      await fs.rm(filepath + '.partial', { force: true }).catch(() => {});
      return { url, error: String(error instanceof Error ? error.message : error).slice(0, 300) };
    } finally {
      if ((i + 1) % 200 === 0) process.stdout.write('media: ' + (i + 1) + '/' + urls.length + '\n');
    }
  });
  const present = results.filter((item) => !item.error);
  const missing = results.filter((item) => item.error);
  await writeJsonl(path.join(directory, 'media-index.jsonl'), present);
  await writeJsonl(path.join(directory, 'media-errors.jsonl'), missing);
  return { present, missing };
}

async function fileManifest(directory, name) {
  const buffer = await fs.readFile(path.join(directory, name));
  return {
    name,
    bytes: buffer.byteLength,
    sha256: sha256(buffer),
    rows: buffer.toString().split('\n').filter(Boolean).length,
  };
}

export async function run() {
  const directory = path.resolve(
    arg(
      '--output',
      path.join(
        '.local',
        'migration',
        'wordpress-blog',
        new Date().toISOString().replace(/[:.]/g, '-'),
      ),
    ),
  );
  if (!directory.includes('wordpress-blog'))
    throw new Error('Output path must be dedicated to wordpress-blog');
  await fs.mkdir(directory, { recursive: true });
  const kinds = ['posts', 'categories', 'tags', 'users'];
  const collected = {};
  for (const kind of kinds) {
    const previous = path.join(directory, kind + '.jsonl');
    const reusable = flag('--resume') && (await fs.stat(previous).catch(() => null));
    collected[kind] = reusable
      ? (await fs.readFile(previous, 'utf8')).split(/\r?\n/).filter(Boolean).map(JSON.parse)
      : await downloadCollection(kind, directory);
    process.stdout.write(
      kind + ': ' + collected[kind].length + (reusable ? ' (resumed)' : '') + '\n',
    );
  }
  const posts = collected.posts;
  const seoPath = path.join(directory, 'seo.jsonl');
  const previousSeo = flag('--resume') && (await fs.stat(seoPath).catch(() => null));
  const seoRows = previousSeo
    ? (await fs.readFile(seoPath, 'utf8')).split(/\r?\n/).filter(Boolean).map(JSON.parse)
    : await concurrent(posts, 3, async (post, i) => {
        if (new URL(post.link).origin !== origin)
          throw new Error('Unexpected post origin id=' + post.id);
        const response = await request(post.link);
        const html = await response.text();
        const seo = parseHead(html);
        if ((i + 1) % 25 === 0) process.stdout.write('SEO: ' + (i + 1) + '/' + posts.length + '\n');
        return { id: post.id, sourceUrl: post.link, ...seo };
      });
  if (seoRows.length !== posts.length) throw new Error('Incomplete SEO resume snapshot');
  if (!previousSeo) await writeJsonl(seoPath, seoRows);
  const seoById = new Map(seoRows.map((row) => [row.id, row]));
  const mediaUrls = [
    ...new Set(posts.flatMap((post) => collectMediaUrls(post, seoById.get(post.id)))),
  ].sort();
  await writeJsonl(
    path.join(directory, 'media-urls.jsonl'),
    mediaUrls.map((url) => ({ url })),
  );
  const missingTaxonomies = {
    categories: [...new Set(posts.flatMap((post) => post.categories ?? []))].filter(
      (id) => !collected.categories.some((x) => x.id === id),
    ),
    tags: [...new Set(posts.flatMap((post) => post.tags ?? []))].filter(
      (id) => !collected.tags.some((x) => x.id === id),
    ),
    authors: [...new Set(posts.map((post) => post.author))].filter(
      (id) => !collected.users.some((x) => x.id === id),
    ),
  };
  if (Object.values(missingTaxonomies).some((values) => values.length)) {
    await fs.writeFile(
      path.join(directory, 'unresolved-taxonomy.json'),
      JSON.stringify(missingTaxonomies, null, 2),
    );
    throw new Error('Missing taxonomy/author references. Inspect unresolved-taxonomy.json');
  }
  const includes = [...kinds, 'seo', 'media-urls'];
  let mediaMissing = 0;
  if (flag('--download-media')) {
    const media = await captureImages(mediaUrls, directory);
    mediaMissing = media.missing.length;
    includes.push('media-index', 'media-errors');
  }
  const manifest = {
    schemaVersion: 1,
    kind: 'wordpress_blog_read_only_snapshot',
    origin,
    capturedAt: new Date().toISOString(),
    publishedPosts: posts.length,
    mediaUrls: mediaUrls.length,
    mediaMissing,
    mediaBytesDownloaded: flag('--download-media'),
    includes,
    files: await Promise.all(includes.map((kind) => fileManifest(directory, kind + '.jsonl'))),
    sourceUrlMap: posts.map((post) => ({ id: post.id, url: post.link, slug: post.slug })),
  };
  await fs.writeFile(
    path.join(directory, 'manifest.json.partial'),
    JSON.stringify(manifest, null, 2) + '\n',
  );
  await fs.rename(
    path.join(directory, 'manifest.json.partial'),
    path.join(directory, 'manifest.json'),
  );
  process.stdout.write(
    JSON.stringify(
      {
        directory,
        publishedPosts: posts.length,
        mediaUrls: mediaUrls.length,
        mediaDownloaded: flag('--download-media'),
        status: 'verified-capture',
      },
      null,
      2,
    ) + '\n',
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  run().catch((error) => {
    console.error(error?.stack ?? String(error));
    process.exitCode = 1;
  });
