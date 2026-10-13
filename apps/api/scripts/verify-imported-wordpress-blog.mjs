import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
import { verifyWordpressBlogSnapshot } from './wordpress-blog-verify.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
};
const hash = (text) => createHash('sha256').update(text).digest('hex');
const uid = (kind, key) => {
  const h = createHash('sha256')
    .update('daromarket-legacy-wordpress/' + kind + '/' + key)
    .digest();
  h[6] = (h[6] & 15) | 0x50;
  h[8] = (h[8] & 63) | 0x80;
  const s = h.subarray(0, 16).toString('hex');
  return [s.slice(0, 8), s.slice(8, 12), s.slice(12, 16), s.slice(16, 20), s.slice(20)].join('-');
};
const jsonl = async (root, name) =>
  (await fs.readFile(path.join(root, name + '.jsonl'), 'utf8'))
    .split(/\r?\n/)
    .filter(Boolean)
    .map(JSON.parse);
function decodeEnv(text) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter((x) => /^[A-Z_][A-Z0-9_]*=/.test(x))
      .map((x) => {
        const i = x.indexOf('=');
        return [
          x.slice(0, i),
          x
            .slice(i + 1)
            .trim()
            .replace(/^["']|["']$/g, ''),
        ];
      }),
  );
}
const asIso = (text) => new Date(text.endsWith('Z') ? text : text + 'Z').toISOString();
const faValue = (text) =>
  String(text ?? '')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .normalize('NFC');
