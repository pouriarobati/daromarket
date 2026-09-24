import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { appendEvent, audit, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import type { cursorCodec } from '../../foundation/cursor.js';
import { money, normalizePaidPrice, roundConsumerPrice, type Money } from '../pricing/money.js';
import {
  normalizeRequiredText,
  parseInstant,
  preferPromotion,
  promotionPhase,
  validatePromotionWindow,
  type PromotionStatus,
} from './policy.js';

type Status = PromotionStatus;
type EffectType = 'percentage' | 'fixed_amount';

interface CampaignRow {
  id: string;
  version: string;
  campaign_type: 'darotime';
  name: string;
  status: Status;
  effect_type: EffectType;
  percentage_bps: number | null;
  fixed_minor: string | null;
  starts_at: Date;
  ends_at: Date;
  retired_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface EffectiveRow extends CampaignRow {
  sku_id: string;
}

async function campaignRow(tx: TransactionContext, id: string, lock = false): Promise<CampaignRow> {
  return requiredRow(
    (
      await sql<CampaignRow>`select id,version::text,campaign_type,name,status,effect_type,
        percentage_bps,fixed_minor::text,starts_at,ends_at,retired_at,created_at,updated_at
        from promotion_campaign where id=${id} ${lock ? sql`for update` : sql``}`.execute(tx)
    ).rows[0],
  );
}
async function targetSkuIds(tx: TransactionContext, id: string): Promise<string[]> {
  return (
    await sql<{ sku_id: string }>`select sku_id from promotion_campaign_sku
      where promotion_id=${id} order by sku_id`.execute(tx)
  ).rows.map((row) => row.sku_id);
}

function phase(row: CampaignRow, at = new Date()): Schemas['PromotionAdmin']['phase'] {
  return promotionPhase(row.status, row.starts_at, row.ends_at, at);
}

function asMoney(value: string | null): Money | null {
  return value === null ? null : money(BigInt(value));
}
async function toAdmin(
  tx: TransactionContext,
  row: CampaignRow,
  at = new Date(),
): Promise<Schemas['PromotionAdmin']> {
  return {
    id: row.id,
    version: row.version,
    campaignType: row.campaign_type,
    name: row.name,
    status: row.status,
    phase: phase(row, at),
    effectType: row.effect_type,
    percentageBps: row.percentage_bps,
    fixedAmount: asMoney(row.fixed_minor),
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    skuIds: await targetSkuIds(tx, row.id),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}
function uniqueSkuIds(values: readonly string[]): string[] {
  if (!values.length || values.length > 500 || new Set(values).size !== values.length)
    throw new DomainError('ValidationError');
  return [...values];
}

async function assertSkus(tx: TransactionContext, skuIds: readonly string[]): Promise<void> {
  const rows = (
    await sql<{ id: string }>`select id from sku where id in (${sql.join(skuIds)})`.execute(tx)
  ).rows;
  if (rows.length !== skuIds.length) throw new DomainError('ResourceNotFound');
}
function normalizedEffect(input: Schemas['PromotionWrite']): {
  percentageBps: number | null;
  fixedMinor: string | null;
} {
  if (input.effectType === 'percentage') {
    if (
      input.percentageBps === null ||
      input.percentageBps < 1 ||
      input.percentageBps > 9900 ||
      input.fixedAmount !== null
    )
      throw new DomainError('ValidationError');
    return { percentageBps: input.percentageBps, fixedMinor: null };
  }
  if (input.percentageBps !== null || input.fixedAmount === null)
    throw new DomainError('ValidationError');
  return { percentageBps: null, fixedMinor: normalizePaidPrice(input.fixedAmount).minor };
}

async function replaceTargets(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  skuIds: readonly string[],
): Promise<void> {
  await assertSkus(tx, skuIds);
  await sql`delete from promotion_campaign_sku where promotion_id=${id}`.execute(tx);
  for (const skuId of skuIds)
    await sql`insert into promotion_campaign_sku(promotion_id,sku_id,assigned_by)
      values(${id},${skuId},${actor.principalId})`.execute(tx);
}

async function recordRevision(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  version: string,
  reason: string,
): Promise<void> {
  const row = await campaignRow(tx, id);
  const snapshot = {
    campaignType: row.campaign_type,
    name: row.name,
    status: row.status,
    effectType: row.effect_type,
    percentageBps: row.percentage_bps,
    fixedMinor: row.fixed_minor,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    skuIds: await targetSkuIds(tx, id),
  };
  await sql`insert into promotion_revision(
    id,promotion_id,revision_number,snapshot,reason,actor_principal_id,operation_id,request_id
  ) values(
    ${randomUUID()},${id},${version},${JSON.stringify(snapshot)}::jsonb,${reason},
    ${actor.principalId},${actor.operationId},${actor.requestId}
  )`.execute(tx);
}

async function changed(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  version: string,
  code: string,
): Promise<void> {
  await appendEvent(tx, actor, 'promotion.campaign.changed.v1', 'PromotionCampaign', id, version, {
    promotionId: id,
    promotionVersion: version,
    changeCode: code,
  });
}
export async function getPromotion(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['PromotionAdmin']> {
  return toAdmin(tx, await campaignRow(tx, id));
}

export async function createPromotion(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['PromotionWrite'],
): Promise<Schemas['PromotionAdmin']> {
  validatePromotionWindow(input.startsAt, input.endsAt);
  const skuIds = uniqueSkuIds(input.skuIds);
  const effect = normalizedEffect(input);
  const name = normalizeRequiredText(input.name, 200);
  const reason = normalizeRequiredText(input.reason, 500);
  const id = randomUUID();
  await assertSkus(tx, skuIds);
  await sql`insert into promotion_campaign(
    id,campaign_type,name,effect_type,percentage_bps,fixed_minor,starts_at,ends_at,created_by,updated_by
  ) values(
    ${id},'darotime',${name},${input.effectType},${effect.percentageBps},
    ${effect.fixedMinor},${input.startsAt},${input.endsAt},${actor.principalId},${actor.principalId}
  )`.execute(tx);
  await replaceTargets(tx, actor, id, skuIds);
  await recordRevision(tx, actor, id, '1', reason);
  await audit(
    tx,
    actor,
    'promotion.campaign.create',
    'PromotionCampaign',
    id,
    ['identity', 'effect', 'window', 'targets'],
    reason,
  );
  await changed(tx, actor, id, '1', 'created');
  return getPromotion(tx, id);
}

export async function updatePromotion(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['PromotionWrite'],
): Promise<Schemas['PromotionAdmin']> {
  const before = await campaignRow(tx, id, true);
  requireVersion(before.version, expected);
  if (before.status === 'retired') throw new DomainError('InvalidStateTransition');
  validatePromotionWindow(input.startsAt, input.endsAt);
  const skuIds = uniqueSkuIds(input.skuIds);
  const effect = normalizedEffect(input);
  const name = normalizeRequiredText(input.name, 200);
  const reason = normalizeRequiredText(input.reason, 500);
  await assertSkus(tx, skuIds);
  const version = (BigInt(before.version) + 1n).toString();
  await sql`update promotion_campaign set
    name=${name},effect_type=${input.effectType},
    percentage_bps=${effect.percentageBps},fixed_minor=${effect.fixedMinor},
    starts_at=${input.startsAt},ends_at=${input.endsAt},
    version=${version},updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  await replaceTargets(tx, actor, id, skuIds);
  await recordRevision(tx, actor, id, version, reason);
  await audit(
    tx,
    actor,
    'promotion.campaign.update',
    'PromotionCampaign',
    id,
    ['identity', 'effect', 'window', 'targets'],
    reason,
  );
  await changed(tx, actor, id, version, 'updated');
  return getPromotion(tx, id);
}
export async function activatePromotion(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['PromotionAdmin']> {
  const before = await campaignRow(tx, id, true);
  requireVersion(before.version, expected);
  if (before.status !== 'draft') throw new DomainError('InvalidStateTransition');
  const now = (await sql<{ now: Date }>`select now() as now`.execute(tx)).rows[0]!.now;
  if (before.ends_at <= now) throw new DomainError('InvalidStateTransition');
  const normalizedReason = normalizeRequiredText(reason, 500);
  const version = (BigInt(before.version) + 1n).toString();
  await sql`update promotion_campaign set status='active',version=${version},
    updated_at=now(),updated_by=${actor.principalId} where id=${id}`.execute(tx);
  await recordRevision(tx, actor, id, version, normalizedReason);
  await audit(
    tx,
    actor,
    'promotion.campaign.activate',
    'PromotionCampaign',
    id,
    ['status'],
    normalizedReason,
  );
  await changed(tx, actor, id, version, 'activated');
  return getPromotion(tx, id);
}

export async function retirePromotion(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['PromotionAdmin']> {
  const before = await campaignRow(tx, id, true);
  requireVersion(before.version, expected);
  if (before.status === 'retired') throw new DomainError('InvalidStateTransition');
  const normalizedReason = normalizeRequiredText(reason, 500);
  const version = (BigInt(before.version) + 1n).toString();
  await sql`update promotion_campaign set status='retired',retired_at=now(),version=${version},
    updated_at=now(),updated_by=${actor.principalId} where id=${id}`.execute(tx);
  await recordRevision(tx, actor, id, version, normalizedReason);
  await audit(
    tx,
    actor,
    'promotion.campaign.retire',
    'PromotionCampaign',
    id,
    ['status'],
    normalizedReason,
  );
  await changed(tx, actor, id, version, 'retired');
  return getPromotion(tx, id);
}

export async function listPromotions(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: ReturnType<typeof cursorCodec>,
): Promise<Schemas['PromotionAdminPage']> {
  const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
  const search = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const rawStatus = query['status'];
  const status = typeof rawStatus === 'string' ? rawStatus : undefined;
  if (rawStatus !== undefined && status === undefined) throw new DomainError('ValidationError');
  if (status !== undefined && !['draft', 'active', 'retired'].includes(status))
    throw new DomainError('ValidationError');
  const position = cursor.decode(query['cursor']);
  const rows = (
    await sql<CampaignRow>`select id,version::text,campaign_type,name,status,effect_type,
      percentage_bps,fixed_minor::text,starts_at,ends_at,retired_at,created_at,updated_at
      from promotion_campaign
      where (${search}='' or name ilike ${'%' + search + '%'})
      ${status ? sql`and status=${status}` : sql``}
      ${position ? sql`and (updated_at,id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``}
      order by updated_at desc,id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  const selected = rows.slice(0, limit);
  const last = selected.at(-1);
  return {
    items: await Promise.all(selected.map((row) => toAdmin(tx, row))),
    pageInfo: {
      hasNextPage: rows.length > limit,
      nextCursor:
        rows.length > limit && last
          ? cursor.encode({ id: last.id, sort: last.updated_at.toISOString() })
          : null,
    },
  };
}
function effectFor(row: EffectiveRow, base: bigint): Schemas['PromotionEffect'] | null {
  let effective: bigint;
  if (row.effect_type === 'percentage') {
    const bps = BigInt(row.percentage_bps!);
    effective = roundConsumerPrice({ numerator: base * (10000n - bps), denominator: 10000n });
  } else {
    effective = base - BigInt(row.fixed_minor!);
  }
  if (effective <= 0n || effective >= base) return null;
  const discount = base - effective;
  return {
    promotionId: row.id,
    campaignType: 'darotime',
    label: 'داروتایم',
    campaignName: row.name,
    effectType: row.effect_type,
    percentageBps: row.percentage_bps,
    discountAmount: money(discount),
    effectiveSelling: money(effective),
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
  };
}

export async function effectivePromotions(
  tx: TransactionContext,
  prices: readonly { skuId: string; selling: Money | null }[],
  evaluatedAt: string,
): Promise<Map<string, Schemas['PromotionEffect']>> {
  const skuIds = prices.flatMap((item) => (item.selling ? [item.skuId] : []));
  if (!skuIds.length) return new Map();
  const at = parseInstant(evaluatedAt);
  const rows = (
    await sql<EffectiveRow>`select c.id,c.version::text,c.campaign_type,c.name,c.status,c.effect_type,
      c.percentage_bps,c.fixed_minor::text,c.starts_at,c.ends_at,c.retired_at,c.created_at,c.updated_at,t.sku_id
      from promotion_campaign c join promotion_campaign_sku t on t.promotion_id=c.id
      where c.status='active' and c.starts_at<=${at} and c.ends_at>${at}
        and t.sku_id in (${sql.join(skuIds)})`.execute(tx)
  ).rows;
  const bases = new Map(
    prices.flatMap((item) =>
      item.selling ? [[item.skuId, BigInt(item.selling.minor)] as const] : [],
    ),
  );
  const best = new Map<string, Schemas['PromotionEffect']>();
  for (const row of rows) {
    const base = bases.get(row.sku_id);
    if (base === undefined) continue;
    const effect = effectFor(row, base);
    if (!effect) continue;
    const current = best.get(row.sku_id);
    if (
      preferPromotion(
        current
          ? {
              promotionId: current.promotionId,
              effectiveSellingMinor: current.effectiveSelling.minor,
              endsAt: current.endsAt,
            }
          : undefined,
        {
          promotionId: effect.promotionId,
          effectiveSellingMinor: effect.effectiveSelling.minor,
          endsAt: effect.endsAt,
        },
      )
    )
      best.set(row.sku_id, effect);
  }
  return best;
}
