// Explicit local-only reconciliation. Preview is the default; --apply-local writes through owners.
import fs from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { loadSecurityConfig } from '../../apps/api/dist/config/security.js';
import { writeTransaction } from '../../apps/api/dist/foundation/transaction.js';
import * as taxonomy from '../../apps/api/dist/modules/taxonomy/application.js';
import * as catalog from '../../apps/api/dist/modules/catalog/application.js';
import * as merch from '../../apps/api/dist/modules/merchandising/application.js';
import { lockDiscovery, refreshProduct } from '../../apps/api/dist/workflows/publication.js';
import {
  authorizeUpload,
  mediaApplication,
} from '../../apps/api/dist/modules/media/application.js';

const root = new URL('../../', import.meta.url);
const { sql } = createRequire(new URL('../../apps/api/package.json', import.meta.url))('kysely');
const apply = process.argv.includes('--apply-local');
const source = JSON.parse(
  fs.readFileSync(new URL('references/current-site/home-controls-2026-10-24.json', root), 'utf8'),
);
for (const name of ['api.env', 'security.env'])
  for (const line of fs.readFileSync(new URL('.local/' + name, root), 'utf8').split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
  }
const config = loadBackendConfig(process.env),
  url = new URL(config.database.url);
if (
  config.environment !== 'development' ||
  !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
  url.pathname !== '/daromarket'
)
  throw Error('Local development only');
const database = createDatabase(config.database, () => {}),
  { db, pool } = database;
