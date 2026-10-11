// Idempotent local Catalog reconciliation from the captured public Store API.
// Audit by default; --apply-local writes ONLY development localhost/daromarket.
import fs from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import sharp from '../../apps/api/node_modules/sharp/dist/index.cjs';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { loadSecurityConfig } from '../../apps/api/dist/config/security.js';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { writeTransaction } from '../../apps/api/dist/foundation/transaction.js';
import * as catalog from '../../apps/api/dist/modules/catalog/application.js';
import * as productMedia from '../../apps/api/dist/modules/catalog/media.js';
import * as seo from '../../apps/api/dist/modules/seo/application.js';
import * as pricing from '../../apps/api/dist/modules/pricing/application.js';
import * as inventory from '../../apps/api/dist/modules/inventory/application.js';
import { lockDiscovery, publicProductChanged } from '../../apps/api/dist/workflows/publication.js';
import {
  authorizeUpload,
  mediaApplication,
} from '../../apps/api/dist/modules/media/application.js';

const apply = process.argv.includes('--apply-local');
const root = new URL('../../', import.meta.url);
const captured = JSON.parse(
  fs.readFileSync(new URL('references/current-site/home-catalog-2026-10-11.json', root), 'utf8'),
);
if (captured.source !== 'https://daromarket.com/' || captured.products.length !== 12)
  throw Error('Invalid capture');
function envFile(name) {
  for (const line of fs.readFileSync(new URL('.local/' + name, root), 'utf8').split(/\r?\n/)) {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (match) process.env[match[1]] = match[2].replace(/^"|"$/g, '');
  }
}
envFile('api.env');
envFile('security.env');
const config = loadBackendConfig(process.env);
const dbUrl = new URL(config.database.url);
if (
  config.environment !== 'development' ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(dbUrl.hostname) ||
  dbUrl.pathname !== '/daromarket'
)
  throw Error('Refusing non-local development database');
const database = createDatabase(config.database, () => {});
const { db, pool } = database;
const normalized = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\u200c\u200d()\[\]،,.-]/g, '')
    .toLowerCase();
const current = (
  await pool.query(`select p.id,p.title,s.code,r.normalized_path,b.name brand_name from product p
  left join sku s on s.product_id=p.id left join brand b on b.id=p.brand_id
  left join route_claim r on r.product_id=p.id and r.status='active'`)
).rows;
const comparablePath = (p) =>
  decodeURIComponent(String(p ?? ''))
    .normalize('NFC')
    .toLowerCase();
