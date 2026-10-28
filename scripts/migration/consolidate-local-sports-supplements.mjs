/**
 * One-time, local-only sports taxonomy consolidation.
 * Dry run: node scripts/migration/consolidate-local-sports-supplements.mjs
 * Apply:   node scripts/migration/consolidate-local-sports-supplements.mjs --apply-local
 * Never runs against staging/production, and never silently re-applies.
 */
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const main = 'D:/Daromarket/main';
const { sql } = createRequire(resolve(main, 'apps/api/package.json'))('kysely');
const apply = process.argv.includes('--apply-local');
if (process.argv.length !== (apply ? 3 : 2)) throw Error('Use no arguments or --apply-local');
if (apply && resolve(root).toLowerCase() !== resolve(main).toLowerCase())
  throw Error('Apply only from the main worktree');

for (const line of readFileSync(resolve(main, '.local/api.env'), 'utf8').split(/\r?\n/)) {
  const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
  if (match) process.env[match[1]] = match[2].replace(/^"|"$/g, '');
}
const runtime = async (file) => import(pathToFileURL(resolve(main, 'apps/api/dist/', file)).href);
const { createDatabase } = await runtime('foundation/database.js');
const { loadBackendConfig } = await runtime('config/environment.js');
const { writeTransaction } = await runtime('foundation/transaction.js');
const { audit, appendEvent } = await runtime('foundation/records.js');
const catalog = await runtime('modules/catalog/application.js');
const { publicProductChanged, lockDiscovery } = await runtime('workflows/publication.js');
const { normalizeRoute } = await runtime('modules/seo/application.js');
const config = loadBackendConfig(process.env);
const u = new URL(config.database.url);
if (
  config.environment !== 'development' ||
  !['localhost', '127.0.0.1'].includes(u.hostname) ||
  u.pathname !== '/daromarket'
)
  throw Error('Refusing non-local DB');

const keys = {
  old: '3355a08c-a474-4f3b-9765-ad3f41806cf0',
  body: 'fdc6543e-634c-4b40-b105-193c59fa7b2a',
  amino: 'e1dff095-4bea-49f2-960e-4e5c2d8ae28c',
  increase: '3ae1b725-fbe1-4566-b377-adfd1c7510dc',
  gainer: 'a0f978c0-019f-40c4-8785-490b7a68f311',
  protein: 'a0f7bc9d-89e4-4647-a1d5-10746a334027',
  whey: 'e5637d9b-c111-496a-bbe2-0b6b12e1a159',
  creatine: '8782f4e0-cb12-4c6b-b28a-a234f872cace',
  bcaa: '44a16671-5d57-4b27-a27c-3e5166c5b9d6',
  carnitine: '86462c9f-2174-45fc-9614-47d915a2ceb6',
};
const entries = [
  ['a7120cf1-d67c-4143-bc84-35f22f03fdf1', 'بتا آلانین', ['amino']],
  ['6513b259-458b-46c5-8e73-4b31a626ff44', 'بی سی ای ای 2:1:1', ['bcaa']],
  ['b2f16e3e-8ba7-4811-9a51-cbe68c1f925f', 'پروتئین وی فانتوم', ['whey']],
  ['9c510fbb-4974-43ec-8145-8d9ff847c205', 'پمپ جی تی سی', ['preworkout']],
  ['1210a56e-9e9f-422f-bba7-c67c152d6857', 'کراتین اف بی آر', ['creatine']],
  ['be82ec09-f731-4164-b5ea-401aec68eca4', 'کراتین مونوهیدرات', ['creatine']],
  ['a8c9c157-decf-4501-9ff3-d285f36b3392', 'کربوهیدرات فانتوم', ['increase']],
  ['1234f04a-9871-4eb1-a9c0-038e3ab9adfc', 'کلستروم سام فیت', ['protein']],
  ['0619b9de-eb3c-4b2b-a09b-66dd90b3b6dd', 'پودر مس اف بی آر', ['gainer', 'increase']],
  ['589338dd-f791-4aee-b371-5d5a76fccd27', 'مس ویت ویتاپی', ['gainer', 'increase'], ['protein']],
  ['714f011a-abfd-41e3-962b-71abcefc35d2', 'مسیو گینر', ['gainer']],
  ['ed505181-9a60-4c99-9e42-ec82fe8948e2', 'آمینوپلاس', ['amino']],
  ['bcac996f-a6c1-4ee3-823b-d006543fa372', 'آمینو وی 2222', ['amino']],
  ['6a90f3cf-00dc-495c-ad4d-cf13ef441513', 'آمینووی', ['amino']],
  ['efd93f8f-e2a2-4554-b182-fc1a21f3c90b', 'ال کارنیتین (1000', ['carnitine']],
  ['9996a194-0430-4d67-9f7d-d561e2d806e7', 'ال کارنیتین (500', ['carnitine']],
  ['910291d4-cb58-4c6a-b493-28a97a931d3c', 'بی سی ای ای مکس', ['bcaa']],
  ['50841a67-1dc1-4dd3-9f05-e11168489606', 'گینر شکلاتی', ['gainer', 'increase']],
  ['8ebaf045-3ca9-4b0b-b2fe-5b00869cb9bb', 'پمپ اف بی آر', ['preworkout'], ['increase'], false],
].map(([id, title, add, remove = [], formerlySports = true]) => ({
  id,
  title,
  add,
  remove,
  formerlySports,
}));
if (entries.length !== 19 || new Set(entries.map((e) => e.id)).size !== 19)
  throw Error('Invalid manifest');
