import assert from 'node:assert/strict';
import test from 'node:test';
import { safeStagingCloneUrl, applySimpleDrafts } from './woocommerce-missing-simple-rehearsal.mjs';

test('catalog importer is restricted to cloned localhost target, never a remote PostgreSQL host', () => {
  const local = safeStagingCloneUrl(
    'DARO_MIGRATION_DB_URL=postgresql://u:example@127.0.0.1:5432/daromarket',
    'daromarket_cutover_staging',
  );
  assert.equal(new URL(local).pathname, '/daromarket_cutover_staging');
  assert.throws(
    () =>
      safeStagingCloneUrl(
        'DARO_MIGRATION_DB_URL=postgresql://u:example@db.example.net:5432/daromarket',
        'daromarket_cutover_staging',
      ),
    /Only local/,
  );
  assert.throws(
    () =>
      safeStagingCloneUrl(
        'DARO_MIGRATION_DB_URL=postgresql://u:example@localhost:5432/production',
        'daromarket_cutover_staging',
      ),
    /Expected development baseline/,
  );
  assert.throws(
    () =>
      safeStagingCloneUrl(
        'DARO_MIGRATION_DB_URL=postgresql://u:example@localhost:5432/daromarket',
        'daromarket',
      ),
    /staging\/test/,
  );
});
test('catalog importer guards production database before any transaction', async () => {
  const q = [];
  const client = {
    async query(sql) {
      q.push(sql);
      return { rows: [{ db: 'daromarket' }] };
    },
  };
  await assert.rejects(
    applySimpleDrafts(client, [{ sourceId: 123, title: 'Test' }]),
    /staging\/test/,
  );
  assert.equal(q.length, 1);
});
test('catalog import creates only disabled SKU and draft Product, without price, stock or side effects', async () => {
  const queries = [];
  let productCount = 1754,
    skuCount = 1746;
  const client = {
    async query(sql, args) {
      queries.push(sql);
      if (sql === 'SELECT current_database() db')
        return { rows: [{ db: 'daromarket_cutover_staging' }] };
      if (sql.includes('count(*)::int FROM product'))
        return {
          rows: [{ products: productCount, skus: skuCount, orders: 0 }],
        };
      if (sql.includes('JOIN product p ON p.id=s.product_id')) return { rows: [] };
      if (sql.startsWith('INSERT INTO product')) {
        productCount++;
        return { rows: [] };
      }
      if (sql.startsWith('INSERT INTO sku')) {
        skuCount++;
        return { rows: [] };
      }
      return { rows: [] };
    },
  };
  const r = await applySimpleDrafts(client, [{ sourceId: 23426, title: 'Sample Product' }]);
  assert.equal(r.created, 1);
  assert.equal(r.after.orders, 0);
  assert.equal(queries.at(-1), 'COMMIT');
  assert.match(queries.join('\n'), /'draft'/);
  assert.match(queries.join('\n'), /'disabled'/);
  assert.doesNotMatch(
    queries.join('\n'),
    /\b(inventory_movement|payment|outbox_event|commerce_order_line)\b/,
  );
});
test('catalog importer rolls back if existing SKU is already active', async () => {
  let rolledBack = false;
  const client = {
    async query(sql) {
      if (sql === 'SELECT current_database() db')
        return { rows: [{ db: 'daromarket_cutover_staging' }] };
      if (sql.includes('count(*)::int FROM product'))
        return { rows: [{ products: 1754, skus: 1746, orders: 0 }] };
      if (sql.includes('JOIN product p ON p.id=s.product_id'))
        return {
          rows: [
            { id: 'sku', product_id: 'product', status: 'enabled', product_status: 'published' },
          ],
        };
      if (sql === 'ROLLBACK') rolledBack = true;
      return { rows: [] };
    },
  };
  await assert.rejects(
    applySimpleDrafts(client, [{ sourceId: 123, title: 'Product' }]),
    /non-staged operational/,
  );
  assert.equal(rolledBack, true);
});
