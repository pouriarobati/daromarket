import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import sharp from 'sharp';
import sanitizeHtml from 'sanitize-html';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { verifyWordpressBlogSnapshot } from './wordpress-blog-verify.mjs';

const arg = (key, fallback) => {
  const index = process.argv.indexOf(key);
  return index < 0 ? fallback : process.argv[index + 1];
};
const apply = process.argv.includes('--apply');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const readLines = async (file) =>
  (await fs.readFile(file, 'utf8')).split(/\r?\n/).filter(Boolean).map(JSON.parse);

function uuid(kind, key) {
  const h = createHash('sha256')
    .update('daromarket-legacy-wordpress/' + kind + '/' + key)
    .digest();
  h[6] = (h[6] & 15) | 0x50;
  h[8] = (h[8] & 63) | 0x80;
  const hex = h.subarray(0, 16).toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
function normalizeSlug(value) {
  const input = decodeURIComponent(String(value))
    .normalize('NFC')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[۰-۹]/g, (x) => String(x.charCodeAt(0) - 0x6f0))
    .replace(/[٠-٩]/g, (x) => String(x.charCodeAt(0) - 0x660));
  const result = [
    ...input
      .toLowerCase()
      .replace(/\p{M}+/gu, '')
      .replace(/\u200c+/gu, '-')
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, ''),
  ]
    .slice(0, 180)
    .join('')
    .replace(/-+$/g, '');
  if (!result || ['category', 'tag', 'page', 'feed', 'sitemap'].includes(result))
    throw new Error('Unsafe legacy slug: ' + value);
  return result;
}

function mediaUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value, 'https://daromarket.com');
    url.search = '';
    url.hash = '';
    return url.href;
  } catch {
    return '';
  }
}
function cleanText(html) {
  return sanitizeHtml(String(html ?? ''), { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}
function richHtml(raw) {
  return sanitizeHtml(raw, {
    allowedTags: [
      'p',
      'div',
      'span',
      'strong',
      'em',
      'b',
      'i',
      'u',
      's',
      'del',
      'ins',
      'small',
      'sup',
      'sub',
      'br',
      'hr',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'ul',
      'ol',
      'li',
      'dl',
      'dt',
      'dd',
      'blockquote',
      'pre',
      'code',
      'table',
      'thead',
      'tbody',
      'tfoot',
      'tr',
      'th',
      'td',
      'figure',
      'figcaption',
      'img',
      'a',
      'details',
      'summary',
      'abbr',
      'time',
      'mark',
    ],
    allowedAttributes: {
      '*': ['dir', 'lang', 'class', 'id', 'title', 'aria-label'],
      a: ['href', 'title', 'target', 'rel', 'name'],
      img: ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'decoding', 'title'],
      th: ['colspan', 'rowspan', 'scope'],
      td: ['colspan', 'rowspan'],
      time: ['datetime'],
      abbr: ['title'],
    },
    allowedSchemes: ['https', 'http', 'mailto', 'tel'],
    allowedSchemesAppliedToAttributes: ['href', 'src', 'cite'],
    allowProtocolRelative: false,
    transformTags: {
      // Woodmart lazy-loading stores the real image in data-src. Without this
      // promotion, removing lazy-load attributes leaves only the lazy.svg placeholder.
      img: (_tag, attrs) => ({
        tagName: 'img',
        attribs: {
          ...attrs,
          src: attrs['data-src'] || attrs['data-lazy-src'] || attrs.src || '',
          // Do not keep an unvalidated srcset supplied by the legacy document.
          srcset: '',
        },
      }),
      a: (tag, attrs) => ({
        tagName: 'a',
        attribs: {
          ...attrs,
          ...(attrs.target === '_blank' ? { rel: 'noopener noreferrer' } : {}),
        },
      }),
    },
  });
}
function readEnv(text) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter((line) => /^[A-Z_][A-Z0-9_]*=/.test(line))
      .map((line) => {
        const idx = line.indexOf('=');
        return [
          line.slice(0, idx),
          line
            .slice(idx + 1)
            .trim()
            .replace(/^["']|["']$/g, ''),
        ];
      }),
  );
}
export function guardLocal(env) {
  // Fail closed: an API env file may accidentally contain production S3
  // credentials or endpoint even when the PostgreSQL URL points to localhost.
  // WordPress import writes to BOTH PostgreSQL and S3, so guard BOTH targets.
  if (env.DARO_ENV !== 'development') throw new Error('WordPress import requires development');
  const loopback = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
  const database = new URL(env.DARO_DB_URL ?? '');
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || !loopback.has(database.hostname))
    throw new Error('Blog apply is restricted to a loopback PostgreSQL database');
  if (!/daromarket/i.test(database.pathname)) throw new Error('Unexpected local database name');
  const storage = new URL(env.DARO_S3_ENDPOINT ?? '');
  if (
    storage.protocol !== 'http:' ||
    !loopback.has(storage.hostname) ||
    storage.username ||
    storage.password ||
    storage.search ||
    storage.hash
  )
    throw new Error('Blog apply is restricted to loopback development S3 storage');
}
const dateUtc = (value) => {
  const date = new Date(value.endsWith('Z') ? value : value + 'Z');
  if (Number.isNaN(date.getTime())) throw new Error('Invalid WordPress UTC date ' + value);
  return date.toISOString();
};
function seoProps(seo) {
  const robots = (seo.robots ?? '').toLowerCase();
  return {
    title: (seo.title || '').trim().slice(0, 300),
    description: (seo.description || '').trim().slice(0, 500),
    robotsIndex: !robots.includes('noindex'),
    robotsFollow: !robots.includes('nofollow'),
    ogTitle: (seo.ogTitle || '').trim().slice(0, 300),
    ogDescription: (seo.ogDescription || '').trim().slice(0, 500),
  };
}
async function ensureName(db, table, kind, source) {
  const slug = normalizeSlug(source.slug || source.name || source.id);
  const name = cleanText(source.name);
  if (!name || name.length > (kind === 'author' ? 160 : 120))
    throw new Error('Unusable ' + kind + ' name for WP id ' + source.id);
  const id = uuid(kind, source.id);
  const existing = await db.query('SELECT id FROM ' + table + ' WHERE slug=$1', [slug]);
  if (existing.rows[0]) return existing.rows[0].id;
  if (kind === 'author') {
    await db.query('INSERT INTO content_author(id,name,slug,active) VALUES($1,$2,$3,true)', [
      id,
      name,
      slug,
    ]);
  } else if (kind === 'category') {
    await db.query(
      'INSERT INTO content_category(id,name,slug,description,active) VALUES($1,$2,$3,$4,true)',
      [id, name, slug, cleanText(source.description ?? '').slice(0, 2000) || null],
    );
  } else {
    await db.query('INSERT INTO content_tag(id,name,slug,active) VALUES($1,$2,$3,true)', [
      id,
      name,
      slug,
    ]);
  }
  return id;
}
function mimeOf(bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return 'image/png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
    return 'image/webp';
  if (bytes.toString('ascii', 0, 6) === 'GIF87a' || bytes.toString('ascii', 0, 6) === 'GIF89a')
    return 'image/gif';
  throw new Error('Unsupported image type (original still preserved offline)');
}
async function mediaUpload(s3, bucket, media, snapshot, db) {
  const ids = new Map();
  for (const [i, item] of media.entries()) {
    const id = uuid('media', item.url);
    let profile;
    const found = await db.query("SELECT id FROM media_asset WHERE id=$1 AND state='ready'", [id]);
    if (!found.rows.length) {
      const bytes = await fs.readFile(path.join(snapshot, item.file));
      if (bytes.length > 10485760)
        throw new Error('Image exceeds 10 MiB media contract: ' + item.url);
      if (hash(bytes) !== item.sha256) throw new Error('Image hash mismatch: ' + item.url);
      const mime = mimeOf(bytes);
      const isGif = mime === 'image/gif';
      const size = await sharp(bytes, { animated: isGif }).metadata();
      const rawHeight = size.pageHeight ?? size.height;
      if (!size.width || !rawHeight || size.width > 10000 || rawHeight > 10000)
        throw new Error('Invalid image dimensions: ' + item.url);
      const key = 'legacy-blog/' + hash(item.url).slice(0, 20) + '/' + item.sha256;
      const displayBytes = isGif
        ? await sharp(bytes, { animated: true }).webp({ quality: 85 }).toBuffer()
        : bytes;
      const displayMime = isGif ? 'image/webp' : mime;
      const derivativeKey = isGif ? key + '/animated.webp' : key;
      const derivativeMeta = isGif
        ? await sharp(displayBytes, { animated: true }).metadata()
        : size;
      const height = derivativeMeta.pageHeight ?? derivativeMeta.height;
      const displaySha = hash(displayBytes);
      profile = displayMime.split('/')[1] + '-' + derivativeMeta.width;
      await s3.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: mime }),
      );
      if (isGif)
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: derivativeKey,
            Body: displayBytes,
            ContentType: displayMime,
          }),
        );
      const rawHash = Buffer.from(item.sha256, 'hex');
      await db.query(
        `INSERT INTO media_asset(id,created_by_service_code,updated_by_service_code,state,source_key,
          source_version,source_sha256,mime_type,size_bytes,width_px,height_px,manifest_version)
          VALUES($1,'wordpress-blog-migration','wordpress-blog-migration','ready',$2,$3,$4,$5,$6,$7,$8,1)`,
        [id, key, item.sha256, rawHash, mime, bytes.length, size.width, rawHeight],
      );
      await db.query(
        `INSERT INTO media_derivative(id,asset_id,manifest_version,profile_code,object_key,
          object_version,sha256,width_px,height_px,size_bytes,mime_type)
          VALUES($1,$2,1,$10,$3,$4,$5,$6,$7,$8,$9)`,
        [
          uuid('derivative', item.url),
          id,
          derivativeKey,
          displaySha,
          Buffer.from(displaySha, 'hex'),
          derivativeMeta.width,
          height,
          displayBytes.length,
          displayMime,
          profile,
        ],
      );
    }
    if (!profile) {
      const row = await db.query(
        'SELECT profile_code FROM media_derivative WHERE asset_id=$1 AND manifest_version=1 LIMIT 1',
        [id],
      );
      profile = row.rows[0]?.profile_code;
    }
    if (!profile || !/^(webp|png|jpeg)-[0-9]{1,5}$/.test(profile))
      throw new Error('Missing compatible image derivative for ' + item.url);
    ids.set(item.url, { id, profile });
    if (item.alias) ids.set(item.alias, { id, profile });
    if ((i + 1) % 50 === 0) console.log('Reconciled S3 assets ' + (i + 1) + '/' + media.length);
  }
  return ids;
}
export function remapHtml(raw, mediaIds) {
  let body = raw;
  // Full URLs must be replaced before path-only aliases for *every* media item.
  // Otherwise a Daromarket path match can consume the pathname of an external
  // absolute alias before its own URL is visited, producing a foreign host +
  // local asset path, e.g. https://example.com/__daromarket_blog_asset__/...
  const full = [];
  const relative = [];
  for (const [url, asset] of mediaIds) {
    const marker = '/__daromarket_blog_asset__/' + asset.id + '/1/' + asset.profile;
    const parsed = new URL(url);
    for (const variant of new Set([
      url,
      decodeURI(url),
      url.replaceAll('&', '&amp;'),
      decodeURI(url).replaceAll('&', '&amp;'),
    ]))
      full.push([variant, marker]);
    for (const variant of new Set([parsed.pathname, decodeURI(parsed.pathname)]))
      relative.push([variant, marker]);
  }
  // WordPress often stores an image and filename variants like image.jpg,
  // image-2.jpg or image-600x400.jpg. A short substring replacement would
  // corrupt the longer URL by appending its leftover filename suffix to the
  // internal media marker. Match the longest URL/path first within each group.
  const longestFirst = (a, b) => b[0].length - a[0].length;
  for (const [variant, marker] of [...full.sort(longestFirst), ...relative.sort(longestFirst)])
    body = body.replaceAll(variant, marker);
  return richHtml(body);
}
function preflight(posts, seo, cats, tags, users, media) {
  const problems = [];
  const slugMap = new Map();
  for (const post of posts) {
    try {
      const slug = normalizeSlug(post.slug);
      if (slugMap.has(slug))
        problems.push(
          'Article slug collision ' + slug + ' ids ' + slugMap.get(slug) + ',' + post.id,
        );
      slugMap.set(slug, post.id);
      if (cleanText(post.title?.rendered).length > 300)
        problems.push('Title too long for ' + post.id);
      if (!post.content?.rendered?.trim()) problems.push('Empty source HTML ' + post.id);
      const url = new URL(post.link);
      if (url.origin !== 'https://daromarket.com') problems.push('Bad source domain ' + post.id);
      if (decodeURIComponent(url.pathname).split('/').filter(Boolean).length !== 1)
        problems.push('Non-root legacy URL requires manual redirect ' + post.id);
    } catch (e) {
      problems.push('Invalid post ' + post.id + ': ' + e.message);
    }
  }
  if (seo.length !== posts.length) problems.push('SEO count mismatch');
  for (const row of seo) {
    if (!row.description) problems.push('Missing SEO description at source ' + row.id);
    if (!row.canonical) problems.push('Missing source canonical ' + row.id);
  }
  return {
    posts: posts.length,
    categories: cats.length,
    tags: tags.length,
    authors: users.length,
    images: media.length,
    problems,
  };
}

