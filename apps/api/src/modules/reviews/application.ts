import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError, requireVersion, requiredRow } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import type { CursorPosition } from '../../foundation/cursor.js';

type ReviewStatus = Schemas['ReviewPublicationStatus'];

type ReviewRow = {
  id: string;
  version: string;
  product_id: string;
  product_title: string;
  source_kind: 'legacy_woocommerce' | 'native_customer';
  source_review_id: string | null;
  source_product_id: string | null;
  publication_status: ReviewStatus;
  reviewer_display_name: string;
  rating: number;
  verified_purchase: boolean;
  verified_purchase_evidence: 'legacy_source' | 'order_line' | null;
  review_text: string;
  created_at: Date;
  updated_at: Date;
  moderated_at: Date | null;
};

type ReplyRow = {
  id: string;
  review_id: string;
  version: string;
  publication_status: ReviewStatus;
  author_kind: 'staff' | 'legacy_woocommerce';
  author_display_name: string;
  reply_text: string;
  created_at: Date;
  updated_at: Date;
};

const reviewSelect = sql<ReviewRow>`
  select r.id,r.version::text,r.product_id,p.title product_title,r.source_kind,
    r.source_review_id::text,r.source_product_id::text,r.publication_status,
    r.reviewer_display_name,r.rating,r.verified_purchase,r.verified_purchase_evidence,
    r.review_text,r.created_at,r.updated_at,r.moderated_at
  from product_review r
  join product p on p.id=r.product_id
`;

function adminListView(row: ReviewRow): Schemas['AdminReviewListItem'] {
  return {
    id: row.id,
    version: row.version,
    productId: row.product_id,
    productTitle: row.product_title,
    status: row.publication_status,
    reviewerDisplayName: row.reviewer_display_name,
    rating: row.rating,
    verifiedPurchase: row.verified_purchase,
    verifiedPurchaseEvidence: row.verified_purchase_evidence,
    sourceKind: row.source_kind,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    moderatedAt: row.moderated_at?.toISOString() ?? null,
  };
}