const statePath = new URL('.local/home-controls-media.json', root);
const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {};
try {
  const categories = (await pool.query('select id,name,parent_id,position,status from category'))
    .rows;
  const unique = (name) => {
    const hits = categories.filter((c) => c.name === name);
    if (hits.length !== 1) throw Error('Ambiguous category ' + name);
    return hits[0];
  };
  const moves = source.categoryMoves.map((m) => ({
    ...m,
    id: unique(m.name).id,
    parentId: unique(m.parent).id,
    oldParentId: unique(m.name).parent_id,
  }));
  const collections = (
    await pool.query(
      'select id,display_name,background_type,background_color,lead_media_asset_id from product_collection',
    )
  ).rows;
  const plan = { mode: apply ? 'apply-local' : 'preview', moves, collections: source.collections };
  console.log(JSON.stringify(plan, null, 2));
  if (!apply) process.exitCode = 0;
  else {
    const admin = (
      await pool.query(
        "select principal_id from admin_user where display_name='Local Admin' and status='active' limit 1",
      )
    ).rows[0];
    if (!admin) throw Error('Missing local admin');
    const actor = () => ({
      principalId: admin.principal_id,
      serviceCode: null,
      requestId: randomUUID(),
      operationId: randomUUID(),
    });
    const media = mediaApplication(db, config.storage, loadSecurityConfig(process.env));
    async function assetFor(rawUrl) {
      const u = new URL(rawUrl);
      if (u.origin !== 'https://daromarket.com' || !u.pathname.startsWith('/wp-content/uploads/'))
        throw Error('Unsupported source');
      if (state[rawUrl]) {
        const found = (
          await pool.query("select id from media_asset where id=$1 and state='ready'", [
            state[rawUrl],
          ])
        ).rows[0];
        if (found) return found.id;
      }
      const response = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw Error('Source unavailable ' + u.pathname);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 10485760) throw Error('Oversized asset');
      const mime = response.headers.get('content-type')?.split(';')[0];
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime))
        throw Error('Unexpected media type');
      const digest = createHash('sha256').update(bytes).digest('hex');
      const existing = (
        await pool.query(
          "select id from media_asset where source_sha256=$1 and state='ready' limit 1",
          [digest],
        )
      ).rows[0];
      if (existing) {
        state[rawUrl] = existing.id;
        fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
        return existing.id;
      }
      const op = actor();
      const auth = await writeTransaction(db, (tx) =>
        authorizeUpload(tx, op, {
          filename:
            'home-' +
            digest.slice(0, 18) +
            (mime === 'image/png' ? '.png' : mime === 'image/jpeg' ? '.jpg' : '.webp'),
          contentType: mime,
          sizeBytes: bytes.length,
        }),
      );
      const receipt = await media.upload(op, auth.assetId, bytes, mime);
      await media.finalize(op, auth.assetId, { uploadIntentId: auth.uploadIntentId, ...receipt });
      state[rawUrl] = auth.assetId;
      fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
      for (let i = 0; i < 90; i++) {
        const row = (await pool.query('select state from media_asset where id=$1', [auth.assetId]))
          .rows[0];
        if (row?.state === 'ready') return auth.assetId;
        if (row?.state === 'failed') throw Error('Media processing failed');
        await new Promise((r) => setTimeout(r, 500));
      }
      throw Error('Media processing not ready');
    }
    const visuals = [];
    for (const item of source.collections)
      visuals.push({ ...item, assetId: item.image ? await assetFor(item.image) : null });
    const art = [];
    for (const item of source.sports)
      art.push({ ...item, id: unique(item.name).id, assetId: await assetFor(item.image) });
    const beforeTemplate = await writeTransaction(db, (tx) => merch.getHomeTemplate(tx));
    const receiptPath = new URL('.local/home-controls-before-' + Date.now() + '.json', root);
    fs.writeFileSync(
      receiptPath,
      JSON.stringify({ categories, collections, template: beforeTemplate }, null, 2),
    );
    await writeTransaction(db, async (tx) => {
      await lockDiscovery(tx);
      for (const move of moves) {
        const current = await taxonomy.getCategory(tx, move.id);
        if (current.parentId === move.parentId) continue;
        // Use the transaction connection so preceding moves are visible to sibling validation.
        const siblingIds = async (parent) =>
          (
            await sql`select id from category where parent_id is not distinct from ${parent}::uuid order by position,id`.execute(
              tx,
            )
          ).rows.map((c) => c.id);
        await taxonomy.moveCategory(tx, actor(), current.id, current.version, {
          parentId: move.parentId,
          expectedStructureVersion: await taxonomy.structureVersion(tx),
          oldSiblingIds: (await siblingIds(current.parentId)).filter((id) => id !== current.id),
          newSiblingIds: [
            ...(await siblingIds(move.parentId)).filter((id) => id !== current.id),
            current.id,
          ],
          reason: 'Owner requested two-level taxonomy; public-source reconciliation 2026-10-24',
        });
        let cursor = null;
        while (true) {
          const rows = (
            await sql`select p.id from product p where p.active and (${cursor}::uuid is null or p.id>${cursor}::uuid) and exists(select 1 from product_category pc where pc.product_id=p.id and pc.category_id=${current.id}) order by p.id limit 100`.execute(
              tx,
            )
          ).rows;
          if (!rows.length) break;
          for (const row of rows) {
            await catalog.lockProduct(tx, row.id);
            await refreshProduct(tx, row.id);
          }
          cursor = rows.at(-1).id;
        }
      }
      for (const item of art) {
        const current = await taxonomy.getCategory(tx, item.id);
        await taxonomy.updateCategory(tx, actor(), item.id, current.version, {
          mediaAssetId: item.assetId,
        });
      }
      for (const item of visuals) {
        const matches = collections.filter((c) => c.display_name === item.name);
        if (matches.length !== 1) throw Error('Ambiguous collection ' + item.name);
        const current = await merch.getCollection(tx, matches[0].id);
        await merch.updateCollection(tx, actor(), current.id, current.version, {
          backgroundType: item.color ? 'solid' : 'none',
          backgroundColor: item.color,
          leadMediaAssetId: item.assetId,
        });
      }
      let template = await merch.getHomeTemplate(tx);
      const productSections = template.sections.filter(
        (section) => section.enabled && section.sectionType === 'product_collection',
      ).length;
      const previewLimit = Math.max(1, Math.floor(48 / Math.max(1, productSections)));
      const sections = template.sections.map(({ id, position, ...section }) => ({
        ...section,
        maxItems:
          section.sectionType === 'product_collection'
            ? Math.min(section.maxItems ?? previewLimit, previewLimit)
            : section.maxItems,
        displayStyle:
          section.sectionType === 'brand_row'
            ? 'circle_rail'
            : section.sectionType === 'category_row'
              ? section.title === 'طبق هدفت خرید کن!'
                ? 'goal_grid'
                : 'circle_rail'
              : 'default',
      }));
      template = await merch.updateHomeTemplateDraft(tx, actor(), template.version, {
        sections,
        reason: 'Owner requested editable navigation styles and source-backed collection visuals',
      });
      await merch.publishHomeTemplate(
        tx,
        actor(),
        template.version,
        'Publish approved local homepage controls',
      );
    });
    console.log(
      JSON.stringify({
        applied: true,
        categoryMoves: moves.filter((m) => m.oldParentId !== m.parentId).length,
        collectionVisuals: visuals.length,
        sportsImages: art.length,
        backup: receiptPath.pathname,
      }),
    );
  }
} finally {
  await database.close();
}