export async function run() {
  const snapshot = arg('--snapshot');
  if (!snapshot) throw Error('--snapshot is required');
  const checked = await verifyWordpressBlogSnapshot(snapshot, false);
  const [posts, categories, tags, users, seo, media] = await Promise.all(
    ['posts', 'categories', 'tags', 'users', 'seo', 'media-index'].map(async (x) =>
      fs
        .stat(path.join(snapshot, x + '.jsonl'))
        .then(() => readLines(path.join(snapshot, x + '.jsonl')))
        .catch(() => []),
    ),
  );
  // The original snapshot stays immutable. Recovery assets are a separate,
  // SHA-verified overlay, linked only to URLs independently confirmed in post HTML.
  const recoveryFile = path.join(snapshot, 'media-recovery.jsonl');
  const recovered = await fs
    .access(recoveryFile)
    .then(() => readLines(recoveryFile))
    .catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
  const missing = new Set(checked.missingImages.map((item) => item.url));
  for (const item of recovered) {
    if (
      !missing.has(item.url) ||
      !item.alias ||
      !posts.some((p) => p.id === item.sourceArticleId && p.content?.rendered?.includes(item.alias))
    )
      throw Error('Unverified recovery asset ' + item.url);
    if (!item.file.startsWith('recovered-media/') || item.file.includes('..'))
      throw Error('Unsafe recovery file path ' + item.file);
  }
  const pre = preflight(posts, seo, categories, tags, users, media);
  console.log(
    JSON.stringify({ verified: checked.ok, recoveredImages: recovered.length, ...pre }, null, 2),
  );
  if (!apply) return;
  if (pre.problems.length)
    throw Error('Source SEO and/or URL exceptions need review before --apply');
  if (
    checked.missingImages.some((item) => !recovered.some((r) => r.url === item.url)) &&
    !process.argv.includes('--acknowledge-source-404')
  )
    throw Error(
      'Found missing original source images; review manifest then pass --acknowledge-source-404 to record known source exceptions',
    );
  const envFile = arg('--env');
  if (!envFile) throw Error('--env pointing at local API env is required for --apply');
  const env = readEnv(await fs.readFile(envFile, 'utf8'));
  guardLocal(env);
  for (const key of [
    'DARO_DB_URL',
    'DARO_S3_ENDPOINT',
    'DARO_S3_REGION',
    'DARO_S3_BUCKET',
    'DARO_S3_ACCESS_KEY',
    'DARO_S3_SECRET_KEY',
  ])
    if (!env[key]) throw Error('Local env missing ' + key);
  const db = new pg.Client({ connectionString: env.DARO_DB_URL });
  const s3 = new S3Client({
    region: env.DARO_S3_REGION,
    endpoint: env.DARO_S3_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: env.DARO_S3_ACCESS_KEY, secretAccessKey: env.DARO_S3_SECRET_KEY },
  });
  await db.connect();
  const seoById = new Map(seo.map((s) => [s.id, s]));
  const categoryMap = new Map(),
    tagMap = new Map(),
    authorMap = new Map();
  let inserted = 0,
    skipped = 0,
    repairedHtml = 0;
  try {
    await db.query('BEGIN');
    for (const item of categories)
      categoryMap.set(item.id, await ensureName(db, 'content_category', 'category', item));
    for (const item of tags) tagMap.set(item.id, await ensureName(db, 'content_tag', 'tag', item));
    for (const item of users)
      authorMap.set(item.id, await ensureName(db, 'content_author', 'author', item));
    const fallbackAuthor = await ensureName(db, 'content_author', 'author', {
      id: 0,
      name: 'دارومارکت',
      slug: 'daromarket-editorial',
    });
    const mediaIds = await mediaUpload(
      s3,
      env.DARO_S3_BUCKET,
      [...media, ...recovered],
      snapshot,
      db,
    );
    for (const post of posts) {
      const s = seoById.get(post.id);
      const id = uuid('article', post.id);
      const sourceSha = hash(JSON.stringify(post) + '\n' + JSON.stringify(s));
      const existing = await db.query(
        'SELECT source_sha256 FROM content_article_wordpress_legacy WHERE wordpress_id=$1',
        [post.id],
      );
      if (existing.rows.length) {
        if (existing.rows[0].source_sha256 !== sourceSha)
          throw Error('Source changed: ' + post.id + '; reconcile before replay');
        if (process.argv.includes('--repair-existing-html')) {
          const rendered = remapHtml(post.content.rendered, mediaIds);
          if (!rendered.trim()) throw Error('Empty repaired HTML for ' + post.id);
          const changed = await db.query(
            `UPDATE content_article_wordpress_legacy SET public_content_html=$2
             WHERE wordpress_id=$1 AND public_content_html IS DISTINCT FROM $2`,
            [post.id, rendered],
          );
          repairedHtml += changed.rowCount ?? 0;
        }
        skipped++;
        continue;
      }
      const title = cleanText(post.title?.rendered),
        excerpt = cleanText(post.excerpt?.rendered || post.content.rendered).slice(0, 1000);
      const seoMeta = seoProps(s),
        slug = normalizeSlug(post.slug);
      const conflicting = await db.query('SELECT id FROM content_article WHERE slug=$1', [slug]);
      if (conflicting.rows.length) throw Error('Existing article slug collision ' + slug);
      const sourceImage = post._embedded?.['wp:featuredmedia']?.[0]?.source_url ?? '';
      const featured = mediaIds.get(mediaUrl(sourceImage))?.id ?? null;
      const ogImage = mediaIds.get(mediaUrl(s.ogImage))?.id ?? featured;
      const body = remapHtml(post.content.rendered, mediaIds);
      if (!body.trim()) throw Error('Sanitized body empty at id ' + post.id);
      await db.query(
        `INSERT INTO content_article(id,title,slug,excerpt,content_blocks,status,featured,
        featured_media_asset_id,author_id,reviewer_id,seo_title,seo_description,canonical_url,robots_index,
        robots_follow,og_title,og_description,og_media_asset_id,published_at,created_at,updated_at)
        VALUES($1,$2,$3,$4,$5::jsonb,'published',false,$6,$7,null,$8,$9,null,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          id,
          title,
          slug,
          excerpt,
          JSON.stringify([{ type: 'paragraph', text: excerpt.slice(0, 12000), items: [] }]),
          featured,
          authorMap.get(post.author) ?? fallbackAuthor,
          seoMeta.title || title,
          seoMeta.description || excerpt,
          seoMeta.robotsIndex,
          seoMeta.robotsFollow,
          seoMeta.ogTitle || title,
          seoMeta.ogDescription || excerpt,
          ogImage,
          dateUtc(post.date_gmt),
          dateUtc(post.date_gmt),
          dateUtc(post.modified_gmt),
        ],
      );
      const categoriesForPost = [...new Set(post.categories ?? [])];
      const tagsForPost = [...new Set(post.tags ?? [])];
      for (const [i, cid] of categoriesForPost.entries()) {
        if (!categoryMap.has(cid)) throw Error('Missing category ' + cid);
        await db.query(
          'INSERT INTO content_article_category(article_id,category_id,position) VALUES($1,$2,$3)',
          [id, categoryMap.get(cid), i],
        );
      }
      for (const [i, tid] of tagsForPost.entries()) {
        if (!tagMap.has(tid)) throw Error('Missing tag ' + tid);
        await db.query(
          'INSERT INTO content_article_tag(article_id,tag_id,position) VALUES($1,$2,$3)',
          [id, tagMap.get(tid), i],
        );
      }
      await db.query(
        `INSERT INTO content_article_wordpress_legacy(
        wordpress_id,article_id,legacy_url,legacy_slug,wordpress_modified_at,
        wordpress_content_html,public_content_html,wordpress_seo,wordpress_payload,
        featured_url,source_sha256)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11)`,
        [
          post.id,
          id,
          post.link,
          post.slug,
          dateUtc(post.modified_gmt),
          post.content.rendered,
          body,
          JSON.stringify(s),
          JSON.stringify(post),
          sourceImage || null,
          sourceSha,
        ],
      );
      inserted++;
    }
    const total = (
      await db.query('SELECT count(*)::int count FROM content_article_wordpress_legacy')
    ).rows[0].count;
    if (inserted + skipped !== posts.length || total < posts.length)
      throw Error('Post reconciliation failed');
    await db.query('COMMIT');
    console.log(
      JSON.stringify(
        {
          applied: true,
          inserted,
          skipped,
          repairedHtml,
          recoveredImages: recovered.length,
          source: posts.length,
          destinationTotal: total,
          images: mediaIds.size,
          metadata: 'preserved-original-and-sanitized-display',
          productionChanged: false,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
    s3.destroy();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  run().catch((e) => {
    console.error(e.stack ?? String(e));
    process.exitCode = 1;
  });