const eq = (left, right) => JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
const preName = 'پمپ و پیش از تمرین';
const prePath = normalizeRoute('/product-category/پمپ-و-پیش-از-تمرین/');
const database = createDatabase(config.database, () => {});
const { db, pool } = database;
try {
  const categoryRows = (
    await pool.query(
      'select id::text,name,parent_id::text,status,position,media_asset_id::text from category where id=any($1::uuid[])',
      [Object.values(keys)],
    )
  ).rows;
  const categories = new Map(categoryRows.map((r) => [r.id, r]));
  const names = {
    old: 'مکمل های ورزشی',
    body: 'مکمل بدنسازی',
    amino: 'آمینو اسیدها',
    increase: 'افزایش حجم و وزن',
    gainer: 'گینر (Gainer)',
    protein: 'پروتئین (Protein)',
    whey: 'پروتئین وی (Whey Protein)',
    creatine: 'کراتین (Creatine)',
    bcaa: 'بی سی ای ای (BCAA)',
    carnitine: 'ال کارنیتین (L-Carnitine)',
  };
  for (const [key, id] of Object.entries(keys)) {
    const c = categories.get(id);
    if (
      !c ||
      c.name !== names[key] ||
      c.status !== 'active' ||
      c.parent_id !== (key === 'old' || key === 'body' ? null : keys.body)
    )
      throw Error('Taxonomy drift: ' + key);
  }
  const existingPre = (
    await pool.query('select id::text from category where name=$1 and parent_id=$2', [
      preName,
      keys.body,
    ])
  ).rows;
  if (existingPre.length) throw Error('Pre-workout category already exists: refuse repeat');
  const prodRows = (
    await pool.query(
      'select id::text,title,version::text,primary_category_id::text,coalesce((select array_agg(category_id::text order by category_id) from product_category where product_id=p.id),array[]::text[]) category_ids from product p where id=any($1::uuid[])',
      [entries.map((e) => e.id)],
    )
  ).rows;
  if (prodRows.length !== entries.length) throw Error('Missing manifest products');
  const byId = new Map(prodRows.map((p) => [p.id, p]));
  const sourced = (
    await pool.query('select product_id::text from product_category where category_id=$1', [
      keys.old,
    ])
  ).rows.map((r) => r.product_id);
  if (
    !eq(
      sourced,
      entries.filter((e) => e.formerlySports).map((e) => e.id),
    )
  )
    throw Error('Sports category membership changed; abort');
  const plans = entries.map((e) => {
    const before = byId.get(e.id);
    if (
      !before ||
      !before.title.includes(e.title) ||
      before.primary_category_id !==
        (e.formerlySports &&
        [
          '9c510fbb-4974-43ec-8145-8d9ff847c205',
          'a8c9c157-decf-4501-9ff3-d285f36b3392',
          '50841a67-1dc1-4dd3-9f05-e11168489606',
        ].includes(e.id)
          ? keys.old
          : keys.body)
    )
      throw Error('Product drift: ' + e.id);
    if (e.formerlySports !== before.category_ids.includes(keys.old))
      throw Error('Unexpected sports link: ' + e.id);
    const after = [
      ...new Set([
        ...before.category_ids.filter(
          (id) => id !== keys.old && !e.remove.some((k) => keys[k] === id),
        ),
        keys.body,
        ...e.add.filter((k) => k !== 'preworkout').map((k) => keys[k]),
      ]),
    ].sort();
    return { ...e, before, after, wantsPre: e.add.includes('preworkout') };
  });
  const oldRoute = (
    await pool.query(
      'select id::text,normalized_path,namespace_id::text,version::text from route_claim where category_id=$1',
      [keys.old],
    )
  ).rows[0];
  const bodyRoute = (
    await pool.query('select id::text,normalized_path from route_claim where category_id=$1', [
      keys.body,
    ])
  ).rows[0];
  if (!oldRoute || !bodyRoute) throw Error('Category route missing');
  const routeCollision = (
    await pool.query(
      'select count(*)::int n from route_claim where namespace_id=$1 and normalized_path=$2',
      [oldRoute.namespace_id, prePath],
    )
  ).rows[0].n;
  if (routeCollision) throw Error('Preworkout URL occupied');
  const homes = (
    await pool.query(
      'select hsc.section_id::text, htr.state, hsc.position from home_section_category hsc join home_section hs on hs.id=hsc.section_id join home_template_revision htr on htr.id=hs.revision_id where hsc.category_id=$1',
      [keys.old],
    )
  ).rows;
  if (homes.some((x) => x.state !== 'superseded'))
    throw Error('An active or draft home revision depends on old category; manual approval needed');
  const previous = (
    await pool.query(
      'select count(*)::int n from home_section_category where category_id=$1 and section_id=any($2::uuid[])',
      [keys.body, homes.map((h) => h.section_id)],
    )
  ).rows[0].n;
  if (previous) throw Error('Home category duplicated in same section');
  const blocking = (
    await pool.query(
      'select (select count(*)::int from product_collection_category where category_id=$1) collections,(select count(*)::int from content_article_category where category_id=$1) articles,(select count(*)::int from category_ranking_revision where category_id=$1) rankings,(select count(*)::int from category where parent_id=$1) children',
      [keys.old],
    )
  ).rows[0];
  if (Object.values(blocking).some((n) => n !== 0))
    throw Error('Other references exist: ' + JSON.stringify(blocking));
  const report = {
    mode: apply ? 'apply-local' : 'dry-run',
    oldCategory: categories.get(keys.old),
    newParent: categories.get(keys.body),
    urlRedirect: { from: oldRoute.normalized_path, to: bodyRoute.normalized_path },
    homepageHistoricalReferences: homes.length,
    historicalHomeLinks: homes,
    sourceRouteBefore: oldRoute,
    destinationRouteBefore: bodyRoute,
    preworkoutCategory: { name: preName, route: prePath },
    items: plans.map((p) => ({
      id: p.id,
      title: p.before.title,
      versionBefore: p.before.version,
      before: p.before.category_ids,
      after: [...p.after, ...(p.wantsPre ? ['NEW:preworkout'] : [])],
      primaryBefore: p.before.primary_category_id,
      primaryAfter: keys.body,
    })),
  };
  console.log(JSON.stringify(report, null, 2));
  if (apply) {
    const admin = (
      await pool.query(
        "select principal_id::text from admin_user where status='active' and display_name='Local Admin' limit 1",
      )
    ).rows[0];
    if (!admin) throw Error('Local Admin missing');
    const batchId = randomUUID(),
      newId = randomUUID(),
      routeId = randomUUID(),
      mediaId = categories.get(keys.old).media_asset_id;
    const folder = resolve(main, '.local', 'taxonomy-reconciliation');
    mkdirSync(folder, { recursive: true });
    const path = resolve(folder, 'sports-consolidation-before-' + batchId + '.json');
    writeFileSync(
      path,
      JSON.stringify({ ...report, batchId, executedAt: new Date().toISOString() }, null, 2),
      { flag: 'wx' },
    );
    console.log('BACKUP_CREATED ' + path);
    await writeTransaction(db, async (tx) => {
      await lockDiscovery(tx);
      const actor = {
        principalId: admin.principal_id,
        serviceCode: null,
        operationId: batchId,
        requestId: randomUUID(),
      };
      const linkCount = (
        await sql`select count(*)::int n from product_category where category_id=${keys.old}`.execute(
          tx,
        )
      ).rows[0].n;
      if (linkCount !== 18) throw Error('Concurrent source membership change');
      const state = (
        await sql`select status,media_asset_id from category where id=${keys.old} for update`.execute(
          tx,
        )
      ).rows[0];
      if (!state || state.status !== 'active' || state.media_asset_id !== mediaId)
        throw Error('Source category changed');
      const nextPosition = (
        await sql`select coalesce(max(position)+1,0)::integer n from category where parent_id=${keys.body}`.execute(
          tx,
        )
      ).rows[0].n;
      await sql`insert into category(id,name,parent_id,position,status,media_asset_id,sale_channel_policy,created_by,updated_by)
        values(${newId},${preName},${keys.body},${nextPosition},'active',${mediaId},'inherit',${admin.principal_id},${admin.principal_id})`.execute(
        tx,
      );
      if (mediaId)
        await sql`insert into media_retention_hold(id,asset_id,owner_type,owner_id,reason_code)
        values(${randomUUID()},${mediaId},'category_image',${newId},'category.image.active') on conflict(asset_id,owner_type,owner_id) do nothing`.execute(
          tx,
        );
      await sql`insert into route_claim(id,namespace_id,normalized_path,original_path,kind,category_id,status,created_by,updated_by)
        values(${routeId},${oldRoute.namespace_id},${prePath},'/product-category/پمپ-و-پیش-از-تمرین/','category',${newId},'active',${admin.principal_id},${admin.principal_id})`.execute(
        tx,
      );
      await sql`insert into seo_metadata(id,route_id,indexable,canonical_mode,created_by,updated_by)
        values(${randomUUID()},${routeId},true,'self',${admin.principal_id},${admin.principal_id})`.execute(
        tx,
      );
      for (const plan of plans) {
        const current = await catalog.getProduct(tx, plan.id);
        if (
          current.version !== plan.before.version ||
          current.primaryCategoryId !== plan.before.primary_category_id ||
          !eq(current.categoryIds, plan.before.category_ids)
        )
          throw Error('Concurrent product modification: ' + plan.id);
        const updated = [...plan.after, ...(plan.wantsPre ? [newId] : [])];
        await catalog.updateProduct(tx, actor, plan.id, current.version, {
          categoryIds: updated,
          primaryCategoryId: keys.body,
        });
      }
      const changedHomes = (
        await sql`update home_section_category set category_id=${keys.body} where category_id=${keys.old} returning section_id`.execute(
          tx,
        )
      ).rows.length;
      if (changedHomes !== homes.length) throw Error('Concurrent home template mutation');
      await sql`delete from search_document where route_id=${oldRoute.id} and resource_kind='category'`.execute(
        tx,
      );
      await sql`delete from seo_metadata where route_id=${oldRoute.id}`.execute(tx);
      const converted = (
        await sql`update route_claim set kind='redirect',category_id=null,target_route_id=${bodyRoute.id},
        version=version+1,updated_at=now(),updated_by=${admin.principal_id}
        where id=${oldRoute.id} and kind='category' and category_id=${keys.old} returning version::text`.execute(
          tx,
        )
      ).rows[0];
      if (!converted) throw Error('Failed to preserve old category URL');
      await sql`insert into route_history(id,route_id,operation_id,previous_path,next_path,reason,actor_principal_id,request_id)
        values(${randomUUID()},${oldRoute.id},${batchId},${oldRoute.normalized_path},${bodyRoute.normalized_path},
        'Consolidate duplicate sports-supplements taxonomy',${admin.principal_id},${actor.requestId})`.execute(
        tx,
      );
      if (mediaId)
        await sql`select release_media_retention_hold(${mediaId}::uuid,'category_image',${keys.old}::uuid)`.execute(
          tx,
        );
      const removed = (
        await sql`delete from category where id=${keys.old} and status='active' returning id`.execute(
          tx,
        )
      ).rows.length;
      if (removed !== 1) throw Error('Source category still referenced or deleted concurrently');
      const structure = (
        await sql`update taxonomy_structure set version=version+1,updated_at=now()
        where scope_code='public' returning version::text`.execute(tx)
      ).rows[0];
      await audit(
        tx,
        actor,
        'catalog.category.create',
        'Category',
        newId,
        ['name', 'parent', 'media'],
        'sports-supplements-consolidation',
      );
      await audit(
        tx,
        actor,
        'catalog.category.delete',
        'Category',
        keys.old,
        ['deleted'],
        'sports-supplements-consolidation',
      );
      await audit(
        tx,
        actor,
        'seo.route.redirect',
        'RouteClaim',
        oldRoute.id,
        ['kind', 'target_route_id'],
        'sports-supplements-consolidation',
      );
      await appendEvent(tx, actor, 'taxonomy.category.changed.v1', 'Category', newId, '1', {
        categoryId: newId,
        categoryVersion: '1',
        structureVersion: structure.version,
        changedFieldCodes: ['status', 'name', 'parent', 'mediaAssetId'],
      });
      await appendEvent(
        tx,
        actor,
        'seo.route.changed.v1',
        'RouteClaim',
        oldRoute.id,
        converted.version,
        {
          routeId: oldRoute.id,
          routeVersion: converted.version,
          operationId: batchId,
        },
      );
      for (const plan of plans)
        await publicProductChanged(tx, actor, plan.id, config.host, ['categories'], false);
    });
    const check = await pool.query(
      'select (select count(*)::int from category where id=$1) categories,(select count(*)::int from product_category where category_id=$1) products,(select count(*)::int from home_section_category where category_id=$1) homes',
      [keys.old],
    );
    if (Object.values(check.rows[0]).some((n) => n !== 0))
      throw Error('Post-apply source still referenced');
    console.log('LOCAL_SPORTS_CONSOLIDATION_OK ' + batchId + ' CATEGORY ' + newId);
  }
} finally {
  await database.close();
}
