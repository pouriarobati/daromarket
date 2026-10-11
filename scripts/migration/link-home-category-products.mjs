// Reconcile public Woo category membership for only the homepage taxonomy subtree.
// Non-destructive: appends proven memberships, preserves all existing ones.
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { writeTransaction } from '../../apps/api/dist/foundation/transaction.js';
import * as catalog from '../../apps/api/dist/modules/catalog/application.js';
import { publicProductChanged, lockDiscovery } from '../../apps/api/dist/workflows/publication.js';
const root = new URL('../../', import.meta.url);
const source = JSON.parse(
  fs.readFileSync(new URL('.local/home-category-membership.json', root), 'utf8'),
);
const reference = JSON.parse(
  fs.readFileSync(new URL('references/current-site/home-catalog-2026-10-11.json', root), 'utf8'),
);
if (
  source.source !== 'https://daromarket.com/' ||
  source.products.length !== 1765 ||
  reference.categoryNodes.length < 15
)
  throw Error('Unexpected public capture; no local modifications allowed');
for (const line of fs.readFileSync(new URL('.local/api.env', root), 'utf8').split(/\r?\n/)) {
  const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
  if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
const cfg = loadBackendConfig(process.env);
const u = new URL(cfg.database.url);
if (
  cfg.environment !== 'development' ||
  !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) ||
  u.pathname !== '/daromarket'
)
  throw Error('Refusing non-local database');
const apply = process.argv.includes('--apply-local');
const database = createDatabase(cfg.database, () => {});
const { db, pool } = database;
const normalizeUrl = (s) => decodeURIComponent(s).normalize('NFC').replace(/\/$/, '').toLowerCase();
const categories = (
  await pool.query(`select c.id,r.normalized_path from category c
  join route_claim r on r.category_id=c.id and r.status='active' where c.status='active'`)
).rows;
const localCategories = new Map(categories.map((x) => [normalizeUrl(x.normalized_path), x.id]));
const sourceCategories = new Map(
  reference.categoryNodes.map((x) => [
    x.id,
    localCategories.get(normalizeUrl(new URL(x.permalink).pathname)),
  ]),
);
if ([...sourceCategories.values()].some((x) => !x))
  throw Error('Homepage source categories not fully migrated');
const routes = (
  await pool.query(`select p.id,r.normalized_path,p.title from product p
  join route_claim r on r.product_id=p.id and r.status='active' where p.active`)
).rows;
const localProducts = new Map(routes.map((x) => [normalizeUrl(x.normalized_path), x.id]));
const localSku = (await pool.query("select product_id,code from sku where code like 'LEGACY-WC-%'"))
  .rows;
const bySku = new Map(localSku.map((x) => [x.code, x.product_id]));
const memberships = (await pool.query('select product_id,category_id from product_category')).rows;
const current = new Map();
for (const { product_id, category_id } of memberships) {
  const a = current.get(product_id) ?? [];
  a.push(category_id);
  current.set(product_id, a);
}
let missing = 0;
const updates = new Map();
for (const item of source.products) {
  const cats = item.categoryIds.map((x) => sourceCategories.get(x)).filter(Boolean);
  if (!cats.length) continue;
  const path = normalizeUrl(new URL(item.permalink).pathname);
  const productId = localProducts.get(path) ?? bySku.get('LEGACY-WC-' + item.id);
  if (!productId) {
    missing++;
    continue;
  }
  const desired = [...new Set(cats.filter((x) => !(current.get(productId) ?? []).includes(x)))];
  if (desired.length) {
    const existing = updates.get(productId) ?? [];
    updates.set(productId, [...new Set([...existing, ...desired])]);
  }
}
const expected = [...updates.entries()];
console.log(
  JSON.stringify(
    {
      mode: apply ? 'apply-local' : 'dry-run',
      sourceProducts: source.products.length,
      sourceCategories: sourceCategories.size,
      productsToUpdate: expected.length,
      unmappedSourceProductsWithHomeCategory: missing,
      newRelations: expected.reduce((a, [, ids]) => a + ids.length, 0),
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
if (!admin) throw Error('Local admin missing');
const actor = () => ({
  principalId: admin.principal_id,
  serviceCode: null,
  operationId: randomUUID(),
  requestId: randomUUID(),
});
let completed = 0;
try {
  for (const [productId, addition] of expected) {
    await writeTransaction(db, async (tx) => {
      await lockDiscovery(tx);
      const before = await catalog.getProduct(tx, productId);
      const categories = [...new Set([...before.categoryIds, ...addition])];
      const primary = before.primaryCategoryId ?? categories[0];
      await catalog.updateProduct(tx, actor(), productId, before.version, {
        categoryIds: categories,
        primaryCategoryId: primary,
      });
      await publicProductChanged(tx, actor(), productId, cfg.host, ['categories'], false);
    });
    completed++;
    if (completed % 50 === 0 || completed === expected.length)
      console.log('Category membership progress', completed + '/' + expected.length);
  }
} finally {
  await database.close();
}
console.log('Category relations completed:', completed);
