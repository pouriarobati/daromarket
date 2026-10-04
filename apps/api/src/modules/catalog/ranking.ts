import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError, requiredRow } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DECIMAL = /^-?[0-9]{1,20}(?:\.[0-9]{1,10})?$/;

type RevisionRow = {
  id: string;
  category_id: string;
  version: string;
  state: 'draft' | 'active' | 'retired';
  formula_version: string;
  source_snapshot_at: Date;
  sealed_at: Date | null;
  activated_at: Date | null;
  created_at: Date;
  score_count: number;
};

function revisionView(row: RevisionRow): Schemas['CategoryRankingRevisionView'] {
  return {
    id: row.id,
    categoryId: row.category_id,
    version: row.version,
    state: row.state,
    formulaVersion: row.formula_version,
    sourceSnapshotAt: row.source_snapshot_at.toISOString(),
    sealedAt: row.sealed_at?.toISOString() ?? null,
    activatedAt: row.activated_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    scoreCount: row.score_count,
  };
}

const revisionSelect = sql<RevisionRow>`
  select r.id,r.category_id,r.version::text,r.state,r.formula_version,
    r.source_snapshot_at,r.sealed_at,r.activated_at,r.created_at,
    (select count(*)::int from category_ranking_score s where s.revision_id=r.id) score_count
  from category_ranking_revision r
`;

export async function status(
  tx: TransactionContext,
  categoryId: string,
): Promise<Schemas['CategoryRankingStatus']> {
  const category = (
    await sql<{ id: string }>`select id from category where id=${categoryId} and status='active'`.execute(
      tx,
    )
  ).rows[0];
  if (!category) throw new DomainError('ResourceNotFound');

  const revisions = (
    await sql<RevisionRow>`
      ${revisionSelect}
      where r.category_id=${categoryId}
      order by r.version desc
      limit 20
    `.execute(tx)
  ).rows;
  const active = revisions.find((row) => row.state === 'active') ?? null;
  const preview = active
    ? (
        await sql<{ productId: string; title: string; rank: number; score: string }>`
          select s.product_id "productId",p.title,s.rank,s.score::text score
          from category_ranking_score s
          join product p on p.id=s.product_id
          where s.revision_id=${active.id}
          order by s.rank,p.id
          limit 100
        `.execute(tx)
      ).rows
    : [];
  return {
    categoryId,
    activeRevision: active ? revisionView(active) : null,
    revisions: revisions.map(revisionView),
    preview,
  };
}

export async function createRevision(
  tx: TransactionContext,
  actor: Actor,
  categoryId: string,
  input: Schemas['CategoryRankingCreate'],
): Promise<Schemas['CategoryRankingRevisionView']> {
  const formulaVersion = input.formulaVersion.trim();
  const reason = input.reason.trim();
  const snapshot = new Date(input.sourceSnapshotAt);
  if (
    !formulaVersion ||
    formulaVersion.length > 100 ||
    !reason ||
    reason.length > 1000 ||
    !Number.isFinite(snapshot.getTime()) ||
    input.scores.length < 1 ||
    input.scores.length > 10_000
  )
    throw new DomainError('ValidationError', { reasonCode: 'CategoryRankingInputInvalid' });

  const seen = new Set<string>();
  const scores = input.scores.map((entry) => {
    if (!UUID.test(entry.productId) || !DECIMAL.test(entry.score) || seen.has(entry.productId))
      throw new DomainError('ValidationError', { reasonCode: 'CategoryRankingScoreInvalid' });
    seen.add(entry.productId);
    return { productId: entry.productId, score: entry.score };
  });

  const category = requiredRow(
    (
      await sql<{ id: string }>`select id from category where id=${categoryId} and status='active' for update`.execute(
        tx,
      )
    ).rows[0],
  );

  const eligible = (
    await sql<{ id: string }>`
      with recursive tree as (
        select id from category where id=${category.id}
        union all
        select c.id from category c join tree t on c.parent_id=t.id
      )
      select distinct p.id
      from product p
      join product_category pc on pc.product_id=p.id
      where p.active and p.id in (${sql.join(scores.map((entry) => entry.productId))})
        and pc.category_id in (select id from tree)
    `.execute(tx)
  ).rows;
  if (eligible.length !== scores.length)
    throw new DomainError('ValidationError', { reasonCode: 'CategoryRankingProductOutsideCategory' });

  const nextVersion =
    (
      await sql<{ version: string }>`
        select (coalesce(max(version),0)+1)::text version
        from category_ranking_revision
        where category_id=${categoryId}
      `.execute(tx)
    ).rows[0]?.version ?? '1';

  const id = randomUUID();
  await sql`
    insert into category_ranking_revision(
      id,category_id,version,state,formula_version,source_snapshot_at,
      created_by,created_by_service_code
    ) values(
      ${id},${categoryId},${nextVersion}::bigint,'draft',${formulaVersion},${snapshot},
      ${actor.principalId},${actor.serviceCode}
    )
  `.execute(tx);

  const payload = JSON.stringify(scores);
  await sql`
    with input as (
      select product_id,score
      from jsonb_to_recordset(${payload}::jsonb) as x(product_id uuid,score numeric)
    ), ranked as (
      select product_id,score,row_number() over(order by score desc,product_id asc)::int rank
      from input
    )
    insert into category_ranking_score(revision_id,product_id,rank,score)
    select ${id},product_id,rank,score from ranked
  `.execute(tx);

  await audit(
    tx,
    actor,
    'category_ranking.create',
    'CategoryRankingRevision',
    id,
    ['scores', 'formulaVersion', 'sourceSnapshotAt'],
    reason,
  );
  return revisionView(
    requiredRow(
      (await sql<RevisionRow>`${revisionSelect} where r.id=${id}`.execute(tx)).rows[0],
    ),
  );
}

export async function activateRevision(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  input: Schemas['CategoryRankingActivate'],
): Promise<Schemas['CategoryRankingRevisionView']> {
  const reason = input.reason.trim();
  if (!reason || reason.length > 1000)
    throw new DomainError('ValidationError', { reasonCode: 'CategoryRankingReasonInvalid' });

  const target = requiredRow(
    (
      await sql<RevisionRow>`
        ${revisionSelect}
        where r.id=${id}
        for update
      `.execute(tx)
    ).rows[0],
  );
  if (target.state !== 'draft')
    throw new DomainError('InvalidStateTransition', { reasonCode: 'CategoryRankingNotDraft' });
  if (target.score_count < 1)
    throw new DomainError('InvalidStateTransition', { reasonCode: 'CategoryRankingEmpty' });

  await sql`
    update category_ranking_revision
    set state='retired'
    where category_id=${target.category_id} and state='active'
  `.execute(tx);
  await sql`
    update category_ranking_revision
    set state='active',sealed_at=now(),activated_at=now()
    where id=${id}
  `.execute(tx);

  await audit(
    tx,
    actor,
    'category_ranking.activate',
    'CategoryRankingRevision',
    id,
    ['state'],
    reason,
  );
  return revisionView(
    requiredRow(
      (await sql<RevisionRow>`${revisionSelect} where r.id=${id}`.execute(tx)).rows[0],
    ),
  );
}
