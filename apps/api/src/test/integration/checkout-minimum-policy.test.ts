import assert from 'node:assert/strict';
import test from 'node:test';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { DomainError } from '../../foundation/domain-error.js';
import { assertMinimumSubtotal } from '../../modules/cart/policy.js';

await test(
  'Checkout minimum policy serializes with cart guard and rejects only amounts below discounted subtotal threshold',
  { timeout: 20_000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const original = (
      await sql<{ amount: string; version: string }>`
        select minimum_order_subtotal_irr::text as amount, version::text
        from commerce_checkout_policy where id=1
      `.execute(database.db)
    ).rows[0];
    assert.ok(original, 'Checkout policy migration must already be applied');

    // This test intentionally changes the policy inside one rolled-back transaction.
    // Never alter shared test policy after the test or leave values for another suite.
    const rollback = new Error('intentional_checkout_policy_test_rollback');
    try {
      await assert.rejects(
        database.db.transaction().execute(async (tx) => {
          const minimum = '200000';
          await sql`update commerce_checkout_policy
            set minimum_order_subtotal_irr=${minimum}
            where id=1`.execute(tx);
          await assert.rejects(assertMinimumSubtotal(tx, '199990'), (error: unknown) => {
            assert.ok(error instanceof DomainError);
            assert.equal(error.code, 'Conflict');
            assert.equal(error.status, 409);
            assert.deepEqual(error.meta, {
              reasonCode: 'MinimumOrderSubtotalNotMet',
              minimumOrderSubtotalIrr: minimum,
              remainingIrr: '10',
            });
            return true;
          });
          await assert.doesNotReject(assertMinimumSubtotal(tx, minimum));
          await assert.doesNotReject(assertMinimumSubtotal(tx, '200010'));
          await sql`update commerce_checkout_policy
            set minimum_order_subtotal_irr='0'
            where id=1`.execute(tx);
          await assert.doesNotReject(assertMinimumSubtotal(tx, '0'));
          throw rollback;
        }),
        (error: unknown) => error === rollback,
      );

      const final = (
        await sql<{ amount: string; version: string }>`
          select minimum_order_subtotal_irr::text as amount, version::text
          from commerce_checkout_policy where id=1
        `.execute(database.db)
      ).rows[0];
      assert.deepEqual(final, original, 'Policy must be unchanged after rollback');
    } finally {
      await database.close();
    }
  },
);