function replyAdminView(row: ReplyRow): Schemas['AdminReviewReply'] {
  return {
    id: row.id,
    reviewId: row.review_id,
    version: row.version,
    status: row.publication_status,
    authorKind: row.author_kind,
    authorDisplayName: row.author_display_name,
    text: row.reply_text,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function replyPublicView(row: ReplyRow): Schemas['ProductReviewReply'] {
  return {
    id: row.id,
    authorDisplayName: row.author_display_name,
    text: row.reply_text,
    createdAt: row.created_at.toISOString(),
  };
}

async function reviewReplies(
  tx: TransactionContext,
  reviewIds: readonly string[],
  publishedOnly: boolean,
): Promise<Map<string, ReplyRow[]>> {
  const result = new Map<string, ReplyRow[]>();
  if (!reviewIds.length) return result;
  const rows = (
    await sql<ReplyRow>`
      select id,review_id,version::text,publication_status,author_kind,author_display_name,
        reply_text,created_at,updated_at
      from product_review_reply
      where review_id in (${sql.join(reviewIds)})
        ${publishedOnly ? sql`and publication_status='published'` : sql``}
      order by created_at asc,id asc
    `.execute(tx)
  ).rows;
  for (const row of rows) {
    const list = result.get(row.review_id) ?? [];
    list.push(row);
    result.set(row.review_id, list);
  }
  return result;
}

export async function ratingSummary(
  tx: TransactionContext,
  productId: string,
): Promise<Schemas['ReviewRatingSummary']> {
  const row = requiredRow(
    (
      await sql<{
        review_count: number;
        average_rating: string | null;
        one_star: number;
        two_star: number;
        three_star: number;
        four_star: number;
        five_star: number;
      }>`
        select count(*)::int review_count,
          round(avg(rating)::numeric,2)::text average_rating,
          count(*) filter(where rating=1)::int one_star,
          count(*) filter(where rating=2)::int two_star,
          count(*) filter(where rating=3)::int three_star,
          count(*) filter(where rating=4)::int four_star,
          count(*) filter(where rating=5)::int five_star
        from product_review
        where product_id=${productId} and publication_status='published'
      `.execute(tx)
    ).rows[0],
  );
  return {
    reviewCount: row.review_count,
    averageRating: row.average_rating === null ? 0 : Number(row.average_rating),
    oneStar: row.one_star,
    twoStar: row.two_star,
    threeStar: row.three_star,
    fourStar: row.four_star,
    fiveStar: row.five_star,
  };
}

export async function publicReviews(
  tx: TransactionContext,
  productId: string,
  page = 1,
  pageSize = 10,
): Promise<Schemas['ProductReviewPage']> {
  const product = (
    await sql<{ id: string }>`
      select id from product where id=${productId} and active
    `.execute(tx)
  ).rows[0];
  if (!product) throw new DomainError('ResourceNotFound');
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 50
  )
    throw new DomainError('ValidationError');

  const summary = await ratingSummary(tx, productId);
  const pageCount = Math.ceil(summary.reviewCount / pageSize);
  if (page > Math.max(1, pageCount)) throw new DomainError('ResourceNotFound');
  const rows = (
    await sql<ReviewRow>`
      ${reviewSelect}
      where r.product_id=${productId} and r.publication_status='published'
      order by r.created_at desc,r.id desc
      limit ${pageSize}
      offset ${(page - 1) * pageSize}
    `.execute(tx)
  ).rows;
  const replies = await reviewReplies(
    tx,
    rows.map((row) => row.id),
    true,
  );
  return {
    summary,
    items: rows.map((row) => ({
      id: row.id,
      reviewerDisplayName: row.reviewer_display_name,
      rating: row.rating,
      verifiedPurchase: row.verified_purchase,
      text: row.review_text,
      createdAt: row.created_at.toISOString(),
      replies: (replies.get(row.id) ?? []).map(replyPublicView),
    })),
    pageInfo: {
      page,
      pageSize,
      total: summary.reviewCount,
      pageCount,
    },
  };
}

export type ReviewListResult = {
  items: Schemas['AdminReviewListItem'][];
  hasNextPage: boolean;
  nextPosition: CursorPosition | null;
  pendingCount: number;
};

export async function listReviews(
  tx: TransactionContext,
  query: Record<string, unknown>,
  position: CursorPosition | null,
): Promise<ReviewListResult> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const status = typeof query['status'] === 'string' ? query['status'] : '';
  const productId = typeof query['productId'] === 'string' ? query['productId'] : '';
  const rating = typeof query['rating'] === 'number' ? query['rating'] : 0;
  const sourceKind = typeof query['sourceKind'] === 'string' ? query['sourceKind'] : '';
  const pending = requiredRow(
    (
      await sql<{ count: number }>`
        select count(*)::int count from product_review
        where publication_status='pending' and (${sourceKind}='' or source_kind=${sourceKind})
      `.execute(tx)
    ).rows[0],
  );
  const rows = (
    await sql<ReviewRow>`
      ${reviewSelect}
      where (${status}='' or r.publication_status=${status})
        ${productId ? sql`and r.product_id=${productId}::uuid` : sql``}
        and (${rating}=0 or r.rating=${rating})
        and (${sourceKind}='' or r.source_kind=${sourceKind})
        ${
          position
            ? sql`and (r.created_at,r.id)<(${new Date(position.sort)}::timestamptz,${position.id}::uuid)`
            : sql``
        }
      order by r.created_at desc,r.id desc
      limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const hasNextPage = rows.length > limit;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  return {
    items: visible.map(adminListView),
    hasNextPage,
    nextPosition: hasNextPage && last ? { id: last.id, sort: last.created_at.toISOString() } : null,
    pendingCount: pending.count,
  };
}

export async function getReview(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['AdminReviewDetail']> {
  const row = requiredRow(
    (await sql<ReviewRow>`${reviewSelect} where r.id=${id}`.execute(tx)).rows[0],
  );
  const history = (
    await sql<{
      id: string;
      from_status: ReviewStatus | null;
      to_status: ReviewStatus;
      reason: string;
      occurred_at: Date;
    }>`
      select id,from_status,to_status,reason,occurred_at
      from product_review_moderation_history
      where review_id=${id}
      order by occurred_at desc,id desc
    `.execute(tx)
  ).rows.map((entry) => ({
    id: entry.id,
    fromStatus: entry.from_status,
    toStatus: entry.to_status,
    reason: entry.reason,
    occurredAt: entry.occurred_at.toISOString(),
  }));
  const replies = (await reviewReplies(tx, [id], false)).get(id) ?? [];
  return {
    review: adminListView(row),
    text: row.review_text,
    sourceReviewId: row.source_review_id,
    sourceProductId: row.source_product_id,
    history,
    replies: replies.map(replyAdminView),
  };
}

export async function moderateReview(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['AdminReviewModeration'],
): Promise<Schemas['AdminReviewDetail']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const reason = input.reason.trim();
  if (!reason || reason.length > 1000) throw new DomainError('ValidationError');
  const current = requiredRow(
    (
      await sql<{ version: string; publication_status: ReviewStatus }>`
        select version::text,publication_status
        from product_review
        where id=${id}
        for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (current.publication_status === input.status)
    throw new DomainError('InvalidStateTransition', { reasonCode: 'ReviewModerationNoOp' });

  await sql`
    update product_review
    set publication_status=${input.status},version=version+1,updated_at=now(),
      moderated_at=now(),moderated_by_principal_id=${actor.principalId}
    where id=${id}
  `.execute(tx);
  await sql`
    insert into product_review_moderation_history(
      id,review_id,from_status,to_status,reason,actor_principal_id,actor_service_code
    ) values(
      ${randomUUID()},${id},${current.publication_status},${input.status},${reason},
      ${actor.principalId},null
    )
  `.execute(tx);
  await audit(tx, actor, 'review.moderate', 'ProductReview', id, ['publicationStatus'], reason);
  return getReview(tx, id);
}

export async function createStaffReply(
  tx: TransactionContext,
  actor: Actor,
  reviewId: string,
  input: Schemas['AdminReviewReplyCreate'],
): Promise<Schemas['AdminReviewReply']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const body = input.text.trim();
  if (!body || body.length > 4000) throw new DomainError('ValidationError');
  const review = requiredRow(
    (
      await sql<{ publication_status: ReviewStatus }>`
        select publication_status
        from product_review
        where id=${reviewId}
        for update
      `.execute(tx)
    ).rows[0],
  );
  if (review.publication_status !== 'published')
    throw new DomainError('Conflict', { reasonCode: 'ReviewMustBePublishedForReply' });

  const id = randomUUID();
  await sql`
    insert into product_review_reply(
      id,review_id,publication_status,author_kind,author_display_name,reply_text,actor_principal_id
    ) values(
      ${id},${reviewId},'published','staff','پشتیبانی دارومارکت',${body},${actor.principalId}
    )
  `.execute(tx);
  await audit(
    tx,
    actor,
    'review.reply.create',
    'ProductReviewReply',
    id,
    ['replyText'],
    'Staff reply',
  );
  const row = requiredRow(
    (
      await sql<ReplyRow>`
        select id,review_id,version::text,publication_status,author_kind,author_display_name,
          reply_text,created_at,updated_at
        from product_review_reply where id=${id}
      `.execute(tx)
    ).rows[0],
  );
  return replyAdminView(row);
}

