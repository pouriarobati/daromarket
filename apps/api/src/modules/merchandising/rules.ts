import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError, requiredRow } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { resolveCollectionProductIds } from './application.js';

type ScopeType = 'category' | 'product_collection';
type RuleAction = 'pin' | 'boost';

type RevisionRow = {
  id: string;
  scope_type: ScopeType;
  scope_id: string;
  version: string;
  state: 'draft' | 'active' | 'retired';
  reason: string;
  activated_at: Date | null;
  created_at: Date;
  entry_count: number;
};

const revisionSelect = sql<RevisionRow>`
  select r.id,r.scope_type,r.scope_id,r.version::text,r.state,r.reason,r.activated_at,r.created_at,
    (select count(*)::int from merchandising_rule_entry e where e.revision_id=r.id) entry_count
  from merchandising_rule_revision r
`;

function revisionView(row: RevisionRow): Schemas['MerchandisingRuleRevisionView'] {
  return {
    id: row.id,
    scopeType: row.scope_type,
    scopeId: row.scope_id,
    version: row.version,
    state: row.state,
    reason: row.reason,
    activatedAt: row.activated_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    entryCount: row.entry_count,
  };
}

async function requireScope(
  tx: TransactionContext,
  scopeType: ScopeType,
  scopeId: string,
  lock = false,
): Promise<void> {
  if (scopeType === 'category') {
    const row = (
      await sql<{ id: string }>`
        select id from category
        where id=${scopeId} and status='active'
        ${lock ? sql`for update` : sql``}
      `.execute(tx)
    ).rows[0];
    if (!row) throw new DomainError('ResourceNotFound');
    return;
  }

  const row = (
    await sql<{ id: string }>`
      select id from product_collection
      where id=${scopeId} and status<>'archived'
      ${lock ? sql`for update` : sql``}
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
}

async function eligibleProducts(
  tx: TransactionContext,
  scopeType: ScopeType,
  scopeId: string,
  productIds: readonly string[],
): Promise<Set<string>> {
  if (!productIds.length) return new Set();

  if (scopeType === 'category') {
    const rows = (
      await sql<{ id: string }>`
        with recursive tree as (
          select id from category where id=${scopeId}
          union all
          select c.id from category c join tree t on c.parent_id=t.id
        )
        select distinct p.id
        from product p
        join product_category pc on pc.product_id=p.id
        where p.active
          and p.id in (${sql.join(productIds)})
          and pc.category_id in (select id from tree)
      `.execute(tx)
    ).rows;
    return new Set(rows.map((row) => row.id));
  }

  const resolved = await resolveCollectionProductIds(tx, scopeId, 5001);
  if (resolved.length > 5000)
    throw new DomainError('Conflict', { reasonCode: 'MerchandisingRuleScopeTooLarge' });
  const membership = new Set(resolved);
  return new Set(productIds.filter((id) => membership.has(id)));
}

function validateEntries(
  entries: Schemas['MerchandisingRuleEntryInput'][],
): Schemas['MerchandisingRuleEntryInput'][] {
  if (!entries.length || entries.length > 1000)
    throw new DomainError('ValidationError', { reasonCode: 'MerchandisingRuleEntryCountInvalid' });

  const products = new Set<string>();
  const pinPositions = new Set<number>();

  return entries.map((entry) => {
    if (products.has(entry.productId))
      throw new DomainError('ValidationError', { reasonCode: 'MerchandisingRuleDuplicateProduct' });
    products.add(entry.productId);

    if (entry.action === 'pin') {
      if (
        entry.position === null ||
        entry.position === undefined ||
        !Number.isInteger(entry.position) ||
        entry.position < 1 ||
        entry.position > 1000 ||
        entry.priority !== 0
      )
        throw new DomainError('ValidationError', { reasonCode: 'MerchandisingRulePinInvalid' });
      if (pinPositions.has(entry.position))
        throw new DomainError('ValidationError', {
          reasonCode: 'MerchandisingRuleDuplicatePinPosition',
        });
      pinPositions.add(entry.position);
    } else if (
      entry.action !== 'boost' ||
      entry.position !== null ||
      !Number.isInteger(entry.priority) ||
      entry.priority < -1000 ||
      entry.priority > 1000
    ) {
      throw new DomainError('ValidationError', { reasonCode: 'MerchandisingRuleBoostInvalid' });
    }

    return entry;
  });
}

export async function status(
  tx: TransactionContext,
  scopeType: ScopeType,
  scopeId: string,
): Promise<Schemas['MerchandisingRuleStatus']> {
  await requireScope(tx, scopeType, scopeId);

  const [revisions, active] = await Promise.all([
    sql<RevisionRow>`
      ${revisionSelect}
      where r.scope_type=${scopeType} and r.scope_id=${scopeId}
      order by r.version desc
      limit 20
    `
      .execute(tx)
      .then((result) => result.rows),
    sql<RevisionRow>`
      ${revisionSelect}
      where r.scope_type=${scopeType} and r.scope_id=${scopeId} and r.state='active'
      limit 1
    `
      .execute(tx)
      .then((result) => result.rows[0] ?? null),
  ]);
  const preview = active
    ? (
        await sql<{
          productId: string;
          title: string;
          action: RuleAction;
          position: number | null;
          priority: number;
        }>`
          select e.product_id "productId",p.title,e.action,e.position,e.priority
          from merchandising_rule_entry e
          join product p on p.id=e.product_id
          where e.revision_id=${active.id}
          order by
            case when e.action='pin' then 0 else 1 end,
            e.position asc nulls last,
            e.priority desc,
            e.product_id asc
          limit 100
        `.execute(tx)
      ).rows
    : [];

  return {
    scopeType,
    scopeId,
    precedence: ['pin', 'boost', 'underlying'],
    activeRevision: active ? revisionView(active) : null,
    revisions: revisions.map(revisionView),
    preview,
  };
}

export async function createRevision(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['MerchandisingRuleCreate'],
): Promise<Schemas['MerchandisingRuleRevisionView']> {
  const scopeType = input.scopeType;
  const scopeId = input.scopeId;
  const reason = input.reason.trim();
  if (!reason || reason.length > 1000)
    throw new DomainError('ValidationError', { reasonCode: 'MerchandisingRuleReasonInvalid' });

  await requireScope(tx, scopeType, scopeId, true);
  const entries = validateEntries(input.entries);
  const eligible = await eligibleProducts(
    tx,
    scopeType,
    scopeId,
    entries.map((entry) => entry.productId),
  );
  if (eligible.size !== entries.length)
    throw new DomainError('ValidationError', {
      reasonCode: 'MerchandisingRuleProductOutsideScope',
    });

  const nextVersion =
    (
      await sql<{ version: string }>`
        select (coalesce(max(version),0)+1)::text version
        from merchandising_rule_revision
        where scope_type=${scopeType} and scope_id=${scopeId}
      `.execute(tx)
    ).rows[0]?.version ?? '1';

  const id = randomUUID();
  await sql`
    insert into merchandising_rule_revision(
      id,scope_type,scope_id,version,state,reason,created_by,created_by_service_code
    ) values(
      ${id},${scopeType},${scopeId},${nextVersion}::bigint,'draft',${reason},
      ${actor.principalId},${actor.serviceCode}
    )
  `.execute(tx);

  const payload = JSON.stringify(entries);
  await sql`
    insert into merchandising_rule_entry(revision_id,product_id,action,position,priority)
    select
      ${id},
      input.product_id,
      input.action,
      input.position,
      input.priority
    from jsonb_to_recordset(${payload}::jsonb)
      as input(product_id uuid,action text,position integer,priority integer)
  `.execute(tx);

  await audit(
    tx,
    actor,
    'merchandising.rules.create',
    'MerchandisingRuleRevision',
    id,
    ['scopeType', 'scopeId', 'entries'],
    reason,
  );

  return revisionView(
    requiredRow((await sql<RevisionRow>`${revisionSelect} where r.id=${id}`.execute(tx)).rows[0]),
  );
}

export async function activateRevision(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  input: Schemas['MerchandisingRuleActivate'],
): Promise<Schemas['MerchandisingRuleRevisionView']> {
  const reason = input.reason.trim();
  if (!reason || reason.length > 1000)
    throw new DomainError('ValidationError', { reasonCode: 'MerchandisingRuleReasonInvalid' });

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
    throw new DomainError('InvalidStateTransition', {
      reasonCode: 'MerchandisingRuleRevisionNotDraft',
    });
  if (target.entry_count < 1)
    throw new DomainError('InvalidStateTransition', { reasonCode: 'MerchandisingRuleEmpty' });

  await requireScope(tx, target.scope_type, target.scope_id, true);

  const entryIds = (
    await sql<{ id: string }>`
      select product_id id from merchandising_rule_entry where revision_id=${id}
    `.execute(tx)
  ).rows.map((row) => row.id);
  const eligible = await eligibleProducts(tx, target.scope_type, target.scope_id, entryIds);
  if (eligible.size !== entryIds.length)
    throw new DomainError('Conflict', { reasonCode: 'MerchandisingRuleEligibilityChanged' });

  await sql`
    update merchandising_rule_revision
    set state='retired'
    where scope_type=${target.scope_type} and scope_id=${target.scope_id} and state='active'
  `.execute(tx);
  await sql`
    update merchandising_rule_revision
    set state='active',activated_at=now()
    where id=${id}
  `.execute(tx);

  await audit(
    tx,
    actor,
    'merchandising.rules.activate',
    'MerchandisingRuleRevision',
    id,
    ['state'],
    reason,
  );

  return revisionView(
    requiredRow((await sql<RevisionRow>`${revisionSelect} where r.id=${id}`.execute(tx)).rows[0]),
  );
}