function matchExisting(item) {
  const byCode = current.filter((r) => r.code === 'LEGACY-WC-' + item.id);
  if (byCode.length === 1) return byCode[0];
  if (byCode.length > 1) throw Error('Ambiguous legacy SKU crosswalk ' + item.id);
  const byPath = current.filter(
    (r) =>
      comparablePath(r.normalized_path) === comparablePath(canonicalPath(item.permalink)) &&
      normalized(r.title) === normalized(item.name),
  );
  if (byPath.length > 1) throw Error('Ambiguous canonical path crosswalk ' + item.id);
  return byPath[0] ?? null;
}
const expected = captured.products.map((p) => ({
  id: p.id,
  name: p.name,
  existingProductId: matchExisting(p)?.id ?? null,
  brand: p.brands?.[0]?.name ?? null,
  priceToman: p.priceToman,
  images: p.imageUrls.length,
}));
console.log(
  JSON.stringify(
    {
      mode: apply ? 'apply-local' : 'dry-run',
      expected,
      missing: expected.filter((x) => !x.existingProductId).length,
    },
    null,
    2,
  ),
);
if (!apply) {
  await database.close();
  process.exit(0);
}
const activeBrands = (await pool.query("select id,name from brand where status='active'")).rows;
const brandMap = new Map(activeBrands.map((x) => [normalized(x.name), x.id]));
const admin = (
  await pool.query(
    "select principal_id from admin_user where display_name='Local Admin' and status='active' limit 1",
  )
).rows[0];
if (!admin?.principal_id) throw Error('Local Admin identity unavailable');
const actor = () => ({
  principalId: admin.principal_id,
  serviceCode: null,
  operationId: randomUUID(),
  requestId: randomUUID(),
});
const media = mediaApplication(db, config.storage, loadSecurityConfig(process.env));
const stateURL = new URL('.local/import-home-products-progress.json', root);
const state = fs.existsSync(stateURL) ? JSON.parse(fs.readFileSync(stateURL, 'utf8')) : {};
const persist = () => fs.writeFileSync(stateURL, JSON.stringify(state, null, 2));
async function ensureImage(item, url) {
  const saved = state['media-' + item.id];
  if (saved) {
    const row = (await pool.query('select state from media_asset where id=$1', [saved])).rows[0];
    if (row?.state === 'ready') return saved;
    throw Error('Previous media import incomplete for ' + item.id);
  }
  const origin = new URL(url);
  if (
    origin.origin !== 'https://daromarket.com' ||
    !origin.pathname.startsWith('/wp-content/uploads/')
  )
    throw Error('Untrusted product-media URL');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error('Product media GET ' + response.status);
  const raw = Buffer.from(await response.arrayBuffer());
  if (raw.length > 10485760) throw Error('Product media too large');
  const bytes = await sharp(raw, { animated: false, limitInputPixels: 40000000 })
    .rotate()
    .webp({ quality: 88 })
    .toBuffer();
  const digest = createHash('sha256').update(bytes).digest();
  const existing = (
    await pool.query(
      "select id from media_asset where source_sha256=$1 and state='ready' limit 1",
      [digest],
    )
  ).rows[0];
  if (existing) {
    state['media-' + item.id] = existing.id;
    persist();
    return existing.id;
  }
  const op = actor();
  const authorized = await writeTransaction(db, (tx) =>
    authorizeUpload(tx, op, {
      filename: 'legacy-home-' + item.id + '.webp',
      contentType: 'image/webp',
      sizeBytes: bytes.length,
    }),
  );
  const receipt = await media.upload(op, authorized.assetId, bytes, 'image/webp');
  await media.finalize(op, authorized.assetId, {
    uploadIntentId: authorized.uploadIntentId,
    ...receipt,
  });
  state['media-' + item.id] = authorized.assetId;
  persist();
  for (let n = 0; n < 120; n++) {
    const row = (
      await pool.query('select state from media_asset where id=$1', [authorized.assetId])
    ).rows[0];
    if (row?.state === 'ready') return authorized.assetId;
    if (row?.state === 'failed') throw Error('Media processing failed for ' + item.id);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error('Media processing timeout for ' + item.id);
}
function canonicalPath(link) {
  const url = new URL(link);
  if (url.origin !== 'https://daromarket.com' || !url.pathname.startsWith('/product/'))
    throw Error('Non-canonical source product URL');
  return url.pathname;
}
let createdCount = 0,
  attachedCount = 0;
try {
  const namespace = (
    await pool.query(
      "select id from route_namespace where host_scope='http://localhost:3000' and locale='fa' limit 1",
    )
  ).rows[0];
  if (!namespace) throw Error('Local canonical route namespace not configured');
  for (const item of captured.products) {
    if (!Number.isInteger(item.id) || item.id < 1 || item.type !== 'simple')
      throw Error('Invalid stable Woo source product');
    const skuCode = 'LEGACY-WC-' + item.id;
    const matched = matchExisting(item);
    if (matched && normalized(matched.title) !== normalized(item.name))
      throw Error('Existing Woo SKU title mismatch: ' + skuCode);
    if (matched) {
      console.log('EXISTING', item.id);
      continue;
    }
    if (!item.imageUrls?.length) throw Error('No source image for ' + item.id);
    const mediaId = await ensureImage(item, item.imageUrls[0]);
    const brandName = item.brands?.[0]?.name;
    const brandId = brandName ? brandMap.get(normalized(brandName)) : undefined;
    const shortDescription = String(item.shortDescription ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 900);
    const result = await writeTransaction(db, async (tx) => {
      await lockDiscovery(tx);
      const op = actor();
      const product = await catalog.createProduct(tx, op, {
        title: item.name,
        shortDescription,
        brandId,
        categoryIds: [],
        active: true,
        saleChannelMode: 'online_and_in_store',
      });
      const sku = await catalog.createSku(tx, op, product.id, product.version, {
        code: skuCode,
        options: [],
      });
      await catalog.skuTransition(
        tx,
        op,
        sku.id,
        sku.version,
        'enabled',
        'Observed public Woo simple product',
      );
      const latest = await catalog.getProduct(tx, product.id);
      await seo.reserveRoute(tx, op, {
        ownerType: 'product',
        ownerId: product.id,
        ownerVersion: latest.version,
        namespaceId: namespace.id,
        path: canonicalPath(item.permalink),
        reason: 'Retain canonical WordPress Product URL in home migration',
      });
      if (item.priceToman > 0) {
        const policy = await pricing.pricingPolicy(tx);
        const timestamp = await pricing.pricingNow(tx);
        await pricing.setPrice(tx, op, sku.id, null, undefined, {
          moneyUnitId: policy.moneyUnitId,
          financePolicyVersion: policy.financePolicyVersion,
          periods: [
            {
              validFrom: timestamp,
              selling: { amount: String(item.priceToman), unit: 'toman' },
              ...(item.regularPriceToman > item.priceToman
                ? { comparison: { amount: String(item.regularPriceToman), unit: 'toman' } }
                : {}),
            },
          ],
          reason: 'Observed public Store API price (IRT), imported as initial snapshot',
        });
      }
      const location = (await inventory.locations(tx)).items.find((x) => x.code === 'primary');
      if (!location) throw Error('Local primary stock location missing');
      await inventory.createAccount(tx, op, {
        skuId: sku.id,
        stockLocationId: location.id,
        initialOnHand: 0,
        reason: 'Stock count not provable from public Store API; fail closed at zero',
      });
      let version = (await catalog.getProduct(tx, product.id)).version;
      const attached = await productMedia.attach(
        tx,
        op,
        product.id,
        version,
        { assetId: mediaId, alt: item.name },
        'http://localhost:3100',
      );
      version = attached.ownerVersion;
      await productMedia.changeUsage(
        tx,
        op,
        product.id,
        attached.body.id,
        version,
        'primary',
        '',
        'http://localhost:3100',
      );
      await publicProductChanged(tx, op, product.id, 'http://localhost:3100', [
        'product',
        'brand',
        'sku',
        'route',
        'media',
        'price',
        'inventory',
      ]);
      return { productId: product.id, skuId: sku.id };
    });
    createdCount++;
    attachedCount++;
    console.log('IMPORTED', item.id, item.name, result.productId);
  }
  console.log(
    JSON.stringify({
      createdCount,
      attachedCount,
      expectedMissing: expected.filter((x) => !x.existingProductId).length,
    }),
  );
} finally {
  await media.close();
  await database.close();
}