async function audit() {
  const snapshot = arg('--snapshot'),
    envfile = arg('--env');
  if (!snapshot || !envfile)
    throw Error('Usage: --snapshot <directory> --env <local API env file>');
  const verified = await verifyWordpressBlogSnapshot(snapshot, false);
  const env = decodeEnv(await fs.readFile(envfile, 'utf8'));
  const url = new URL(env.DARO_DB_URL);
  if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) throw Error('Local DB only');
  const [posts, seo, media, categories, tags, users] = await Promise.all(
    ['posts', 'seo', 'media-index', 'categories', 'tags', 'users'].map((name) =>
      jsonl(snapshot, name),
    ),
  );
  const recoveryPath = path.join(snapshot, 'media-recovery.jsonl');
  const recovery = await fs
    .readFile(recoveryPath, 'utf8')
    .then((text) => text.split(/\r?\n/).filter(Boolean).map(JSON.parse))
    .catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
  const wp = new Map(posts.map((p) => [Number(p.id), p])),
    head = new Map(seo.map((s) => [Number(s.id), s]));
  const db = new pg.Client({ connectionString: env.DARO_DB_URL });
  await db.connect();
  const failures = [];
  const check = (condition, msg) => {
    if (!condition) failures.push(msg);
  };
  try {
    const { rows } = await db.query(`
      SELECT l.wordpress_id::text,l.article_id,l.legacy_slug,l.legacy_url,
        l.wordpress_content_html,l.wordpress_seo,l.wordpress_payload,l.source_sha256,
        l.public_content_html,
        a.title,a.slug,a.status,a.published_at,a.seo_title,a.seo_description,
        a.og_title,a.og_description,a.robots_index,a.robots_follow,
        a.featured_media_asset_id,a.og_media_asset_id,a.author_id
      FROM content_article_wordpress_legacy l JOIN content_article a ON a.id=l.article_id
      ORDER BY l.wordpress_id`);
    const imported = new Map(rows.map((r) => [Number(r.wordpress_id), r]));
    check(rows.length === posts.length, 'Article count ' + rows.length + ' versus ' + posts.length);
    let htmlExact = 0,
      seoExact = 0,
      payloadExact = 0,
      richHtml = 0,
      datesExact = 0,
      featureMatched = 0;
    const unresolvedMedia = new Set(verified.missingImages.map((x) => x.url));
    for (const post of posts) {
      const row = imported.get(post.id),
        s = head.get(post.id);
      if (!row) {
        failures.push('Missing article ' + post.id);
        continue;
      }
      const originalSha = hash(JSON.stringify(post) + '\n' + JSON.stringify(s));
      check(row.article_id === uid('article', post.id), 'Article identity mismatch ' + post.id);
      check(row.source_sha256 === originalSha, 'Source hash mismatch ' + post.id);
      check(
        row.legacy_url === post.link && row.legacy_slug === post.slug,
        'Legacy URL mismatch ' + post.id,
      );
      if (row.wordpress_content_html === post.content.rendered) htmlExact++;
      else failures.push('Raw HTML mismatch ' + post.id);
      try {
        assert.deepStrictEqual(row.wordpress_seo, s);
        seoExact++;
      } catch {
        failures.push('Original SEO mismatch ' + post.id);
      }
      try {
        assert.deepStrictEqual(row.wordpress_payload, post);
        payloadExact++;
      } catch {
        failures.push('WP payload mismatch ' + post.id);
      }
      if (row.public_content_html?.trim()) richHtml++;
      else failures.push('Public HTML missing ' + post.id);
      if (row.published_at.toISOString() === asIso(post.date_gmt)) datesExact++;
      else failures.push('Date mismatch ' + post.id);
      check(row.status === 'published', 'Not published ' + post.id);
      check(
        Boolean(row.seo_title) && Boolean(row.seo_description),
        'SEO title/description missing ' + post.id,
      );
      const source = post._embedded?.['wp:featuredmedia']?.[0]?.source_url ?? '';
      if (!source || row.featured_media_asset_id) featureMatched++;
      else failures.push('Missing featured image ' + post.id);
      const rawImageCount = (post.content.rendered.match(/<img\b/gi) || []).length;
      const publicImageCount = (row.public_content_html.match(/<img\b/gi) || []).length;
      check(
        publicImageCount === rawImageCount,
        'Inline image element loss ' + post.id + ': ' + rawImageCount + '->' + publicImageCount,
      );
      // Every published HTML image must resolve to an exact registered asset
      // marker, not to a prefix replacement such as jpeg-600.2.jpg.
      for (const tag of row.public_content_html.match(/<img\b[^>]*>/gi) || []) {
        const source = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];
        check(
          Boolean(
            source &&
            /^\/__daromarket_blog_asset__\/[a-f0-9-]{36}\/1\/(?:webp|png|jpeg)-[0-9]{1,5}$/.test(
              source,
            ),
          ),
          'Malformed local inline image URL ' + post.id + ': ' + String(source).slice(0, 150),
        );
      }
      if (/data-src\s*=/i.test(post.content.rendered)) {
        check(
          !/<img\b[^>]*src=["'][^"']*\/themes\/woodmart\/images\/lazy\.svg/i.test(
            row.public_content_html,
          ),
          'WordPress lazy image placeholder was not converted ' + post.id,
        );
      }
      for (const recovered of recovery.filter((item) => item.sourceArticleId === post.id)) {
        check(
          !row.public_content_html.includes(recovered.alias),
          'Recovery image still references third-party host ' + post.id,
        );
      }
      check(
        !/https?:\/\/[^"'\\s<>]+\/__daromarket_blog_asset__\//i.test(row.public_content_html),
        'Foreign origin incorrectly prefixes local media marker ' + post.id,
      );
      const rawTableCount = (post.content.rendered.match(/<table\b/gi) || []).length;
      const pubTableCount = (row.public_content_html.match(/<table\b/gi) || []).length;
      check(pubTableCount === rawTableCount, 'Inline table element loss ' + post.id);
      const legacyLinks =
        row.public_content_html.match(/(?:src|srcset)=["'][^"']*wp-content\/uploads/gi) || [];
      if (legacyLinks.length)
        failures.push('Remaining legacy image URL ' + post.id + ': ' + legacyLinks.length);
    }
    const taxonomyRows = await db.query(`
      SELECT l.wordpress_id::text,'category' AS kind,c.slug AS slug,c.name AS name
      FROM content_article_wordpress_legacy l JOIN content_article_category ac ON ac.article_id=l.article_id
      JOIN content_category c ON c.id=ac.category_id
      UNION ALL
      SELECT l.wordpress_id::text,'tag' AS kind,t.slug,t.name
      FROM content_article_wordpress_legacy l JOIN content_article_tag atag ON atag.article_id=l.article_id
      JOIN content_tag t ON t.id=atag.tag_id`);
    const taxonomyCounts = new Map();
    for (const row of taxonomyRows.rows) {
      const key = row.wordpress_id + '-' + row.kind;
      taxonomyCounts.set(key, (taxonomyCounts.get(key) ?? 0) + 1);
    }
    for (const post of posts)
      for (const type of ['categories', 'tags'])
        check(
          (taxonomyCounts.get(post.id + '-' + (type === 'categories' ? 'category' : 'tag')) ??
            0) === (post[type]?.length ?? 0),
          'Taxonomy relation count mismatch ' + post.id + ' ' + type,
        );
    const { rows: assetRows } = await db.query(`
      SELECT a.id,a.state,a.source_sha256,a.source_version,a.source_key,d.profile_code,d.sha256 AS derivative_sha,
        d.object_key,d.width_px,d.height_px,d.mime_type
      FROM media_asset a JOIN media_derivative d ON d.asset_id=a.id AND d.manifest_version=a.manifest_version
      WHERE a.created_by_service_code='wordpress-blog-migration'`);
    const mapped = new Map(assetRows.map((a) => [a.id, a]));
    for (const item of [...media, ...recovery]) {
      const row = mapped.get(uid('media', item.url));
      if (!row) {
        failures.push('Missing image record ' + item.url);
        continue;
      }
      check(
        row.state === 'ready' && Buffer.from(row.source_sha256).toString('hex') === item.sha256,
        'Incorrect image status/hash ' + item.url,
      );
      check(
        /^(webp|png|jpeg)-[0-9]{1,5}$/.test(row.profile_code),
        'Unservable profile ' + item.url,
      );
      check(Boolean(row.object_key) && Boolean(row.source_key), 'Missing storage keys ' + item.url);
    }
    const report = {
      ok: failures.length === 0,
      sourcePosts: posts.length,
      destinationPosts: rows.length,
      exactHtml: htmlExact,
      exactWordpressSeo: seoExact,
      exactWordpressPayload: payloadExact,
      preservedHtml: richHtml,
      exactPublicationDates: datesExact,
      featuredImagesResolved: featureMatched,
      expectedTaxonomyRelations: posts.reduce(
        (n, p) => n + (p.categories?.length ?? 0) + (p.tags?.length ?? 0),
        0,
      ),
      destinationTaxonomyRelations: taxonomyRows.rows.length,
      sourceAssets: verified.imageUrls,
      sourceAsset404: verified.missingImages.length,
      recoveredSourceAssets: recovery.length,
      destinationAssetRecords: assetRows.length,
      expectedImportedAssets: media.length + recovery.length,
      failures: failures.slice(0, 100),
    };
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    if (!report.ok) process.exitCode = 1;
  } finally {
    await db.end();
  }
}
audit().catch((e) => {
  console.error(e?.stack ?? String(e));
  process.exitCode = 1;
});
