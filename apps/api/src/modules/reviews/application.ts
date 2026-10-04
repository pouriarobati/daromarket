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
  const rows = (
    await sql<ReviewRow>`
      ${reviewSelect}
      where (${status}='' or r.publication_status=${status})
        ${productId ? sql`and r.product_id=${productId}::uuid` : sql``}
        and (${rating}=0 or r.rating=${rating})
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
