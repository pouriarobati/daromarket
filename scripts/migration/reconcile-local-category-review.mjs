/**
 * One-off, local-only taxonomy correction approved 2026-10-26.
 * Product/SKU weights are untouched. Regular Admin product-edit weight guards remain enforced.
 * Run without arguments for a strict dry run. Apply only from D:/Daromarket/main:
 * node scripts/migration/reconcile-local-category-review.mjs --apply-local
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { writeTransaction } from '../../apps/api/dist/foundation/transaction.js';
import { audit } from '../../apps/api/dist/foundation/records.js';
import * as catalog from '../../apps/api/dist/modules/catalog/application.js';
import { publicProductChanged, lockDiscovery } from '../../apps/api/dist/workflows/publication.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const main = root.toLowerCase().includes('\\worktrees\\')
  ? resolve(root, '..', '..', 'main')
  : root;
const apply = process.argv.includes('--apply-local');
if (process.argv.length !== (apply ? 3 : 2)) throw Error('Use no arguments or --apply-local');
if (apply && (root.toLowerCase() !== main.toLowerCase() || basename(root).toLowerCase() !== 'main'))
  throw Error('Apply only from the stable D:/Daromarket/main worktree');
for (const line of readFileSync(resolve(main, '.local', 'api.env'), 'utf8').split(/\r?\n/)) {
  const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
  if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
const config = loadBackendConfig(process.env);
const dbUrl = new URL(config.database.url);
if (
  config.environment !== 'development' ||
  !['localhost', '127.0.0.1', '[::1]'].includes(dbUrl.hostname) ||
  dbUrl.pathname !== '/daromarket'
)
  throw Error('Refusing any non-local database');

const taxonomy = {
  equipment: ['975aec5f-3feb-4c48-84d6-d63fb273dfd8', 'تجهیزات پزشکی', null],
  mother: ['f50e9430-0e46-477e-94cb-87bba22c818d', 'مادر و کودک', null],
  hygiene: ['4eec7dbf-5858-4502-ae4a-6acd63644f39', 'بهداشتی', null],
  supplements: ['4c0b415a-b9b8-4c8a-ac7b-6ca81f0bd75a', 'مکمل ها', null],
  sexual: ['01e75c37-7176-4f0d-bf4f-f1354c4813f4', 'محصولات جنسی', 'hygiene'],
  skin: ['73dae99e-eab7-4d54-a444-c3442cf8c750', 'مراقبت از پوست و مو', 'hygiene'],
  men: ['eb877bdc-5109-46d9-b021-559cdb335b3a', 'مکمل های آقایان', 'supplements'],
  women: ['f852b02f-cc11-4cfe-8bbe-700c8b4cba8c', 'مکمل های بانوان', 'supplements'],
  children: ['b737f618-a709-4235-8aa5-dcba2ba123cf', 'مکمل های کودکان', 'supplements'],
  general: ['55b0a031-bc55-47d4-9659-b66ddc4418a2', 'مکمل های عمومی', 'supplements'],
};
const known = Object.fromEntries(Object.entries(taxonomy).map(([key, entry]) => [key, entry[0]]));
const assign = (id, titleFragment, keys, primaryKey, evidence) => ({
  id,
  titleFragment,
  mode: 'verified',
  keys,
  primaryKey,
  evidence,
});
const review = (id, titleFragment, expectedKey, reason) => ({
  id,
  titleFragment,
  mode: 'manual-review',
  keys: [],
  primaryKey: null,
  expectedKeys: ['supplements', expectedKey],
  reason,
});
// This is deliberately small: the other 148 unclassified products remain unassigned.
// No broad 'all vitamins are general supplements' fallback is allowed.
const operations = [
  assign(
    'fc5d86c3-c4d1-4818-a83b-be8d0b641a2e',
    'اکیوچک مدل اکتیو',
    ['equipment'],
    'equipment',
    'https://zartoshtpharmacy.com/',
  ),
  assign(
    '5bf007a6-c831-4cb6-b5fe-8920c6f85c56',
    'اکیوچک مدل اینستنت',
    ['equipment'],
    'equipment',
    'https://kiantebmed.com/',
  ),
  assign(
    'b185129c-c0dd-49eb-b402-fc38f0363457',
    'اکیوچک مدل پرفورما',
    ['equipment'],
    'equipment',
    'https://kiantebmed.com/',
  ),
  assign(
    'ce0423b1-c554-4b7a-8828-2c9211944b2c',
    'سرلاک نوتری بیسکوییت',
    ['mother'],
    'mother',
    'https://darukade.com/products/supplement-complementary-feeding-for-babies-318/biscuit-cerelac-nutri-biscuit-wheat-27532',
  ),
  assign(
    '9eb275a4-d413-4453-9da9-613a232d2be7',
    'ژل ضدبارداری فانتاژیا',
    ['hygiene', 'sexual'],
    'sexual',
    'https://www.fereshtesafaei.com/',
  ),
  assign(
    '5c8fccb6-85ee-45a1-9db3-48440804ffc5',
    'سرم ضدلک',
    ['hygiene', 'skin'],
    'skin',
    'Topical anti-spot skin serum, not an oral supplement',
  ),
  assign(
    '0c4a87c3-f4c6-4a2e-a0b4-86834b29c416',
    'پروستافورت نوتراکس',
    ['supplements', 'men'],
    'men',
    'https://darunex.com/product/nutrax-prostafort-capsules/',
  ),
  assign(
    '5b4ebc1c-f4a1-4799-a2b5-1a47c608e972',
    'فم استایل',
    ['supplements', 'women'],
    'women',
    'https://darunex.com/product/femstyle-1-pill/',
  ),
  assign(
    '259791c4-3155-4bed-b3cc-1c7051f94cdb',
    'منوسوف پلاس',
    ['supplements', 'women'],
    'women',
    'https://mosbatesabz.com/product/natiris-menosof-plus-tablets/',
  ),
  assign(
    '352caba6-47e7-4e91-b4a0-82d25cddd29c',
    'قطره آ+د کامویت',
    ['supplements', 'children'],
    'children',
    'https://www.digikala.com/product/dkp-7411367/',
  ),
  review(
    'f7b2d3b5-ddd0-44e7-9565-69aa1bd06288',
    'پاستیل مولتی ویتامین دکتر بن',
    'general',
    'Specific child category preferable; defer to human',
  ),
  review(
    'dfce0145-7eb1-4073-a910-f0cacd6a5e3a',
    'شربت رویال ویت رها',
    'general',
    'Child-oriented; defer to human',
  ),
  review(
    '5d940e6b-c293-41b4-9641-4f9db49be9bf',
    'شربت مولتی سانستول بدون قند',
    'general',
    'Mixed age groups',
  ),
  review(
    '5d89a607-ba8a-46ff-a390-df48ae77ba9e',
    'شربت مولتی ویتامین سانستول',
    'general',
    'Child-oriented; defer to human',
  ),
  review(
    '77fc2b08-cc92-457d-8bde-78ab36225670',
    'سیستین B6 زینک',
    'general',
    'No exact oral hair supplement category',
  ),
  review(
    'ff3e46ff-df60-413b-806f-267cea6ac27a',
    'مولتیرال من',
    'general',
    'Men-specific; defer to human',
  ),
  review(
    '85f4480e-826d-483b-b541-ce7b11d14be2',
    'ید و فولیک اسید',
    'general',
    'Women-specific; defer to human',
  ),
  review(
    'b09a427d-fb5b-46db-bb80-eae2c7378e9f',
    'قطره آهن فروسیدال',
    'general',
    'Age group uncertain',
  ),
  review(
    '64331089-77c8-45cf-8eda-d92a7c4274be',
    'قطره سیموویت ویتامین آ+د',
    'general',
    'Child-oriented; defer to human',
  ),
  review(
    '0d62a228-3880-4681-ad6d-23797059e615',
    'قطره فولیک اسید فولیمکس',
    'women',
    'Mixed age groups and indications',
  ),
  review(
    '27ed9756-c06a-4ce2-909e-2f3e0944d188',
    'نوفرما نچرالز',
    'general',
    '50+ formulation; defer to human',
  ),
];
if (operations.length !== 21 || new Set(operations.map((x) => x.id)).size !== 21)
  throw Error('Reconciliation manifest has unexpected targets');

const database = createDatabase(config.database, () => {});
const { db, pool } = database;
const eq = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
try {
  const entries = await pool.query(
    'select id::text,name,parent_id::text,status from category where id=any($1::uuid[])',
    [Object.values(known)],
  );
  const byCategory = new Map(entries.rows.map((r) => [r.id, r]));
  for (const [key, [id, name, parentKey]] of Object.entries(taxonomy)) {
    const actual = byCategory.get(id);
    if (
      !actual ||
      actual.name !== name ||
      actual.status !== 'active' ||
      actual.parent_id !== (parentKey ? known[parentKey] : null)
    )
      throw Error('Category contract drift: ' + key);
  }
  const rows = await pool.query(
    'select p.id::text,p.title,p.version::text,p.sale_channel_mode,p.archived_at,p.primary_category_id::text,coalesce((select array_agg(category_id::text order by category_id) from product_category where product_id=p.id),array[]::text[]) as category_ids from product p where p.id=any($1::uuid[])',
    [operations.map((o) => o.id)],
  );
  if (rows.rows.length !== operations.length) throw Error('Some target products are missing');
  const beforeById = new Map(rows.rows.map((r) => [r.id, r]));
  const prepared = operations.map((o) => {
    const before = beforeById.get(o.id);
    const expectedIds = (o.expectedKeys ?? []).map((key) => known[key]);
    if (
      !before ||
      before.archived_at ||
      !before.title.includes(o.titleFragment) ||
      before.sale_channel_mode === 'inherit_from_category' ||
      !eq(before.category_ids, expectedIds) ||
      before.primary_category_id !== (o.mode === 'manual-review' ? known[o.expectedKeys[1]] : null)
    )
      throw Error('Unexpected product state, refusing partial update: ' + o.id);
    const afterIds = o.keys.map((key) => known[key]);
    return { ...o, before, afterIds, afterPrimaryId: o.primaryKey ? known[o.primaryKey] : null };
  });
  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply-local' : 'dry-run',
        database: dbUrl.pathname,
        productCount: prepared.length,
        verifiedAssignments: prepared.filter((p) => p.mode === 'verified').length,
        clearedForManualReview: prepared.filter((p) => p.mode === 'manual-review').length,
        items: prepared.map((p) => ({
          productId: p.id,
          title: p.before.title,
          mode: p.mode,
          before: {
            categoryIds: p.before.category_ids,
            primaryCategoryId: p.before.primary_category_id,
          },
          after: { categoryIds: p.afterIds, primaryCategoryId: p.afterPrimaryId },
          evidence: p.evidence ?? p.reason,
        })),
      },
      null,
      2,
    ),
  );
  if (apply) {
    const admin = (
      await pool.query(
        "select principal_id from admin_user where display_name='Local Admin' and status='active' limit 1",
      )
    ).rows[0];
    if (!admin) throw Error('Local Admin actor missing');
    const batchId = randomUUID();
    const backupDir = resolve(main, '.local', 'taxonomy-reconciliation');
    mkdirSync(backupDir, { recursive: true });
    const backupPath = resolve(backupDir, 'before-' + batchId + '.json');
    writeFileSync(
      backupPath,
      JSON.stringify(
        {
          batchId,
          date: new Date().toISOString(),
          items: prepared.map((p) => ({
            productId: p.id,
            title: p.before.title,
            version: p.before.version,
            categoryIds: p.before.category_ids,
            primaryCategoryId: p.before.primary_category_id,
          })),
        },
        null,
        2,
      ),
      { flag: 'wx' },
    );
    console.log('BACKUP_CREATED ' + backupPath);
    await writeTransaction(db, async (tx) => {
      await lockDiscovery(tx);
      for (const p of prepared) {
        const current = await catalog.getProduct(tx, p.id);
        if (
          current.version !== p.before.version ||
          !eq(current.categoryIds, p.before.category_ids) ||
          current.primaryCategoryId !== p.before.primary_category_id
        )
          throw Error('Concurrent product mutation: ' + p.id);
        const actor = {
          principalId: admin.principal_id,
          serviceCode: null,
          operationId: batchId,
          requestId: randomUUID(),
        };
        await catalog.updateProduct(tx, actor, p.id, current.version, {
          categoryIds: p.afterIds,
          primaryCategoryId: p.afterPrimaryId,
        });
        await audit(
          tx,
          actor,
          'catalog.product.local-taxonomy-review',
          'Product',
          p.id,
          ['categories'],
          p.mode === 'manual-review' ? 'manual-review-needed' : 'externally-verified',
        );
        await publicProductChanged(tx, actor, p.id, config.host, ['categories'], false);
      }
    });
    console.log('LOCAL_TAXONOMY_RECONCILIATION_OK ' + batchId);
  }
} finally {
  await database.close();
}