// Customer-authored reviews: delivered buyers only, always moderated, editable while pending.
type CustomerReviewRow = {
  id: string;
  version: string;
  rating: number;
  review_text: string;
  reviewer_display_name: string;
  publication_status: ReviewStatus;
  created_at: Date;
  updated_at: Date;
};

const customerReviewSelect = sql<CustomerReviewRow>`
  select id,version::text,rating,review_text,reviewer_display_name,publication_status,
    created_at,updated_at
  from product_review
`;

function customerReviewView(row: CustomerReviewRow): Schemas['CustomerReview'] {
  return {
    id: row.id,
    version: row.version,
    rating: row.rating,
    text: row.review_text,
    displayName: row.reviewer_display_name,
    status: row.publication_status,
    editable: row.publication_status === 'pending',
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function assertActiveProduct(tx: TransactionContext, productId: string): Promise<void> {
  const product = (
    await sql<{ id: string }>`select id from product where id=${productId} and active`.execute(tx)
  ).rows[0];
  if (!product) throw new DomainError('ResourceNotFound');
}

async function deliveredOrderLine(
  tx: TransactionContext,
  customerId: string,
  productId: string,
): Promise<string | null> {
  return (
    (
      await sql<{ id: string }>`
        select l.id
        from commerce_order_line l
        join commerce_order o on o.id=l.order_id
        where o.customer_id=${customerId} and o.status='delivered' and l.product_id=${productId}
        order by o.created_at desc,l.id
        limit 1
      `.execute(tx)
    ).rows[0]?.id ?? null
  );
}

function boundedText(value: unknown, min: number, max: number): string {
  if (typeof value !== 'string') throw new DomainError('ValidationError');
  const text = value.replace(/\r\n?/g, '\n').trim();
  if ([...text].length < min || [...text].length > max) throw new DomainError('ValidationError');
  return text;
}

export function normalizeCustomerReview(input: Schemas['CustomerReviewWrite']): {
  rating: number;
  text: string;
  displayName: string;
} {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)
    throw new DomainError('ValidationError');
  return {
    rating: input.rating,
    text: boundedText(input.text, 10, 2000),
    displayName: boundedText(
      typeof input.displayName === 'string' ? input.displayName.replace(/\s+/g, ' ') : null,
      2,
      40,
    ),
  };
}

export async function customerReview(
  tx: TransactionContext,
  customerId: string,
  productId: string,
): Promise<Schemas['CustomerReviewView']> {
  await assertActiveProduct(tx, productId);
  const [row, line, profile] = await Promise.all([
    sql<CustomerReviewRow>`
      ${customerReviewSelect}
      where product_id=${productId} and customer_id=${customerId}
        and source_kind='native_customer'
    `.execute(tx),
    deliveredOrderLine(tx, customerId, productId),
    sql<{ display_name: string | null }>`
      select display_name from customer_profile where principal_id=${customerId}
    `.execute(tx),
  ]);
  const name = profile.rows[0]?.display_name?.replace(/\s+/g, ' ').trim() ?? '';
  const review = row.rows[0];
  return {
    productId,
    eligible: line !== null,
    suggestedDisplayName: [...name].length >= 2 ? [...name].slice(0, 40).join('') : null,
    review: review ? customerReviewView(review) : null,
  };
}

export async function submitCustomerReview(
  tx: TransactionContext,
  customerId: string,
  productId: string,
  input: Schemas['CustomerReviewWrite'],
): Promise<Schemas['CustomerReviewView']> {
  const value = normalizeCustomerReview(input);
  await assertActiveProduct(tx, productId);
  const line = await deliveredOrderLine(tx, customerId, productId);
  if (!line)
    throw new DomainError('PermissionDenied', { reasonCode: 'ReviewRequiresDeliveredPurchase' });
  const current = (
    await sql<{ id: string; version: string; publication_status: ReviewStatus }>`
      select id,version::text,publication_status
      from product_review
      where product_id=${productId} and customer_id=${customerId}
        and source_kind='native_customer'
      for update
    `.execute(tx)
  ).rows[0];
  const id = current?.id ?? randomUUID();
  if (current) {
    if (current.publication_status !== 'pending')
      throw new DomainError('InvalidStateTransition', {
        reasonCode: 'ReviewLockedAfterModeration',
      });
    if (input.version !== current.version)
      throw new DomainError('PreconditionFailed', { currentVersion: current.version });
    await sql`
      update product_review
      set rating=${value.rating},review_text=${value.text},
        reviewer_display_name=${value.displayName},verified_order_line_id=${line},
        version=version+1,updated_at=now()
      where id=${id}
    `.execute(tx);
  } else {
    await sql`
      insert into product_review(
        id,product_id,source_kind,publication_status,reviewer_display_name,rating,
        verified_purchase,verified_purchase_evidence,verified_order_line_id,review_text,customer_id
      ) values(
        ${id},${productId},'native_customer','pending',${value.displayName},${value.rating},
        true,'order_line',${line},${value.text},${customerId}
      )
    `.execute(tx);
  }
  await sql`
    insert into product_review_moderation_history(
      id,review_id,from_status,to_status,reason,actor_principal_id,actor_service_code
    ) values(
      ${randomUUID()},${id},${current ? 'pending' : null},'pending',
      ${current ? 'Customer edited review' : 'Customer submitted review'},null,'storefront_customer'
    )
  `.execute(tx);
  return customerReview(tx, customerId, productId);
}

export async function customerReviewSummary(
  tx: TransactionContext,
  customerId: string,
): Promise<Schemas['CustomerReviewSummary']> {
  const reviews = (
    await sql<
      CustomerReviewRow & { product_id: string; product_title: string; product_path: string }
    >`
      select r.id,r.version::text,r.rating,r.review_text,r.reviewer_display_name,
        r.publication_status,r.created_at,r.updated_at,p.id product_id,p.title product_title,
        c.normalized_path product_path
      from product_review r
      join product p on p.id=r.product_id
      join route_claim c on c.product_id=p.id and c.kind='product' and c.status='active'
      where r.customer_id=${customerId} and r.source_kind='native_customer'
      order by r.updated_at desc,r.id desc
      limit 50
    `.execute(tx)
  ).rows;
  // Delivered Products the customer has not reviewed yet, newest delivery first.
  const awaiting = (
    await sql<{
      product_id: string;
      product_title: string;
      product_path: string;
      order_number: string;
    }>`
      select product_id,product_title,product_path,order_number from (
        select distinct on (l.product_id) l.product_id,p.title product_title,
          c.normalized_path product_path,o.order_number,o.created_at
        from commerce_order o
        join commerce_order_line l on l.order_id=o.id
        join product p on p.id=l.product_id and p.active
        join route_claim c on c.product_id=p.id and c.kind='product' and c.status='active'
        where o.customer_id=${customerId} and o.status='delivered'
          and not exists(
            select 1 from product_review r
            where r.product_id=l.product_id and r.customer_id=${customerId}
              and r.source_kind='native_customer'
          )
        order by l.product_id,o.created_at desc
      ) delivered
      order by created_at desc,product_id
      limit 20
    `.execute(tx)
  ).rows;
  return {
    reviews: reviews.map((row) => ({
      productId: row.product_id,
      productTitle: row.product_title,
      productPath: row.product_path,
      review: customerReviewView(row),
    })),
    awaiting: awaiting.map((row) => ({
      productId: row.product_id,
      productTitle: row.product_title,
      productPath: row.product_path,
      deliveredOrderNumber: row.order_number,
    })),
  };
}
