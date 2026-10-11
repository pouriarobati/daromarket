// Public home taxonomy and artwork reconciliation. Local dev only; --apply-local to write.
import fs from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import sharp from '../../apps/api/node_modules/sharp/dist/index.cjs';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { loadSecurityConfig } from '../../apps/api/dist/config/security.js';
import { writeTransaction } from '../../apps/api/dist/foundation/transaction.js';
import * as taxonomy from '../../apps/api/dist/modules/taxonomy/application.js';
import * as seo from '../../apps/api/dist/modules/seo/application.js';
import {
  authorizeUpload,
  mediaApplication,
} from '../../apps/api/dist/modules/media/application.js';

const apply = process.argv.includes('--apply-local');
const root = new URL('../../', import.meta.url);
const data = JSON.parse(
  fs.readFileSync(new URL('references/current-site/home-catalog-2026-10-11.json', root), 'utf8'),
);
if (
  data.source !== 'https://daromarket.com/' ||
  data.homeLinks['4'].length !== 10 ||
  data.categoryNodes.length < 15
)
  throw Error('Unexpected public catalog snapshot');
for (const file of ['api.env', 'security.env']) {
  for (const line of fs.readFileSync(new URL('.local/' + file, root), 'utf8').split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
  }
}
const backend = loadBackendConfig(process.env);
const url = new URL(backend.database.url);
if (
  backend.environment !== 'development' ||
  !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
  url.pathname !== '/daromarket'
)
  throw Error('Refusing nonlocal development write');
const database = createDatabase(backend.database, () => {});
const { db, pool } = database;
const normalized = (x) =>
  String(x ?? '')
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
const normalizePath = (x) =>
  decodeURIComponent(new URL(x).pathname).normalize('NFC').replace(/\/$/, '').toLowerCase();
const brandSource = data.homeLinks['4'].map((x) => ({
  record: x.wpRecord,
  sourceUrl: x.sourceUrl,
}));
const categoryImage = new Map();
for (const i of ['0', '5', '8'])
  for (const entry of data.homeLinks[i]) {
    const record = entry.wpRecord ?? entry.suggestedRecord;
    if (record && !categoryImage.has(record.id)) categoryImage.set(record.id, entry.sourceUrl);
  }
console.log(
  JSON.stringify(
    {
      mode: apply ? 'apply-local' : 'dry-run',
      brandSources: brandSource.map((x) => x.record?.name),
      categoryNodes: data.categoryNodes.map((x) => ({
        id: x.id,
        parent: x.parent,
        name: x.name,
        art: categoryImage.has(x.id),
      })),
    },
    null,
    2,
  ),
);
if (!apply) {
  await database.close();
  process.exit(0);
}
const admin = (
  await pool.query(
    "select principal_id from admin_user where display_name='Local Admin' and status='active' limit 1",
  )
).rows[0];
if (!admin?.principal_id) throw Error('Missing local admin principal');
const actor = () => ({
  principalId: admin.principal_id,
  serviceCode: null,
  requestId: randomUUID(),
  operationId: randomUUID(),
});
const namespace = (
  await pool.query(
    "select id from route_namespace where host_scope='http://localhost:3000' and locale='fa'",
  )
).rows[0];
if (!namespace) throw Error('Missing local route namespace');
const media = mediaApplication(db, backend.storage, loadSecurityConfig(process.env));
const stateFile = new URL('.local/import-home-taxonomy-progress.json', root);
const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
const save = () => fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
async function assetFor(url) {
  if (!url) return null;
  const parsed = new URL(url);
  if (
    parsed.origin !== 'https://daromarket.com' ||
    !parsed.pathname.startsWith('/wp-content/uploads/')
  )
    throw Error('Unsafe media URL');
  const cached = state[url];
  if (cached) {
    const row = (await pool.query('select state from media_asset where id=$1', [cached])).rows[0];
    if (row?.state === 'ready') return cached;
    throw Error('Previous asset processing incomplete ' + url);
  }
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok)
    throw Error('Source media not available ' + response.status + ' ' + parsed.pathname);
  const raw = Buffer.from(await response.arrayBuffer());
  if (raw.length > 10485760) throw Error('Oversized source image');
  const bytes = await sharp(raw, { animated: false, limitInputPixels: 40000000 })
    .rotate()
    .webp({ quality: 90 })
    .toBuffer();
  const digest = createHash('sha256').update(bytes).digest();
  const previous = (
    await pool.query(
      "select id from media_asset where source_sha256=$1 and state='ready' limit 1",
      [digest],
    )
  ).rows[0];
  if (previous) {
    state[url] = previous.id;
    save();
    return previous.id;
  }
  const op = actor();
  const auth = await writeTransaction(db, (tx) =>
    authorizeUpload(tx, op, {
      filename:
        'home-taxonomy-' + createHash('sha256').update(url).digest('hex').slice(0, 18) + '.webp',
      contentType: 'image/webp',
      sizeBytes: bytes.length,
    }),
  );
  const receipt = await media.upload(op, auth.assetId, bytes, 'image/webp');
  await media.finalize(op, auth.assetId, { uploadIntentId: auth.uploadIntentId, ...receipt });
  state[url] = auth.assetId;
  save();
  for (let n = 0; n < 120; n++) {
    const row = (await pool.query('select state from media_asset where id=$1', [auth.assetId]))
      .rows[0];
    if (row?.state === 'ready') return auth.assetId;
    if (row?.state === 'failed') throw Error('Media processing failed for ' + parsed.pathname);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error('Media processing timeout for ' + parsed.pathname);
}
async function findEntity(kind, name, url) {
  const table = kind === 'brand' ? 'brand' : 'category';
  const field = kind + '_id';
  const rows = (
    await pool.query(`select e.id,e.name,e.media_asset_id,r.id route_id,r.version route_version,r.normalized_path
    from ${table} e left join route_claim r on r.${field}=e.id and r.status='active' where e.status='active'`)
  ).rows;
  const byRoute = rows.filter(
    (x) =>
      x.normalized_path &&
      decodeURIComponent(x.normalized_path).replace(/\/$/, '').normalize('NFC').toLowerCase() ===
        normalizePath(url),
  );
  if (byRoute.length > 1) throw Error('Duplicate canonical route entity ' + url);
  if (byRoute.length === 1) {
    if (normalized(byRoute[0].name) !== normalized(name))
      throw Error('Existing route title mismatch ' + url);
    return byRoute[0];
  }
  const byName = rows.filter((x) => normalized(x.name) === normalized(name));
  if (byName.length > 1) throw Error('Ambiguous ' + kind + ' name ' + name);
  return byName[0] ?? null;
}
const originalPath = (raw) => {
  const u = new URL(raw);
  if (u.origin !== 'https://daromarket.com') throw Error('Untrusted canonical URL');
  return u.pathname;
};
let newBrands = 0,
  newCategories = 0,
  images = 0;
