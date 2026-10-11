// Local-only, explicit migration of observed public Daromarket homepage resources.
// Default is audit/dry-run. To write: node scripts/migration/seed-production-home.mjs --apply
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import sharp from '../../apps/api/node_modules/sharp/dist/index.cjs';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { loadSecurityConfig } from '../../apps/api/dist/config/security.js';
import { writeTransaction } from '../../apps/api/dist/foundation/transaction.js';
import * as merch from '../../apps/api/dist/modules/merchandising/application.js';
import {
  authorizeUpload,
  mediaApplication,
} from '../../apps/api/dist/modules/media/application.js';

const apply = process.argv.includes('--apply');
const document = JSON.parse(
  fs.readFileSync(
    new URL('../../references/current-site/homepage-2026-10-11.json', import.meta.url),
    'utf8',
  ),
);
if (document.source !== 'https://daromarket.com/' || document.sections.length !== 16)
  throw Error('Invalid source snapshot');
function loadEnv(file) {
  for (const line of fs
    .readFileSync(new URL('../../.local/' + file, import.meta.url), 'utf8')
    .split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
  }
}
loadEnv('api.env');
loadEnv('security.env');
const backend = loadBackendConfig(process.env);
if (
  backend.environment !== 'development' ||
  !/\/daromarket$/.test(new URL(backend.database.url).pathname)
) {
  throw Error('Refusing to import outside the local development database');
}
const database = createDatabase(backend.database, () => {});
const { db, pool } = database;
const normalize = (value) =>
  String(value ?? '')
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\u200c\u200d()\[\]،,.-]/g, '')
    .toLowerCase();
const byUniqueName = (rows) => {
  const map = new Map();
  for (const row of rows) {
    const key = normalize(row.title ?? row.name);
    const list = map.get(key) ?? [];
    list.push(row.id);
    map.set(key, list);
  }
  return (name) => {
    const ids = map.get(normalize(name)) ?? [];
    return ids.length === 1 ? ids[0] : null;
  };
};
const productLookup = byUniqueName(
  (await pool.query("select id,title from product where active and status<>'archived'")).rows,
);
const brandLookup = byUniqueName(
  (await pool.query("select id,name from brand where status='active'")).rows,
);
const categoryLookup = byUniqueName(
  (await pool.query("select id,name from category where status='active'")).rows,
);
const collections = [3, 7, 9, 10].map((position) => {
  const source = document.sections[position];
  const matches = source.productCards.map((item) => ({
    title: item.title,
    id: productLookup(item.title),
  }));
  return {
    position,
    name: position === 7 ? 'محصولات جدید' : source.title,
    ids: [...new Set(matches.map((item) => item.id).filter(Boolean))],
    missing: matches.filter((item) => !item.id).map((item) => item.title),
    total: matches.length,
  };
});
const brands = document.sections[4].headings
  .slice(1)
  .map((name) => ({ name, id: brandLookup(name) }));
const legacyCatalog = JSON.parse(
  fs.readFileSync(
    new URL('../../references/current-site/home-catalog-2026-10-11.json', import.meta.url),
    'utf8',
  ),
);
const categoryRoutes = (
  await pool.query(`select c.id,r.normalized_path from category c join route_claim r on r.category_id=c.id
  where c.status='active' and r.status='active' and r.kind='category'`)
).rows;
const normalizePath = (path) =>
  decodeURIComponent(path).normalize('NFC').replace(/\/$/, '').toLowerCase();
