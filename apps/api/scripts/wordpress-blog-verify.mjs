import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function digest(file) {
  return createHash('sha256')
    .update(await fs.readFile(file))
    .digest('hex');
}
async function lines(file) {
  const data = await fs.readFile(file, 'utf8');
  return data
    .split(/\r?\n/)
    .filter(Boolean)
    .map((text) => JSON.parse(text));
}
const unique = (items) => new Set(items).size === items.length;

export async function verifyWordpressBlogSnapshot(directory, requireMedia = false) {
  const root = path.resolve(directory);
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'));
  if (manifest.kind !== 'wordpress_blog_read_only_snapshot' || manifest.schemaVersion !== 1)
    throw new Error('Invalid blog snapshot schema');
  if (manifest.origin !== 'https://daromarket.com') throw new Error('Unexpected source origin');
  const found = {};
  for (const info of manifest.files) {
    if (
      !/^(posts|categories|tags|users|seo|media-urls|media-index|media-errors)\.jsonl$/.test(
        info.name,
      )
    )
      throw new Error('Invalid snapshot filename ' + info.name);
    const file = path.join(root, info.name);
    const content = await fs.readFile(file);
    if (info.bytes !== content.length || info.sha256 !== (await digest(file)))
      throw new Error('Checksum/bytes mismatch: ' + info.name);
    const parsed = await lines(file);
    if (parsed.length !== info.rows) throw new Error('Row count mismatch: ' + info.name);
    found[info.name] = parsed;
  }
  for (const required of ['posts', 'categories', 'tags', 'users', 'seo', 'media-urls']) {
    if (!found[required + '.jsonl']) throw new Error('Missing ' + required);
  }
  const posts = found['posts.jsonl'];
  const seo = found['seo.jsonl'];
  const categoryIds = new Set(found['categories.jsonl'].map((x) => x.id));
  const tagIds = new Set(found['tags.jsonl'].map((x) => x.id));
  const authors = new Set(found['users.jsonl'].map((x) => x.id));
  const postIds = posts.map((p) => p.id);
  if (
    posts.length !== manifest.publishedPosts ||
    !unique(postIds) ||
    !posts.every((p) => p.status === 'publish' && p.link && p.content?.rendered?.trim())
  )
    throw new Error('Post status, content, count or ID mismatch');
  if (!unique(posts.map((p) => p.link)) || !unique(posts.map((p) => p.slug)))
    throw new Error('Legacy URL or slug collision detected');
  if (
    !unique(seo.map((s) => s.id)) ||
    seo.length !== posts.length ||
    !seo.every((s) => postIds.includes(s.id) && s.headHtml && s.title && s.sourceUrl)
  )
    throw new Error('Missing or duplicate per-post SEO HTML');
  const missing = {
    categories: [...new Set(posts.flatMap((p) => p.categories ?? []))].filter(
      (id) => !categoryIds.has(id),
    ),
    tags: [...new Set(posts.flatMap((p) => p.tags ?? []))].filter((id) => !tagIds.has(id)),
    authors: [...new Set(posts.map((p) => p.author))].filter((id) => !authors.has(id)),
  };
  if (Object.values(missing).some((v) => v.length))
    throw new Error('Unresolved taxonomy/author references');
  const mediaUrls = found['media-urls.jsonl'];
  if (mediaUrls.length !== manifest.mediaUrls || !unique(mediaUrls.map((m) => m.url)))
    throw new Error('Media URL count/collision error');
  const media = found['media-index.jsonl'];
  const mediaErrors = found['media-errors.jsonl'] ?? [];
  if (requireMedia || manifest.mediaBytesDownloaded) {
    if (
      !media ||
      !unique(media.map((m) => m.url)) ||
      !unique(mediaErrors.map((m) => m.url)) ||
      media.length + mediaErrors.length !== mediaUrls.length ||
      mediaErrors.length !== manifest.mediaMissing ||
      ![...media, ...mediaErrors].every((m) => mediaUrls.some((u) => u.url === m.url)) ||
      !unique([...media, ...mediaErrors].map((m) => m.url))
    )
      throw new Error('Image coverage mismatch (including failed source URLs)');
    if (requireMedia && mediaErrors.length)
      throw new Error('Unresolved source image failures: ' + mediaErrors.length);
    for (const asset of media) {
      if (!/^media\/[a-f0-9]{32}\.[a-z0-9]{1,8}$/.test(asset.file))
        throw new Error('Invalid media path: ' + asset.file);
      const file = path.join(root, asset.file);
      const data = await fs.readFile(file);
      if (!data.length || data.length !== asset.bytes || (await digest(file)) !== asset.sha256)
        throw new Error('Media hash mismatch: ' + asset.url);
    }
  }
  const seoMissing = {
    title: seo.filter((s) => !s.title).map((s) => s.id),
    description: seo.filter((s) => !s.description).map((s) => s.id),
    canonical: seo.filter((s) => !s.canonical).map((s) => s.id),
    ogTitle: seo.filter((s) => !s.ogTitle).map((s) => s.id),
    ogImage: seo.filter((s) => !s.ogImage).map((s) => s.id),
    jsonLd: seo.filter((s) => !s.jsonLd?.length).map((s) => s.id),
  };
  return {
    ok: true,
    sourceCount: posts.length,
    seoCount: seo.length,
    categories: categoryIds.size,
    tags: tagIds.size,
    authors: authors.size,
    imageUrls: mediaUrls.length,
    downloadedImages: media?.length ?? 0,
    missingImages: mediaErrors,
    seoMissing,
    urlCollisions: 0,
    unresolvedReferences: 0,
    fingerprint: await digest(path.join(root, 'manifest.json')),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const index = process.argv.indexOf('--snapshot');
  const directory = index >= 0 ? process.argv[index + 1] : '';
  if (!directory) throw new Error('--snapshot required');
  verifyWordpressBlogSnapshot(directory, process.argv.includes('--require-media'))
    .then((x) => process.stdout.write(JSON.stringify(x, null, 2) + '\n'))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
}