try {
  for (const item of brandSource) {
    const source = item.record;
    if (!source) throw Error('Unmatched source brand');
    let existing = await findEntity('brand', source.name, source.permalink);
    const imageId = await assetFor(item.sourceUrl);
    if (!existing) {
      const result = await writeTransaction(db, async (tx) => {
        const created = await taxonomy.createBrand(tx, actor(), {
          name: source.name,
          mediaAssetId: imageId,
        });
        await seo.reserveRoute(tx, actor(), {
          ownerType: 'brand',
          ownerId: created.id,
          ownerVersion: created.version,
          namespaceId: namespace.id,
          path: originalPath(source.permalink),
          reason: 'Legacy home brand canonical route',
        });
        return created;
      });
      newBrands++;
      images++;
      console.log('NEW BRAND', source.name, result.id);
    } else {
      const existingBrand = await writeTransaction(db, (tx) => taxonomy.getBrand(tx, existing.id));
      if (!existing.media_asset_id && imageId) {
        await writeTransaction(db, (tx) =>
          taxonomy.updateBrand(tx, actor(), existing.id, existingBrand.version, {
            mediaAssetId: imageId,
          }),
        );
        images++;
      }
      if (
        existing.normalized_path &&
        normalizePath(source.permalink) !==
          decodeURIComponent(existing.normalized_path)
            .replace(/\/$/, '')
            .normalize('NFC')
            .toLowerCase()
      ) {
        await writeTransaction(db, (tx) =>
          seo.changeSlug(tx, actor(), existing.route_id, existing.route_version, {
            newPath: originalPath(source.permalink),
            reason: 'Canonical brand URL migration with local redirect',
          }),
        );
      }
      console.log('BRAND', source.name, existing.id);
    }
  }
  const idByWp = new Map();
  const unfinished = new Map(data.categoryNodes.map((node) => [node.id, node]));
  while (unfinished.size) {
    let progress = 0;
    for (const [wpId, node] of unfinished) {
      if (node.parent && !idByWp.has(node.parent)) continue;
      const path = originalPath(node.permalink);
      let existing = await findEntity('category', node.name, node.permalink);
      const assetId = await assetFor(categoryImage.get(wpId));
      const expectedParent = node.parent ? idByWp.get(node.parent) : null;
      if (existing) {
        const row = await writeTransaction(db, (tx) => taxonomy.getCategory(tx, existing.id));
        if (row.parentId !== expectedParent) {
          if (row.parentId || expectedParent) {
            throw Error('Existing category parent differs, review before import ' + node.name);
          }
        }
        if (!row.mediaAssetId && assetId) {
          await writeTransaction(db, (tx) =>
            taxonomy.updateCategory(tx, actor(), row.id, row.version, { mediaAssetId: assetId }),
          );
          images++;
        }
        if (
          existing.route_id &&
          decodeURIComponent(existing.normalized_path)
            .replace(/\/$/, '')
            .normalize('NFC')
            .toLowerCase() !== normalizePath(node.permalink)
        ) {
          await writeTransaction(db, (tx) =>
            seo.changeSlug(tx, actor(), existing.route_id, existing.route_version, {
              newPath: path,
              reason: 'Retain source WP category route with redirect from old local path',
            }),
          );
        }
      } else {
        const created = await writeTransaction(db, async (tx) => {
          const op = actor();
          const category = await taxonomy.createCategory(tx, op, {
            name: node.name,
            parentId: expectedParent,
            mediaAssetId: assetId,
            expectedStructureVersion: await taxonomy.structureVersion(tx, true),
            saleChannelPolicy: 'inherit',
          });
          await seo.reserveRoute(tx, op, {
            ownerType: 'category',
            ownerId: category.id,
            ownerVersion: category.version,
            namespaceId: namespace.id,
            path,
            reason: 'Observed public category permalink for homepage',
          });
          await taxonomy.activateCategory(
            tx,
            op,
            category.id,
            category.version,
            'Observed public legacy homepage category',
          );
          return category;
        });
        newCategories++;
        if (assetId) images++;
        existing = { id: created.id };
      }
      idByWp.set(wpId, existing.id);
      unfinished.delete(wpId);
      progress++;
      console.log('CATEGORY', wpId, node.name, existing.id);
    }
    if (!progress)
      throw Error('Unresolved source taxonomy parent/cycle: ' + [...unfinished.keys()].join(','));
  }
  console.log(
    JSON.stringify({ newBrands, newCategories, images, totalCategoriesMapped: idByWp.size }),
  );
} finally {
  await media.close();
  await database.close();
}
