import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { DomainError } from '../../foundation/domain-error.js';
import { createLogger } from '../../foundation/logging.js';
import { writeTransaction } from '../../foundation/transaction.js';
import {
  createProduct,
  createSku,
  getProduct,
  getSku,
  skuTransition,
  updateProduct,
} from '../../modules/catalog/application.js';
import {
  activateCategory,
  createCategory,
  updateCategory,
} from '../../modules/taxonomy/application.js';
import {
  addItem,
  ensureAnonymousCart,
  readCart,
  removeItem,
  setItemQuantity,
} from '../../modules/cart/application.js';
import { pricingPolicy, provisionPricing, setPrice } from '../../modules/pricing/application.js';
import {
  createAccount,
  locations,
  provisionLocation,
} from '../../modules/inventory/application.js';
import { startCheckout, refreshCheckout } from '../../modules/checkout/application.js';

await test('sale channel policy resolves hierarchy and enforces cart without deleting lines', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const database = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  const rollback = 'ROLLBACK_SALE_CHANNEL_POLICY';

  try {
    await assert.rejects(
      writeTransaction(database.db, async (tx) => {
        await provisionPricing(tx);
        await provisionLocation(tx);

        const principal = (
          await sql<{
            id: string;
          }>`select id from identity_principal order by created_at,id limit 1`.execute(tx)
        ).rows[0];
        assert.ok(principal, 'integration database must contain a provisioned identity principal');
        const actor = {
          principalId: principal.id,
          serviceCode: null,
          operationId: randomUUID(),
          requestId: randomUUID(),
        };
        const suffix = randomUUID().slice(0, 8);
        const structureVersion = (
          await sql<{ version: string }>`
            select version::text version from taxonomy_structure where scope_code='public'
          `.execute(tx)
        ).rows[0]!.version;

        let parent = await createCategory(tx, actor, {
          name: 'Sale policy parent ' + suffix,
          expectedStructureVersion: structureVersion,
          saleChannelPolicy: 'in_store_only',
        });
        parent = await activateCategory(
          tx,
          actor,
          parent.id,
          parent.version,
          'Integration fixture',
        );

        let child = await createCategory(tx, actor, {
          name: 'Sale policy child ' + suffix,
          parentId: parent.id,
          expectedStructureVersion: parent.structureVersion,
          saleChannelPolicy: 'inherit',
        });
        child = await activateCategory(tx, actor, child.id, child.version, 'Integration fixture');

        let product = await createProduct(tx, actor, {
          title: 'Sale channel product ' + suffix,
          categoryIds: [child.id],
          primaryCategoryId: child.id,
          saleChannelMode: 'inherit_from_category',
        });
        assert.equal(product.effectiveSaleChannel, 'in_store_only');
        assert.equal(product.saleChannelSource, 'ancestor_category');
        assert.equal(product.saleChannelSourceCategoryId, parent.id);

        child = await updateCategory(tx, actor, child.id, child.version, {
          saleChannelPolicy: 'online_and_in_store',
        });
        product = await getProduct(tx, product.id);
        assert.equal(product.effectiveSaleChannel, 'online_and_in_store');
        assert.equal(product.saleChannelSource, 'primary_category');
        assert.equal(product.saleChannelSourceCategoryId, child.id);

        child = await updateCategory(
          tx,
          { ...actor, operationId: randomUUID(), requestId: randomUUID() },
          child.id,
          child.version,
          { saleChannelPolicy: 'inherit' },
        );
        parent = await updateCategory(tx, actor, parent.id, parent.version, {
          saleChannelPolicy: 'inherit',
        });
        product = await getProduct(tx, product.id);
        assert.equal(product.effectiveSaleChannel, 'online_and_in_store');
        assert.equal(product.saleChannelSource, 'global');
        assert.equal(product.saleChannelSourceCategoryId, null);

        let sku = await createSku(tx, actor, product.id, product.version, {
          code: 'SALE-' + suffix,
          options: [],
        });
        sku = await skuTransition(tx, actor, sku.id, sku.version, 'enabled', 'Integration fixture');
        product = await getProduct(tx, product.id);

        const policy = await pricingPolicy(tx);
        await setPrice(tx, actor, sku.id, null, undefined, {
          moneyUnitId: policy.moneyUnitId,
          financePolicyVersion: policy.financePolicyVersion,
          periods: [
            {
              validFrom: new Date(Date.now() - 60_000).toISOString(),
              selling: { amount: '100000', unit: 'irr' },
            },
          ],
          reason: 'Integration sale-channel price',
        });

        const location = (await locations(tx)).items[0]!;
        await createAccount(tx, actor, {
          skuId: sku.id,
          stockLocationId: location.id,
          initialOnHand: '5',
          reason: 'Integration sale-channel inventory',
        });

        const key = Buffer.alloc(32, 7);
        const ensured = await ensureAnonymousCart(tx, key, null, 'sale-' + randomUUID());
        let cart = await addItem(tx, key, ensured.token, ensured.cart.version, {
          skuId: sku.id,
          quantity: 1,
        });
        assert.equal(cart.items.length, 1);
        assert.equal(cart.issues.length, 0);

        const recipient = {
          cartQuoteFingerprint: cart.quoteFingerprint,
          guestName: 'Integration Customer',
          phone: '09121234567',
          provinceId: '123',
          cityId: '1230001001576',
          addressLine1: 'Integration address',
          postalCode: '1234567890',
        };
        const first = await startCheckout(tx, key, ensured.token, cart.version, recipient);
        const resumed = await startCheckout(tx, key, ensured.token, cart.version, recipient);
        assert.equal(resumed.id, first.id, 'A valid unfinished checkout resumes without conflict');
        // Reproduce a shipping-selected, expired attempt without an order.
        const staleQuoteId = randomUUID();
        await sql`insert into checkout_quote(id,attempt_id,cart_id,cart_version,status,subtotal_irr,discount_irr,
          shipping_irr,tax_irr,total_irr,quote_fingerprint,address_fingerprint,policy_version,evaluated_at,expires_at)
          select ${staleQuoteId},attempt_id,cart_id,cart_version,'ready',subtotal_irr,discount_irr,
          0,0,subtotal_irr-discount_irr,quote_fingerprint,address_fingerprint,policy_version,
          transaction_timestamp()-interval '2 minutes',transaction_timestamp()-interval '1 minute'
          from checkout_quote where id=${first.quote.id}`.execute(tx);
        await sql`update checkout_attempt set quote_id=${staleQuoteId} where id=${first.id}`.execute(
          tx,
        );
        const second = await startCheckout(tx, key, ensured.token, cart.version, recipient);
        assert.notEqual(second.id, first.id);
        const old = (
          await sql<{
            state: string;
          }>`select state from checkout_attempt where id=${first.id}`.execute(tx)
        ).rows[0]!;
        assert.equal(old.state, 'abandoned');
        const refreshed = await refreshCheckout(tx, key, ensured.token, second.id, second.version);
        assert.equal(refreshed.id, second.id, 'Refresh retains the checkout and recipient');
        assert.notEqual(refreshed.quote.id, second.quote.id, 'Quote history is preserved');
        assert.equal(refreshed.quote.status, 'delivery_unresolved');
        assert.equal(refreshed.quote.lines.length, 1);
        assert.equal(refreshed.quote.lines[0]?.unitSellingIrr, cart.items[0]?.unitSellingIrr);
        assert.equal(refreshed.address.postalCode, recipient.postalCode);
        await assert.rejects(
          refreshCheckout(tx, key, ensured.token, second.id, second.version),
          (error: unknown) => error instanceof DomainError && error.code === 'PreconditionFailed',
        );
        await assert.rejects(
          refreshCheckout(tx, key, 'wrong-owner', second.id, refreshed.version),
          (error: unknown) => error instanceof DomainError && error.code === 'ResourceNotFound',
        );
        const orderCount = (
          await sql<{
            count: string;
          }>`select count(*)::text count from commerce_order where checkout_attempt_id=${second.id}`.execute(
            tx,
          )
        ).rows[0]!;
        assert.equal(orderCount.count, '0', 'Quote refresh must never create an order');

        await assert.rejects(
          createCategory(tx, actor, {
            name: 'Forbidden grandchild ' + suffix,
            parentId: child.id,
            expectedStructureVersion: child.structureVersion,
          }),
          (error: unknown) =>
            error instanceof DomainError && error.meta?.['reasonCode'] === 'CategoryDepthExceeded',
        );

        product = await updateProduct(tx, actor, product.id, product.version, {
          saleChannelMode: 'in_store_only',
        });
        assert.equal(product.effectiveSaleChannel, 'in_store_only');
        assert.equal(product.saleChannelSource, 'product');

        cart = await readCart(tx, key, ensured.token);
        assert.equal(cart.items.length, 1, 'existing line must remain visible');
        assert.equal(cart.items[0]!.issue, 'in_store_only');
        assert.deepEqual(cart.issues, ['in_store_only']);

        await assert.rejects(
          setItemQuantity(tx, key, ensured.token, cart.items[0]!.id, cart.version, {
            quantity: 2,
          }),
          (error: unknown) =>
            error instanceof DomainError &&
            error.code === 'Conflict' &&
            error.meta?.['reasonCode'] === 'ProductInStoreOnly',
        );

        await assert.rejects(
          startCheckout(tx, key, ensured.token, cart.version, {
            cartQuoteFingerprint: cart.quoteFingerprint,
            guestName: 'Integration Customer',
            phone: '09121234567',
            email: 'integration@example.test',
            provinceId: '123',
            cityId: '1230001001576',
            addressLine1: 'Integration address',
            addressLine2: null,
            postalCode: '1234567890',
            latitude: null,
            longitude: null,
          }),
          (error: unknown) =>
            error instanceof DomainError &&
            error.code === 'Conflict' &&
            error.meta?.['reasonCode'] === 'CartHasIssues',
        );

        const removed = await removeItem(tx, key, ensured.token, cart.items[0]!.id, cart.version);
        assert.equal(removed.items.length, 0);

        await assert.rejects(
          addItem(tx, key, ensured.token, removed.version, {
            skuId: sku.id,
            quantity: 1,
          }),
          (error: unknown) =>
            error instanceof DomainError &&
            error.code === 'Conflict' &&
            error.meta?.['reasonCode'] === 'ProductInStoreOnly',
        );

        const refreshedSku = await getSku(tx, sku.id);
        assert.equal(refreshedSku.status, 'enabled');

        throw new Error(rollback);
      }),
      new RegExp(rollback),
    );
  } finally {
    await database.close();
  }
});
