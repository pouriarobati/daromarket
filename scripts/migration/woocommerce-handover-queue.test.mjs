import { strict as assert } from 'node:assert';
import test from 'node:test';
import { LEGACY_HANDOVER_DDL } from '../../apps/api/migrations/0067_legacy_woocommerce_handover_queue.js';
import { reconcileHandover } from './woocommerce-handover-queue.mjs';

test('handover creates only isolated, non-takeover, immutable-version-safe review rows', () => {
  assert.match(LEGACY_HANDOVER_DDL, /source_order_id bigint PRIMARY KEY/);
  assert.match(LEGACY_HANDOVER_DDL, /CHECK\(reviewed_state='pending'\)/);
  assert.match(LEGACY_HANDOVER_DDL, /CHECK\(operational_owner='woocommerce'\)/);
  assert.match(LEGACY_HANDOVER_DDL, /PRIMARY KEY\(source_order_id,snapshot_key\)/);
  assert.doesNotMatch(LEGACY_HANDOVER_DDL, /CREATE TRIGGER|GRANT .* TO PUBLIC/i);
});
test('archive is required before any review DDL or changes', async () => {
  const seen = [];
  const db = {
    async query(sql) {
      seen.push(sql);
      if (sql === 'SELECT current_database() db')
        return { rows: [{ db: 'daromarket_migration_staging' }] };
      if (sql === 'BEGIN') return { rows: [] };
      if (sql.includes('pg_advisory_xact_lock')) return { rows: [] };
      if (sql.includes('FROM legacy_woo.snapshot')) return { rows: [] };
      if (sql === 'ROLLBACK') return { rows: [] };
      throw new Error('Unexpected operation');
    },
  };
  await assert.rejects(
    reconcileHandover(db, {
      snapshotKey: '0'.repeat(64),
      sourceOrigin: 'https://daromarket.com',
      capturedAt: '2026-10-09T00:00:00.000Z',
      counts: { orders: 1 },
    }),
    /matching completed/,
  );
  assert.equal(seen[0], 'SELECT current_database() db');
  assert.equal(seen.at(-1), 'ROLLBACK');
  assert.equal(seen.includes(LEGACY_HANDOVER_DDL), false);
});
test('handover refuses production DB before transaction begins', async () => {
  const q = [];
  const db = {
    async query(sql) {
      q.push(sql);
      if (sql === 'SELECT current_database() db') return { rows: [{ db: 'daromarket' }] };
      throw new Error('Unsafe extra query');
    },
  };
  await assert.rejects(reconcileHandover(db, {}), /staging\/test/);
  assert.equal(q.length, 1);
});
test('review flags never authorize shipping, payment capture, auth merge or inventory movement', async () => {
  const queryCalls = [];
  const plan = {
    snapshotKey: 'a'.repeat(64),
    sourceOrigin: 'https://daromarket.com',
    capturedAt: '2026-10-09T19:03:13.807Z',
    counts: { orders: 2 },
  };
  const db = {
    async query(sql) {
      queryCalls.push(sql);
      if (sql === 'SELECT current_database() db')
        return { rows: [{ db: 'daromarket_migration_staging' }] };
      if (sql.includes('FROM legacy_woo.snapshot') && sql.includes('FOR SHARE'))
        return {
          rows: [
            {
              source_origin: plan.sourceOrigin,
              captured_at: plan.capturedAt,
              expected_counts: { orders: 2 },
              load_state: 'complete',
            },
          ],
        };
      if (sql.includes('count(*)::int n FROM legacy_woo.order_revision'))
        return { rows: [{ n: 2 }] };
      if (sql.includes('AS all_orders') || sql.includes('::int all_orders'))
        return {
          rows: [
            {
              all_orders: 2,
              custom_status_orders: 1,
              payment_review_orders: 1,
              fulfillment_review_orders: 1,
              guest_orders: 1,
              unauthorized_takeovers: 0,
            },
          ],
        };
      if (sql.includes('AND (q.source_row_sha256 <> o.source_row_sha256'))
        return { rows: [{ n: 0 }] };
      return { rows: [] };
    },
  };
  const result = await reconcileHandover(db, plan);
  assert.equal(result.productionReady, false);
  assert.equal(result.pspVerified, false);
  assert.equal(result.counts.all_orders, 2);
  assert.equal(queryCalls.at(-1), 'COMMIT');
  const mutating = queryCalls.filter((s) => /INSERT|UPDATE|CREATE TABLE/i.test(s)).join('\n');
  assert.doesNotMatch(
    mutating,
    /\b(payment_attempt|commerce_order|customer_profile|shipment|inventory_movement|outbox_event)\b/,
  );
  assert.match(mutating, /snapshot_key/);
  assert.match(mutating, /next_snapshot\.captured_at>old_snapshot\.captured_at/);
});
