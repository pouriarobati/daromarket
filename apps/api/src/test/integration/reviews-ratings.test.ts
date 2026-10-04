import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction } from '../../foundation/transaction.js';
import { publicReviews, ratingSummary } from '../../modules/reviews/application.js';

await test(
  'reviews derive public aggregates from published records and preserve reply/provenance boundaries',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const productId = randomUUID();
    const publishedId = randomUUID();
    const pendingId = randomUUID();
    const replyId = randomUUID();

    t.after(async () => {
      await sql`delete from product_review_reply where review_id in (${publishedId},${pendingId})`.execute(
        database.db,
      );
      await sql`delete from product_review where id in (${publishedId},${pendingId})`.execute(
        database.db,
      );
      await sql`delete from product where id=${productId}`.execute(database.db);
      await database.close();
    });

    await sql`
      insert into product(
        id,title,status,active,created_by_service_code,updated_by_service_code
      ) values(
        ${productId},'Review integration product','draft',true,'reviews-test','reviews-test'
      )
    `.execute(database.db);

    await sql`
      insert into product_review(
        id,product_id,source_kind,source_review_id,source_product_id,publication_status,
        reviewer_display_name,rating,verified_purchase,verified_purchase_evidence,
        review_text,source_body_html,source_created_at,created_at
      ) values(
        ${publishedId},${productId},'legacy_woocommerce',1001,5001,'published',
        'Published buyer',5,true,'legacy_source','Published review','<p>Published review</p>',
        '2026-10-01T10:00:00Z','2026-10-01T10:00:00Z'
      )
    `.execute(database.db);
    await sql`
      insert into product_review(
        id,product_id,source_kind,source_review_id,source_product_id,publication_status,
        reviewer_display_name,rating,verified_purchase,review_text,source_body_html,
        source_created_at,created_at
      ) values(
        ${pendingId},${productId},'legacy_woocommerce',1002,5001,'pending',
        'Pending buyer',1,false,'Pending review','<p>Pending review</p>',
        '2026-10-02T10:00:00Z','2026-10-02T10:00:00Z'
      )
    `.execute(database.db);
    await sql`
      insert into product_review_reply(
        id,review_id,publication_status,author_kind,author_display_name,reply_text,
        source_reply_id,source_created_at,created_at
      ) values(
        ${replyId},${publishedId},'published','legacy_woocommerce','Daromarket legacy support',
        'Public reply',9001,'2026-10-03T10:00:00Z','2026-10-03T10:00:00Z'
      )
    `.execute(database.db);

    const page = await readTransaction(database.db, (tx) => publicReviews(tx, productId, 1, 10));
    assert.deepEqual(page.summary, {
      reviewCount: 1,
      averageRating: 5,
      oneStar: 0,
      twoStar: 0,
      threeStar: 0,
      fourStar: 0,
      fiveStar: 1,
    });
    assert.equal(page.items.length, 1);
    assert.equal(page.items[0]?.reviewerDisplayName, 'Published buyer');
    assert.equal(page.items[0]?.verifiedPurchase, true);
    assert.equal(page.items[0]?.replies[0]?.text, 'Public reply');
    assert.equal(JSON.stringify(page).includes('source_review_id'), false);
    assert.equal(JSON.stringify(page).includes('sourceProductId'), false);
    assert.equal(JSON.stringify(page).includes('customerId'), false);

    await sql`
      update product_review
      set publication_status='published',version=version+1,updated_at=now()
      where id=${pendingId}
    `.execute(database.db);
    const summary = await readTransaction(database.db, (tx) => ratingSummary(tx, productId));
    assert.equal(summary.reviewCount, 2);
    assert.equal(summary.averageRating, 3);
    assert.equal(summary.oneStar, 1);
    assert.equal(summary.fiveStar, 1);

    await assert.rejects(
      () =>
        sql`
          insert into product_review(
            id,product_id,source_kind,source_review_id,source_product_id,publication_status,
            reviewer_display_name,rating,verified_purchase,review_text,source_body_html,
            source_created_at
          ) values(
            ${randomUUID()},${productId},'legacy_woocommerce',1003,5001,'published',
            'Invalid evidence',4,true,'Invalid','<p>Invalid</p>','2026-10-04T10:00:00Z'
          )
        `.execute(database.db),
      /product_review_verified_purchase_evidence_check/,
    );
  },
);
