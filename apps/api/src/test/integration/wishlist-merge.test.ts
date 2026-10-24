import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { writeTransaction } from '../../foundation/transaction.js';
import { createOtpChallenge, verifyOtpChallenge } from '../../modules/customer-auth/application.js';
import { hash, opaque } from '../../modules/identity/crypto.js';
import { mergeAnonymousIntoCustomer } from '../../modules/wishlist/application.js';

await test(
  'guest wishlist merges into a verified customer without duplicates or replacing saved items',
  { timeout: 20000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const security = loadSecurityConfig();
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const rollback = new Error('Rollback isolated wishlist merge fixture');
    try {
      await assert.rejects(
        writeTransaction(database.db, async (tx) => {
          const issued = await createOtpChallenge(
            tx,
            security.key,
            '0914' + String(randomInt(1_000_000, 9_999_999)),
          );
          const verified = await verifyOtpChallenge(
            tx,
            security.key,
            issued.view.challengeId,
            issued.code,
          );
          assert.equal(verified.ok, true);
          if (!verified.ok) throw new Error('OTP verification failed');

          const products: { id: string }[] = [];
          for (let index = 0; index < 3; index += 1) {
            const id = randomUUID();
            await sql`
              insert into product(id,title,status,created_by_service_code,updated_by_service_code)
              values (${id},${'Wishlist integration ' + index + ' ' + id},'draft','wishlist-test','wishlist-test')
            `.execute(tx);
            products.push({ id });
          }
          const [guestOnly, shared, customerOnly] = products;
          if (!guestOnly || !shared || !customerOnly) throw new Error('Missing test Product');

          const anonymousId = randomUUID();
          const customerId = randomUUID();
          const guestToken = opaque();
          await sql`
          insert into wishlist(id,anonymous_token_hash)
          values (${anonymousId},${hash(security.key, 'wishlist-token-v1', guestToken)})
        `.execute(tx);
          await sql`
          insert into wishlist(id,customer_id)
          values (${customerId},${verified.account.customerId})
        `.execute(tx);
          await sql`
          insert into wishlist_item(wishlist_id,product_id)
          values (${anonymousId},${guestOnly.id}),(${anonymousId},${shared.id}),
                 (${customerId},${shared.id}),(${customerId},${customerOnly.id})
        `.execute(tx);

          assert.equal(
            await mergeAnonymousIntoCustomer(
              tx,
              security.key,
              guestToken,
              verified.account.customerId,
            ),
            true,
          );
          const remaining = await sql<{ product_id: string }>`
          select product_id from wishlist_item where wishlist_id=${customerId}
        `.execute(tx);
          assert.deepEqual(
            new Set(remaining.rows.map((row) => row.product_id)),
            new Set([guestOnly.id, shared.id, customerOnly.id]),
          );
          assert.equal(remaining.rows.length, 3, 'an already saved Product is not duplicated');
          const deleted = await sql<{ count: string }>`
          select count(*)::text count from wishlist where id=${anonymousId}
        `.execute(tx);
          assert.equal(deleted.rows[0]?.count, '0', 'guest ownership is retired');
          assert.equal(
            await mergeAnonymousIntoCustomer(
              tx,
              security.key,
              guestToken,
              verified.account.customerId,
            ),
            false,
            'repeating the merge does not create another guest list',
          );
          throw rollback;
        }),
        (error) => error === rollback,
      );
    } finally {
      await database.close();
    }
  },
);
