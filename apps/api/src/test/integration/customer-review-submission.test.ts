import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createLogger } from '../../foundation/logging.js';
import { initializeTelemetry } from '../../foundation/telemetry.js';
import { createDatabase } from '../../foundation/database.js';
import { readTransaction, writeTransaction } from '../../foundation/transaction.js';
import {
  createOtpChallenge,
  sessionCookie,
  verifyOtpChallenge,
} from '../../modules/customer-auth/application.js';
import { listReviews, publicReviews } from '../../modules/reviews/application.js';
import { provisionReferences } from '../../workflows/provision.js';

type View = {
  productId: string;
  eligible: boolean;
  suggestedDisplayName: string | null;
  review: null | {
    id: string;
    version: string;
    rating: number;
    text: string;
    displayName: string;
    status: string;
    editable: boolean;
  };
};

await test(
  'customer reviews: delivered buyers only, always pending, editable until moderated',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const security = loadSecurityConfig();
    const telemetry = initializeTelemetry(config, 'api');
    const { createHttpApp } = await import('../../http/app.js');
    const service = await createHttpApp(config, telemetry, {
      security,
      logger: createLogger(config, 'api', () => {}),
    });
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const productId = randomUUID();
    const routeId = randomUUID();
    const productPath = '/product/customer-review-' + productId.slice(0, 8) + '/';
    const orderId = randomUUID();
    const mobile = '0915' + String(randomInt(1_000_000, 9_999_999));
    let customerId = '';

    t.after(async () => {
      await sql`delete from product_review where product_id=${productId}`.execute(database.db);
      await sql`delete from commerce_order where id=${orderId}`.execute(database.db);
      await sql`delete from route_claim where id=${routeId}`.execute(database.db);
      if (customerId)
        await sql`delete from identity_principal where id=${customerId}`.execute(database.db);
      await sql`delete from product where id=${productId}`.execute(database.db);
      await database.close();
      await service.close();
      await telemetry.shutdown();
    });

    await sql`
      insert into product(
        id,title,status,active,created_by_service_code,updated_by_service_code
      ) values(
        ${productId},'Customer review product','draft',true,'reviews-test','reviews-test'
      )
    `.execute(database.db);
    // A fresh CI database has no route namespace until references are provisioned.
    await provisionReferences(database.db, security.publicOrigin);
    const namespaceId = (
      await sql<{ id: string }>`select id from route_namespace order by created_at limit 1`.execute(
        database.db,
      )
    ).rows[0]!.id;
    await sql`
      insert into route_claim(
        id,namespace_id,normalized_path,original_path,kind,product_id,status,
        created_by_service_code,updated_by_service_code
      ) values(
        ${routeId},${namespaceId},${productPath},${productPath},'product',${productId},'active',
        'reviews-test','reviews-test'
      )
    `.execute(database.db);

    const url = '/api/v1/storefront/customer-reviews/products/' + productId;
    const summary = async () => {
      const response = await service.app.inject({
        method: 'GET',
        url: '/api/v1/storefront/customer-reviews',
        headers: { cookie },
      });
      assert.equal(response.statusCode, 200, response.body);
      return response.json<{
        reviews: Array<{ productId: string; productPath: string; review: { status: string } }>;
        awaiting: Array<{ productId: string; productPath: string; deliveredOrderNumber: string }>;
      }>();
    };
    const adminPending = (sourceKind: string) =>
      readTransaction(database.db, (tx) =>
        listReviews(tx, { status: 'pending', sourceKind, limit: 100 }, null),
      );
    const signedOut = await service.app.inject({ method: 'GET', url });
    assert.equal(signedOut.statusCode, 401, signedOut.body);
    const signedOutSummary = await service.app.inject({
      method: 'GET',
      url: '/api/v1/storefront/customer-reviews',
    });
    assert.equal(signedOutSummary.statusCode, 401, signedOutSummary.body);

    const issued = await writeTransaction(database.db, (tx) =>
      createOtpChallenge(tx, security.key, mobile),
    );
    const verified = await writeTransaction(database.db, (tx) =>
      verifyOtpChallenge(tx, security.key, issued.view.challengeId, issued.code),
    );
    if (!verified.ok) throw new Error('OTP verification failed');
    customerId = verified.account.customerId;
    const cookie = sessionCookie(verified.token, security.publicOrigin).split(';', 1)[0]!;

    const read = async () => {
      const response = await service.app.inject({ method: 'GET', url, headers: { cookie } });
      assert.equal(response.statusCode, 200, response.body);
      assert.equal(response.headers['cache-control'], 'no-store');
      return response.json<View>();
    };
    let attempt = 0;
    const submit = (body: Record<string, unknown>) =>
      service.app.inject({
        method: 'POST',
        url,
        headers: {
          cookie,
          origin: security.publicOrigin,
          'idempotency-key':
            'customer-review-integration-' + String((attempt += 1)).padStart(4, '0'),
        },
        payload: body,
      });
    const valid = { rating: 4, text: 'خوب بود و به موقع رسید.', displayName: '  سارا   م ' };

    assert.deepEqual(await read(), {
      productId,
      eligible: false,
      suggestedDisplayName: null,
      review: null,
    });
    const notBought = await submit(valid);
    assert.equal(notBought.statusCode, 403, notBought.body);

    await sql`
      insert into commerce_order(
        id,order_number,customer_id,status,payment_status,fulfillment_status,subtotal_irr,total_irr
      ) values(
        ${orderId},${'REV-' + orderId.replaceAll('-', '').slice(0, 12).toUpperCase()},${customerId},
        'shipped','paid','shipped',100000,100000
      )
    `.execute(database.db);
    await sql`
      insert into commerce_order_line(
        id,order_id,product_id,title,quantity,unit_price_irr,line_total_irr,position
      ) values(${randomUUID()},${orderId},${productId},'Customer review product',1,100000,100000,0)
    `.execute(database.db);
    assert.equal((await submit(valid)).statusCode, 403, 'shipped but not delivered');

    await sql`update commerce_order set status='delivered',fulfillment_status='delivered' where id=${orderId}`.execute(
      database.db,
    );
    assert.equal((await read()).eligible, true);
    assert.deepEqual((await summary()).awaiting, [
      {
        productId,
        productTitle: 'Customer review product',
        productPath,
        deliveredOrderNumber: 'REV-' + orderId.replaceAll('-', '').slice(0, 12).toUpperCase(),
      },
    ]);
    const pendingBefore = (await adminPending('native_customer')).pendingCount;
    for (const invalid of [
      { ...valid, rating: 6 },
      { ...valid, text: 'کوتاه' },
      { ...valid, displayName: 'م' },
      { ...valid, displayName: 'ن'.repeat(41) },
    ])
      assert.equal((await submit(invalid)).statusCode, 400, JSON.stringify(invalid));

    const created = await submit(valid);
    assert.equal(created.statusCode, 200, created.body);
    const first = created.json<View>().review!;
    assert.equal(first.status, 'pending');
    assert.equal(first.editable, true);
    assert.equal(first.displayName, 'سارا م');
    const stored = (
      await sql<{
        verified_purchase: boolean;
        verified_purchase_evidence: string;
        history: number;
      }>`
        select r.verified_purchase,r.verified_purchase_evidence,
          (select count(*)::int from product_review_moderation_history h where h.review_id=r.id) history
        from product_review r where r.id=${first.id}
      `.execute(database.db)
    ).rows[0]!;
    assert.deepEqual(stored, {
      verified_purchase: true,
      verified_purchase_evidence: 'order_line',
      history: 1,
    });
    const afterSubmit = await summary();
    assert.deepEqual(afterSubmit.awaiting, [], 'a reviewed Product is no longer awaiting');
    assert.equal(afterSubmit.reviews[0]?.productId, productId);
    assert.equal(afterSubmit.reviews[0]?.productPath, productPath);
    assert.equal(afterSubmit.reviews[0]?.review.status, 'pending');
    const native = await adminPending('native_customer');
    assert.equal(native.pendingCount, pendingBefore + 1);
    assert.ok(native.items.some((item) => item.id === first.id));
    assert.ok(native.items.every((item) => item.sourceKind === 'native_customer'));
    const legacy = await adminPending('legacy_woocommerce');
    assert.equal(
      legacy.items.some((item) => item.id === first.id),
      false,
      'source filter excludes customer reviews from the legacy view',
    );
    const hidden = await readTransaction(database.db, (tx) => publicReviews(tx, productId, 1, 10));
    assert.equal(hidden.summary.reviewCount, 0, 'pending reviews stay off the product page');

    assert.equal((await submit({ ...valid, rating: 5 })).statusCode, 412, 'edit needs version');
    const edited = await submit({ ...valid, rating: 5, version: first.version });
    assert.equal(edited.statusCode, 200, edited.body);
    assert.equal(edited.json<View>().review!.rating, 5);
    assert.equal(edited.json<View>().review!.status, 'pending');

    await sql`update product_review set publication_status='published',version=version+1 where id=${first.id}`.execute(
      database.db,
    );
    const published = await read();
    assert.equal(published.review!.editable, false);
    const locked = await submit({ ...valid, rating: 1, version: published.review!.version });
    assert.equal(locked.statusCode, 409, locked.body);
    const visible = await readTransaction(database.db, (tx) => publicReviews(tx, productId, 1, 10));
    assert.equal(visible.items[0]?.rating, 5);
    assert.equal(visible.items[0]?.verifiedPurchase, true);
    assert.equal(JSON.stringify(visible).includes(mobile), false);
  },
);