const categoryBySource = (item) => {
  const source = item.wpRecord ?? item.suggestedRecord;
  if (!source) return null;
  const url = new URL(source.permalink);
  if (url.origin !== 'https://daromarket.com') throw Error('Unexpected category source URL');
  const matches = categoryRoutes.filter(
    (row) => normalizePath(row.normalized_path) === normalizePath(url.pathname),
  );
  if (matches.length > 1) throw Error('Ambiguous canonical category route');
  return matches[0]?.id ?? null;
};
const sports = legacyCatalog.homeLinks['5'].map((item) => ({
  name: (item.wpRecord ?? item.suggestedRecord)?.name,
  id: categoryBySource(item),
}));
const goals = legacyCatalog.homeLinks['0'].map((item) => ({
  name: item.wpRecord?.name,
  id: categoryBySource(item),
}));
const bannerSources = [1, 2, 13].flatMap((position) =>
  document.sections[position].images.map((image, index) => ({
    name: `Legacy home / ${position === 1 ? 'hero' : position === 2 ? 'promos' : 'social'} / ${index + 1}`,
    sourceUrl: image.sourceUrl,
    targetUrl: image.targetUrl,
    position,
    index,
  })),
);
console.log(
  JSON.stringify(
    {
      mode: apply ? 'apply-local' : 'dry-run',
      bannerCount: bannerSources.length,
      collections: collections.map(({ position, name, ids, total, missing }) => ({
        position,
        name,
        matched: ids.length,
        total,
        missing,
      })),
      brands: {
        matched: brands.filter((item) => item.id).length,
        missing: brands.filter((item) => !item.id).map((item) => item.name),
      },
      sports: {
        matched: sports.filter((item) => item.id).length,
        missing: sports.filter((item) => !item.id).map((item) => item.name),
      },
    },
    null,
    2,
  ),
);
if (!apply) {
  await database.close();
  process.exit(0);
}
const { createStorage } = await import('../../apps/api/dist/foundation/storage.js');
const { serviceActor } = await import('../../apps/api/dist/foundation/transaction.js');
const { createHash } = await import('node:crypto');
const { createRequire } = await import('node:module');
const requireApi = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const { PutObjectCommand } = requireApi('@aws-sdk/client-s3');
const security = loadSecurityConfig(process.env);
const media = mediaApplication(db, backend.storage, security);
const storage = createStorage(backend.storage);
const admin = (
  await pool.query(
    "select principal_id from admin_user where display_name='Local Admin' and status='active' limit 1",
  )
).rows[0];
if (!admin?.principal_id) throw Error('Local Admin not found');
const actor = () => ({
  principalId: admin.principal_id,
  serviceCode: null,
  requestId: randomUUID(),
  operationId: randomUUID(),
});
const statePath = new URL('../../.local/seed-production-home-state.json', import.meta.url);
const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {};
const save = () => fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
async function readSource(sourceUrl) {
  const url = new URL(sourceUrl);
  if (url.origin !== 'https://daromarket.com' || !url.pathname.startsWith('/wp-content/uploads/')) {
    throw Error('Refusing unexpected media origin: ' + url.origin);
  }
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok || Number(response.headers.get('content-length') ?? 0) > 10485760) {
    throw Error('Source media unavailable or oversized: ' + url.pathname);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 10485760) throw Error('Oversized source media');
  return sharp(bytes, { limitInputPixels: 40000000, animated: false })
    .rotate()
    .webp({ quality: 91 })
    .toBuffer();
}
async function ensureMedia(key, sourceUrl) {
  if (state[key]?.assetId) {
    const existing = (
      await pool.query('select state from media_asset where id=$1', [state[key].assetId])
    ).rows[0];
    if (existing?.state === 'ready') return state[key];
    throw Error('Existing media upload is not ready: ' + key);
  }
  const bytes = await readSource(sourceUrl);
  const metadata = await sharp(bytes).metadata();
  const digest = createHash('sha256').update(bytes).digest('hex');
  const reused = (
    await pool.query('select id from media_asset where source_sha256=$1 and state=$2 limit 1', [
      Buffer.from(digest, 'hex'),
      'ready',
    ])
  ).rows[0];
  if (reused) {
    state[key] = {
      assetId: reused.id,
      width: metadata.width,
      height: metadata.height,
      sourceVersion: digest,
    };
    save();
    return state[key];
  }
  const op = actor();
  const authorized = await writeTransaction(db, (tx) =>
    authorizeUpload(tx, op, {
      filename: key.replace(/[^a-z0-9-]/gi, '-') + '.webp',
      contentType: 'image/webp',
      sizeBytes: bytes.length,
    }),
  );
  const receipt = await media.upload(op, authorized.assetId, bytes, 'image/webp');
  await media.finalize(op, authorized.assetId, {
    uploadIntentId: authorized.uploadIntentId,
    ...receipt,
  });
  state[key] = {
    assetId: authorized.assetId,
    width: metadata.width,
    height: metadata.height,
    sourceVersion: receipt.sourceVersion,
  };
  save();
  // The already-running local media worker owns processing and avoids lease races.
  for (let attempt = 0; attempt < 120; attempt++) {
    const row = (
      await pool.query('select state from media_asset where id=$1', [authorized.assetId])
    ).rows[0];
    if (row?.state === 'ready') return state[key];
    if (row?.state === 'failed') throw Error('Media processing failed for ' + key);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error('Media worker did not finish within 60 seconds: ' + key);
}
async function ensureWideDerivatives(asset, sourceUrl) {
  const version = (
    await pool.query('select manifest_version from media_asset where id=$1 and state=$2', [
      asset.assetId,
      'ready',
    ])
  ).rows[0]?.manifest_version;
  if (!version) throw Error('Media is not ready');
  const existing = (
    await pool.query(
      "select count(*)::int total from media_derivative where asset_id=$1 and profile_code like 'home-wide-%'",
      [asset.assetId],
    )
  ).rows[0].total;
  if (existing === 8) return;
  if (existing !== 0) throw Error('Partial wide media manifest requires manual reconciliation');
  const input = await readSource(sourceUrl);
  for (const width of [320, 640, 960, 1280]) {
    for (const format of ['webp', 'jpeg']) {
      const result = await sharp(input)
        .resize({ width, withoutEnlargement: true })
        .toFormat(format, { quality: 89 })
        .toBuffer({ resolveWithObject: true });
      const profile = `home-wide-${format}-${width}`;
      const objectKey = `derivatives/${asset.assetId}/${asset.sourceVersion}/home-banner-v1/${profile}`;
      const digest = createHash('sha256').update(result.data).digest('hex');
      await storage.client.send(
        new PutObjectCommand({
          Bucket: backend.storage.bucket,
          Key: objectKey,
          Body: result.data,
          ContentType: 'image/' + format,
        }),
      );
      await pool.query(
        `insert into media_derivative(id,asset_id,manifest_version,profile_code,object_key,
        object_version,sha256,width_px,height_px,size_bytes,mime_type)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict do nothing`,
        [
          randomUUID(),
          asset.assetId,
          version,
          profile,
          objectKey,
          digest,
          Buffer.from(digest, 'hex'),
          result.info.width,
          result.info.height,
          result.data.length,
          'image/' + format,
        ],
      );
    }
  }
}
const choices = [
  ['3:1', 3],
  ['21:9', 21 / 9],
  ['2:1', 2],
  ['16:9', 16 / 9],
  ['1:1', 1],
];
const chooseRatio = (asset) =>
  choices.reduce((a, b) =>
    Math.abs(b[1] - asset.width / asset.height) < Math.abs(a[1] - asset.width / asset.height)
      ? b
      : a,
  )[0];
try {
  const banners = new Map();
  for (const source of bannerSources) {
    const targetUrl = source.targetUrl ? new URL(source.targetUrl) : null;
    if (targetUrl && targetUrl.origin !== 'https://daromarket.com') {
      throw Error('Unexpected external banner target: ' + targetUrl.origin);
    }
    const targetPath = targetUrl?.pathname ?? null;
    const preexisting = (
      await pool.query(
        'select id,status from merchandising_banner where admin_name=$1 and status<>$2',
        [source.name, 'archived'],
      )
    ).rows[0];
    if (preexisting) {
      const currentBanner = await writeTransaction(db, (tx) => merch.getBanner(tx, preexisting.id));
      if (currentBanner.targetPath !== targetPath) {
        await writeTransaction(db, (tx) =>
          merch.updateBanner(tx, actor(), currentBanner.id, currentBanner.version, {
            targetMode: 'link',
            targetPath,
            dynamicTargetType: null,
            dynamicTargetId: null,
          }),
        );
        console.log('Reconciled source target', source.name);
      }
      banners.set(source.name, preexisting.id);
      continue;
    }
    const asset = await ensureMedia(source.name, source.sourceUrl);
    await ensureWideDerivatives(asset, source.sourceUrl);
    const created = await writeTransaction(db, (tx) =>
      merch.createBanner(tx, actor(), {
        adminName: source.name,
        title: null,
        altText:
          source.position === 1
            ? `بنر اصلی دارومارکت ${source.index + 1}`
            : source.position === 13
              ? `بنر شبکه اجتماعی دارومارکت ${source.index + 1}`
              : `بنر تبلیغاتی دارومارکت ${source.index + 1}`,
        mediaAssetId: asset.assetId,
        targetMode: 'link',
        targetPath,
        dynamicTargetType: null,
        dynamicTargetId: null,
        ratio: chooseRatio(asset),
      }),
    );
    await writeTransaction(db, (tx) =>
      merch.activateBanner(
        tx,
        actor(),
        created.id,
        created.version,
        'Imported from observed public homepage 2026-10-11',
      ),
    );
    banners.set(source.name, created.id);
    console.log('Imported banner', source.name);
  }
  let bannerList = (
    await pool.query(
      "select id from merchandising_banner_list where admin_name='Legacy home / promotional banners' and status<>'archived'",
    )
  ).rows[0];
  if (!bannerList) {
    const ids = bannerSources
      .filter((item) => item.position === 2)
      .map((item) => banners.get(item.name));
    const created = await writeTransaction(db, (tx) =>
      merch.createBannerList(tx, actor(), {
        adminName: 'Legacy home / promotional banners',
        displayName: null,
        bannerIds: ids,
      }),
    );
    await writeTransaction(db, (tx) =>
      merch.activateBannerList(
        tx,
        actor(),
        created.id,
        created.version,
        'Observed public homepage two-banner group',
      ),
    );
    bannerList = { id: created.id };
  }
  let socialBannerList = (
    await pool.query(
      "select id from merchandising_banner_list where admin_name='Legacy home / social banners' and status<>'archived'",
    )
  ).rows[0];
  if (!socialBannerList) {
    const ids = bannerSources
      .filter((item) => item.position === 13)
      .map((item) => banners.get(item.name));
    const created = await writeTransaction(db, (tx) =>
      merch.createBannerList(tx, actor(), {
        adminName: 'Legacy home / social banners',
        displayName: null,
        bannerIds: ids,
      }),
    );
    await writeTransaction(db, (tx) =>
      merch.activateBannerList(
        tx,
        actor(),
        created.id,
        created.version,
        'Observed public homepage social images',
      ),
    );
    socialBannerList = { id: created.id };
  }
  const collectionIds = new Map();
  for (const source of collections) {
    const adminName = `Legacy home / collection ${source.position}`;
    const existing = (
      await pool.query(
        'select id,status from product_collection where admin_name=$1 and status<>$2',
        [adminName, 'archived'],
      )
    ).rows[0];
    if (existing) {
      if (source.position === 7 && !source.missing.length && existing.status === 'draft') {
        const before = await writeTransaction(db, (tx) => merch.getCollection(tx, existing.id));
        if (before.adminName !== adminName)
          throw Error('Unexpected collection identity during reconciliation');
        const updated = await writeTransaction(db, (tx) =>
          merch.replaceCollectionSelection(tx, actor(), existing.id, before.version, {
            productIds: source.ids,
            brandIds: [],
            categoryIds: [],
            collectionIds: [],
            searchQueries: [],
          }),
        );
        await writeTransaction(db, (tx) =>
          merch.activateCollection(
            tx,
            actor(),
            existing.id,
            updated.version,
            'Completed twelve verified source homepage product references',
          ),
        );
        console.log('Completed imported new-products collection', source.ids.length);
      }
      collectionIds.set(source.position, { id: existing.id, enabled: source.missing.length === 0 });
      continue;
    }
    const created = await writeTransaction(db, (tx) =>
      merch.createCollection(tx, actor(), {
        adminName,
        displayName: source.name,
        sortMode: 'manual',
        minDiscountPercent: null,
        maxDiscountPercent: null,
        productIds: source.ids,
        brandIds: [],
        categoryIds: [],
        collectionIds: [],
        searchQueries: [],
        backgroundType: 'none',
        backgroundColor: null,
        gradientFrom: null,
        gradientTo: null,
        gradientAngle: 135,
        leadMediaAssetId: null,
      }),
    );
    if (!source.missing.length && source.ids.length) {
      await writeTransaction(db, (tx) =>
        merch.activateCollection(
          tx,
          actor(),
          created.id,
          created.version,
          'Observed homepage product selection 2026-10-11',
        ),
      );
    }
    collectionIds.set(source.position, { id: created.id, enabled: source.missing.length === 0 });
    console.log('Imported collection', adminName, `${source.ids.length}/${source.total} mapped`);
  }
  const empty = (sectionType, title = null) => ({
    sectionType,
    title,
    enabled: true,
    maxItems: null,
    productCollectionId: null,
    bannerListId: null,
    bannerIds: [],
    landingIds: [],
    brandIds: [],
    categoryIds: [],
    readingsSource: null,
    readingArticleIds: [],
    readingCategoryId: null,
    readingTagId: null,
  });
  const sections = [];
  const hero = empty('mega_banner');
  hero.bannerIds = bannerSources
    .filter((item) => item.position === 1)
    .map((item) => banners.get(item.name));
  sections.push(hero);
  const promo = empty('banner_list');
  promo.bannerListId = bannerList.id;
  sections.push(promo);
  const appendCollection = (position) => {
    const source = collections.find((row) => row.position === position);
    const reference = collectionIds.get(position);
    const row = empty('product_collection', source.name);
    row.productCollectionId = reference.id;
    row.enabled = reference.enabled;
    row.maxItems = Math.min(12, source.total);
    sections.push(row);
  };
  appendCollection(3);
  const brandRow = empty('brand_row', 'برترین برندهای بهداشتی');
  brandRow.brandIds = brands.map((item) => item.id).filter(Boolean);
  brandRow.enabled = brands.every((item) => item.id);
  if (brandRow.brandIds.length) sections.push(brandRow);
  const sportsRow = empty('category_row', 'برترین مکمل های ورزشی');
  sportsRow.categoryIds = sports.map((item) => item.id).filter(Boolean);
  sportsRow.enabled = sports.every((item) => item.id);
  if (sportsRow.categoryIds.length) sections.push(sportsRow);
  appendCollection(7);
  appendCollection(9);
  appendCollection(10);
  const articleCount = Number(
    (await pool.query("select count(*) total from content_article where status='published'"))
      .rows[0]?.total ?? 0,
  );
  if (articleCount) {
    const readings = empty('readings', 'خواندنی ها');
    readings.readingsSource = 'latest';
    readings.maxItems = 12;
    sections.push(readings);
  }
  const social = empty('banner_list');
  social.bannerListId = socialBannerList.id;
  sections.push(social);
  const goalRow = () => {
    const row = empty('category_row', 'طبق هدفت خرید کن!');
    row.categoryIds = goals.map((item) => item.id).filter(Boolean);
    row.enabled = goals.length === 6 && goals.every((item) => item.id);
    row.maxItems = 6;
    return row;
  };
  sections.unshift(goalRow());
  sections.splice(7, 0, goalRow());
  const current = await writeTransaction(db, (tx) => merch.getHomeTemplate(tx));
  const initialSeedShape =
    current.sections.length === 9 &&
    current.sections[0]?.sectionType === 'mega_banner' &&
    current.sections[1]?.sectionType === 'banner_list' &&
    current.sections[8]?.sectionType === 'readings' &&
    current.sections.every((item) => item.title !== 'طبق هدفت خرید کن!');
  const priorSeedShape =
    current.sections.length === 12 &&
    current.sections.every(
      (item, index) =>
        item.sectionType === sections[index]?.sectionType &&
        item.title === sections[index]?.title &&
        item.enabled === sections[index]?.enabled &&
        item.productCollectionId === sections[index]?.productCollectionId &&
        item.bannerListId === sections[index]?.bannerListId &&
        JSON.stringify(item.bannerIds) === JSON.stringify(sections[index]?.bannerIds) &&
        JSON.stringify(item.brandIds) === JSON.stringify(sections[index]?.brandIds) &&
        JSON.stringify(item.categoryIds) === JSON.stringify(sections[index]?.categoryIds),
    );
  const limitsNeedUpdate =
    priorSeedShape &&
    current.sections.some((item, index) => item.maxItems !== sections[index]?.maxItems);
  const safeInitialHomeUpgrade =
    current.sections.length === 12 &&
    current.sections[0]?.sectionType === 'category_row' &&
    current.sections[0]?.enabled === false &&
    current.sections[0]?.categoryIds.length === 0 &&
    current.sections[4]?.sectionType === 'brand_row' &&
    !current.sections[4]?.enabled &&
    current.sections[4]?.brandIds.length === 8 &&
    current.sections[5]?.sectionType === 'category_row' &&
    !current.sections[5]?.enabled &&
    current.sections[5]?.categoryIds.length === 1 &&
    current.sections[6]?.title === 'محصولات جدید' &&
    !current.sections[6]?.enabled &&
    current.sections[7]?.sectionType === 'category_row' &&
    !current.sections[7]?.enabled &&
    current.sections[7]?.categoryIds.length === 0 &&
    [1, 2, 3, 8, 9, 10, 11].every(
      (index) =>
        current.sections[index]?.sectionType === sections[index]?.sectionType &&
        current.sections[index]?.title === sections[index]?.title &&
        current.sections[index]?.productCollectionId === sections[index]?.productCollectionId &&
        current.sections[index]?.bannerListId === sections[index]?.bannerListId &&
        JSON.stringify(current.sections[index]?.bannerIds) ===
          JSON.stringify(sections[index]?.bannerIds),
    );
  if (
    current.scheduledPublication ||
    (current.sections.length && !initialSeedShape && !limitsNeedUpdate && !safeInitialHomeUpgrade)
  ) {
    console.log('Existing custom homepage draft remains untouched; resource import only.');
  } else {
    const result = await writeTransaction(db, (tx) =>
      merch.updateHomeTemplateDraft(tx, actor(), current.version, {
        reason: 'Observed home capture; unmatched taxonomy rows disabled; review before publish',
        sections,
      }),
    );
    console.log('Saved homepage draft revision', result.version, sections.length);
  }
  console.log(
    'Import resources prepared; review unresolved mappings and preview the draft before publication.',
  );
} finally {
  await media.close();
  await storage.close();
  await database.close();
}
