import assert from 'node:assert/strict';
import test from 'node:test';
import { applyArchive, parseStagingUrl } from './woocommerce-archive-apply.mjs';
import { LEGACY_WOO_DDL } from '../../apps/api/migrations/0066_legacy_woocommerce_archive.js';
import { CUSTOMERS, ORDERS, LINES } from './woocommerce-archive-queries.mjs';
import {
  PREFLIGHTORDERS,
  PREFLIGHTLINES,
  VERIFY,
  VERIFYLINES,
} from './woocommerce-archive-validation.mjs';

test('archive importer accepts only explicit named staging/test database', async () => {
  const queries = [];
  const client = {
    async query(sql) {
      queries.push(sql);
      if (sql === 'SELECT current_database() db') return { rows: [{ db: 'daromarket' }] };
      throw new Error('Unexpected query before guard');
    },
  };
  await assert.rejects(
    applyArchive(client, { snapshotKey: 'a'.repeat(64) }),
    /staging\/test database/,
  );
  assert.deepEqual(queries, ['SELECT current_database() db']);
});
test('archive CLI URL parsing refuses missing or duplicate credentials', () => {
  assert.equal(
    parseStagingUrl('DARO_WC_STAGING_DB_URL=postgresql://u:p@localhost:5432/daromarket_staging'),
    'postgresql://u:p@localhost:5432/daromarket_staging',
  );
  assert.throws(() => parseStagingUrl('OTHER=demo'), /Exactly one/);
  assert.throws(
    () => parseStagingUrl('DARO_WC_STAGING_DB_URL=url1\nDARO_WC_STAGING_DB_URL=url2'),
    /Exactly one/,
  );
});
test('archive source schema cannot assert OTP, payments, shipping or active fulfillment', () => {
  assert.match(
    LEGACY_WOO_DDL,
    /verified_mobile_claim boolean NOT NULL DEFAULT false CHECK\(verified_mobile_claim=false\)/,
  );
  assert.match(
    LEGACY_WOO_DDL,
    /auth_link_allowed boolean NOT NULL DEFAULT false CHECK\(auth_link_allowed=false\)/,
  );
  assert.match(
    LEGACY_WOO_DDL,
    /payment_reconciled boolean NOT NULL DEFAULT false CHECK\(payment_reconciled=false\)/,
  );
  assert.match(
    LEGACY_WOO_DDL,
    /operational_apply_allowed boolean NOT NULL DEFAULT false CHECK\(operational_apply_allowed=false\)/,
  );
  assert.match(LEGACY_WOO_DDL, /PRIMARY KEY\(snapshot_key,source_order_id\)/);
  assert.match(LEGACY_WOO_DDL, /REVOKE ALL ON SCHEMA legacy_woo FROM PUBLIC/);
  assert.doesNotMatch(LEGACY_WOO_DDL, /CREATE TRIGGER|GRANT .* TO PUBLIC/i);
});
test('bulk archive only writes isolated revision tables, never runtime commerce tables', () => {
  for (const sql of [CUSTOMERS, ORDERS, LINES]) assert.match(sql, /ON CONFLICT DO NOTHING/);
  const all = [CUSTOMERS, ORDERS, LINES].join('\n');
  assert.doesNotMatch(
    all,
    /INSERT INTO (commerce_order|payment|shipment|customer_mobile_identity|inventory_|outbox_)/i,
  );
  assert.match(ORDERS, /source_payload->>'currency'/);
  assert.match(ORDERS, /::numeric\*10/);
  assert.match(ORDERS, /source_payload->>'date_paid'/);
  assert.match(LINES, /WITH ORDINALITY/);
  assert.match(LINES, /source_variation_id/);
});
test('archive monetary preflight and reconciliation preserve exact source provenance', () => {
  assert.match(PREFLIGHTORDERS, /source_payload j/);
  assert.match(PREFLIGHTORDERS, /j->>'currency'<>'IRT'/);
  assert.match(PREFLIGHTLINES, /j->>'quantity'/);
  assert.match(VERIFY, /source_row_sha256<>r\.row_sha256/);
  assert.match(VERIFYLINES, /source_unit_price_irr/);
  assert.match(VERIFYLINES, /source_line_id/);
});
