import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { appendEvent, audit, value, type Schemas } from '../../foundation/records.js';
import { requireVersion, requiredRow, DomainError } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { normalizePaidPrice } from './money.js';
export async function provisionPricing(tx: TransactionContext): Promise<void> {
  await sql`insert into money_unit(id,currency_code,unit_code,scale,policy_reference) values(${randomUUID()},'IRR','rial',0,'DC35-06/consumer-price-v1') on conflict(currency_code,unit_code,scale) do nothing`.execute(
    tx,
  );
}
export async function lockPrices(tx: TransactionContext, skuIds: string[]): Promise<void> {
  if (skuIds.length)
    await sql`select id from price_timeline where sku_id in (${sql.join(skuIds)}) order by id for share`.execute(
      tx,
    );
}
export async function currentPrices(
  tx: TransactionContext,
  ids: string[],
): Promise<Schemas['PriceCurrent'][]> {
  if (!ids.length) return [];
  const rows = (
    await sql<{
      sku_id: string;
      timeline_id: string;
      version: string;
      revision_id: string;
      selling_minor: string | null;
      comparison_minor: string | null;
      valid_to: Date | null;
    }>`
    select t.sku_id,t.id timeline_id,t.version,t.selected_revision_id revision_id,p.selling_minor,p.comparison_minor,p.valid_to from price_timeline t
    left join price_period p on p.revision_id=t.selected_revision_id and p.valid_from<=now() and (p.valid_to is null or p.valid_to>now()) where t.sku_id in (${sql.join(ids)})`.execute(
      tx,
    )
  ).rows;
  const evaluatedAt = (
    await sql<{ t: Date }>`select now() as t`.execute(tx)
  ).rows[0]!.t.toISOString();
  const byId = new Map(rows.map((r) => [r.sku_id, r]));
  const asMoney = (v: string | null | undefined) =>
    v ? { minor: v, currency: 'IRR' as const, unit: 'rial' as const, scale: 0 as const } : null;
  return ids.map((skuId) => {
    const r = byId.get(skuId);
    return {
      skuId,
      timelineId: r?.timeline_id ?? null,
      version: r?.version ?? null,
      revisionId: r?.revision_id ?? null,
      evaluatedAt,
      state: r?.selling_minor ? 'priced' : 'unpriced',
      priceBasis: 'base_sellable',
      taxStatus: 'not_calculated',
      consumerPayable: null,
      selling: asMoney(r?.selling_minor),
      comparison: asMoney(r?.comparison_minor),
      validUntil: r?.valid_to?.toISOString() ?? null,
    };
  });
}

export async function pricingPolicy(tx: TransactionContext): Promise<Schemas['PricingPolicyView']> {
  const row = requiredRow(
    (
      await sql<{
        id: string;
      }>`select id from money_unit where currency_code='IRR' and unit_code='rial' and scale=0`.execute(
        tx,
      )
    ).rows[0],
  );
  return {
    moneyUnitId: row.id,
    money: { currency: 'IRR', unit: 'rial', scale: 0 },
    financePolicyVersion: 'consumer-price-v1',
    acceptedInputUnits: ['irr', 'toman'],
    roundingMode: 'ROUND_HALF_UP',
    roundingQuantumIrr: '10',
    taxStatus: 'not_calculated',
  };
}
export async function currentPrice(
  tx: TransactionContext,
  skuId: string,
): Promise<Schemas['PriceCurrent']> {
  const result = (
    await sql<{
      timeline_id: string;
      version: string;
      revision_id: string;
      selling_minor: string | null;
      comparison_minor: string | null;
      valid_to: Date | null;
    }>`select t.id as timeline_id,t.version,t.selected_revision_id as revision_id,p.selling_minor,p.comparison_minor,p.valid_to
     from price_timeline t left join price_period p on p.revision_id=t.selected_revision_id and p.valid_from<=now() and (p.valid_to is null or p.valid_to>now()) where t.sku_id=${skuId}`.execute(
      tx,
    )
  ).rows[0];
  const evaluatedAt = (
    await sql<{ t: Date }>`select now() as t`.execute(tx)
  ).rows[0]!.t.toISOString();
  const asMoney = (v: string | null | undefined) =>
    v ? { minor: v, currency: 'IRR' as const, unit: 'rial' as const, scale: 0 as const } : null;
  return {
    skuId,
    timelineId: result?.timeline_id ?? null,
    version: result?.version ?? null,
    revisionId: result?.revision_id ?? null,
    evaluatedAt,
    state: result?.selling_minor ? 'priced' : 'unpriced',
    priceBasis: 'base_sellable',
    taxStatus: 'not_calculated',
    consumerPayable: null,
    selling: asMoney(result?.selling_minor),
    comparison: asMoney(result?.comparison_minor),
    validUntil: result?.valid_to?.toISOString() ?? null,
  };
}
export async function timelineSku(tx: TransactionContext, id: string): Promise<string> {
  return requiredRow(
    (await sql<{ sku_id: string }>`select sku_id from price_timeline where id=${id}`.execute(tx))
      .rows[0],
  ).sku_id;
}
export async function pricingNow(tx: TransactionContext): Promise<string> {
  return (await sql<{ t: Date }>`select now() as t`.execute(tx)).rows[0]!.t.toISOString();
}

export async function setPrice(
  tx: TransactionContext,
  actor: Actor,
  skuId: string,
  timelineId: string | null,
  expected: string | undefined,
  input: Schemas['PriceTimelineWrite'],
): Promise<Schemas['PriceCurrent']> {
  const policy = await pricingPolicy(tx);
  if (
    input.moneyUnitId !== policy.moneyUnitId ||
    input.financePolicyVersion !== policy.financePolicyVersion
  )
    throw new DomainError('ValidationError');
  const clock = (await sql<{ t: Date }>`select now() as t`.execute(tx)).rows[0]!.t;
  if (input.periods.length < 1 || input.periods.length > 50)
    throw new DomainError('ValidationError');
  const prepared = input.periods.map((period) => {
    const validFrom = new Date(period.validFrom);
    const validTo = period.validTo ? new Date(period.validTo) : null;
    if (
      Number.isNaN(validFrom.getTime()) ||
      (validTo && Number.isNaN(validTo.getTime())) ||
      (validTo && validTo <= validFrom)
    )
      throw new DomainError('ValidationError');
    const selling = normalizePaidPrice(period.selling);
    const comparison = period.comparison ? normalizePaidPrice(period.comparison) : null;
    if (comparison && BigInt(comparison.minor) < BigInt(selling.minor))
      throw new DomainError('ValidationError');
    return { period, validFrom, validTo, selling, comparison };
  });
  for (let index = 1; index < prepared.length; index += 1) {
    const previous = prepared[index - 1]!;
    const current = prepared[index]!;
    if (
      current.validFrom <= previous.validFrom ||
      previous.validTo === null ||
      previous.validTo > current.validFrom
    )
      throw new DomainError('ValidationError', { reasonCode: 'OverlappingPricePeriods' });
  }
  if (prepared.every((item) => item.validFrom > clock))
    throw new DomainError('ValidationError', { reasonCode: 'CurrentPriceRequired' });
  let version = '1';
  const id = timelineId ?? randomUUID();
  if (timelineId) {
    const row = requiredRow(
      (
        await sql<{
          sku_id: string;
          version: string;
        }>`select sku_id,version from price_timeline where id=${timelineId} for update`.execute(tx)
      ).rows[0],
    );
    skuId = row.sku_id;
    requireVersion(row.version, expected);
    version = (BigInt(row.version) + 1n).toString();
  } else
    await sql`insert into price_timeline(id,sku_id,money_unit_id,created_by,updated_by) values(${id},${skuId},${input.moneyUnitId},${actor.principalId},${actor.principalId})`.execute(
      tx,
    );
  const revision = randomUUID();
  await sql`insert into price_revision(id,timeline_id,revision_number,reason,finance_policy_version,actor_principal_id,operation_id,request_id)
    values(${revision},${id},${version},${input.reason},'consumer-price-v1',${actor.principalId},${actor.operationId},${actor.requestId})`.execute(
    tx,
  );
  for (const item of prepared)
    await sql`insert into price_period(id,revision_id,valid_from,valid_to,selling_minor,comparison_minor,input_selling_text,input_selling_unit,input_comparison_text,input_comparison_unit,rounding_policy_version)
      values(${randomUUID()},${revision},${item.validFrom.toISOString()},${item.validTo?.toISOString() ?? null},${item.selling.minor},${item.comparison?.minor ?? null},${item.period.selling.amount},${item.period.selling.unit},${item.period.comparison?.amount ?? null},${item.period.comparison?.unit ?? null},'consumer-price-v1')`.execute(
      tx,
    );
  await sql`update price_timeline set selected_revision_id=${revision},version=${version},updated_at=now(),updated_by=${actor.principalId} where id=${id}`.execute(
    tx,
  );
  await audit(
    tx,
    actor,
    'pricing.change',
    'PriceTimeline',
    id,
    ['selected_revision'],
    input.reason,
  );
  await appendEvent(tx, actor, 'pricing.sku.changed.v1', 'PriceTimeline', id, version, {
    timelineId: id,
    skuId,
    timelineVersion: version,
    selectedRevisionId: revision,
  });
  return currentPrice(tx, skuId);
}
export async function priceHistory(
  tx: TransactionContext,
  id: string,
  query: Record<string, unknown>,
  cursor: ReturnType<typeof import('../../foundation/cursor.js').cursorCodec>,
): Promise<Schemas['PriceRevisionPage']> {
  const position = cursor.decode(query['cursor']),
    limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
  const items = await value<Schemas['PriceRevision'][]>(
    tx,
    sql`select coalesce(jsonb_agg(v order by n desc),'[]'::jsonb) as value from
    (select r.revision_number n,jsonb_build_object('id',r.id,'timelineId',r.timeline_id,'revisionNumber',r.revision_number::text,
      'recordedAt',r.recorded_at,'reason',r.reason,'actorId',r.actor_principal_id,'financePolicyVersion',r.finance_policy_version,
      'periods',(select jsonb_agg(jsonb_build_object('id',p.id,'validFrom',p.valid_from,'validTo',p.valid_to,
      'selling',jsonb_build_object('minor',p.selling_minor::text,'currency','IRR','unit','rial','scale',0),
      'comparison',case when p.comparison_minor is null then null else jsonb_build_object('minor',p.comparison_minor::text,'currency','IRR','unit','rial','scale',0) end,
      'inputSelling',jsonb_build_object('amount',p.input_selling_text,'unit',p.input_selling_unit),'inputComparison',case when p.input_comparison_text is null then null else jsonb_build_object('amount',p.input_comparison_text,'unit',p.input_comparison_unit) end,
      'roundingPolicyVersion',p.rounding_policy_version)) from price_period p where p.revision_id=r.id)) v
     from price_revision r where timeline_id=${id} ${position ? sql`and revision_number<${position.sort}::bigint` : sql``} order by revision_number desc limit ${limit + 1}) revisions`,
  );
  const selected = items.slice(0, limit),
    last = selected.at(-1),
    hasNextPage = items.length > limit;
  return {
    items: selected,
    pageInfo: {
      nextCursor:
        hasNextPage && last ? cursor.encode({ id: last.id, sort: last.revisionNumber }) : null,
      hasNextPage,
    },
  };
}

export async function schedulePrice(
  tx: TransactionContext,
  actor: Actor,
  timelineId: string,
  expected: string | undefined,
  input: Schemas['PriceScheduleWrite'],
): Promise<Schemas['PriceCurrent']> {
  const current = await currentPrice(tx, input.skuId);
  if (
    current.timelineId !== timelineId ||
    current.version !== expected ||
    !current.selling ||
    current.state !== 'priced'
  )
    throw new DomainError('PreconditionFailed');
  const clock = (await sql<{ t: Date }>`select now() as t`.execute(tx)).rows[0]!.t;
  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime()) || startsAt <= clock)
    throw new DomainError('ValidationError', { reasonCode: 'FutureStartRequired' });
  const policy = await pricingPolicy(tx);
  const currentComparison = current.comparison
    ? { amount: current.comparison.minor, unit: 'irr' as const }
    : undefined;
  const nextComparison = input.comparisonToman
    ? { amount: input.comparisonToman, unit: 'toman' as const }
    : undefined;
  return setPrice(tx, actor, input.skuId, timelineId, expected, {
    moneyUnitId: policy.moneyUnitId,
    financePolicyVersion: policy.financePolicyVersion,
    periods: [
      {
        validFrom: clock.toISOString(),
        validTo: startsAt.toISOString(),
        selling: { amount: current.selling.minor, unit: 'irr' },
        ...(currentComparison ? { comparison: currentComparison } : {}),
      },
      {
        validFrom: startsAt.toISOString(),
        selling: { amount: input.sellingToman, unit: 'toman' },
        ...(nextComparison ? { comparison: nextComparison } : {}),
      },
    ],
    reason: input.reason,
  });
}

export async function pricingControl(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: ReturnType<typeof import('../../foundation/cursor.js').cursorCodec>,
): Promise<Schemas['PricingControlPage']> {
  const position = cursor.decode(query['cursor']);
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const scheduledOnly = query['scheduledOnly'] === 'true';
  const rows = (
    await sql<{
      timeline_id: string;
      version: string;
      revision_id: string;
      sku_id: string;
      sku_code: string;
      product_id: string;
      product_title: string;
      current_selling: string | null;
      current_comparison: string | null;
      current_valid_to: Date | null;
      next_valid_from: Date | null;
      next_selling: string | null;
      next_comparison: string | null;
      revision_count: number;
      updated_at: Date;
    }>`select t.id timeline_id,t.version::text,t.selected_revision_id revision_id,
      s.id sku_id,s.code sku_code,p.id product_id,p.title product_title,
      cur.selling_minor::text current_selling,cur.comparison_minor::text current_comparison,
      cur.valid_to current_valid_to,nxt.valid_from next_valid_from,
      nxt.selling_minor::text next_selling,nxt.comparison_minor::text next_comparison,
      (select count(*)::int from price_revision r where r.timeline_id=t.id) revision_count,
      t.updated_at
      from price_timeline t
      join sku s on s.id=t.sku_id
      join product p on p.id=s.product_id
      left join lateral (
        select selling_minor,comparison_minor,valid_to
        from price_period pp
        where pp.revision_id=t.selected_revision_id
          and pp.valid_from<=now() and (pp.valid_to is null or pp.valid_to>now())
        order by pp.valid_from desc limit 1
      ) cur on true
      left join lateral (
        select valid_from,selling_minor,comparison_minor
        from price_period pp
        where pp.revision_id=t.selected_revision_id and pp.valid_from>now()
        order by pp.valid_from asc limit 1
      ) nxt on true
      where (${q}='' or p.title ilike '%' || ${q} || '%' or s.code ilike '%' || ${q} || '%')
        and (${scheduledOnly}=false or nxt.valid_from is not null)
        ${position ? sql`and (t.updated_at,t.id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``}
      order by t.updated_at desc,t.id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  const hasNextPage = rows.length > limit;
  const totals = (
    await sql<{ count: number; scheduled_count: number; unpriced_count: number }>`
      select count(*)::int count,
        count(*) filter (where exists (
          select 1 from price_period pp
          where pp.revision_id=t.selected_revision_id and pp.valid_from>now()
        ))::int scheduled_count,
        count(*) filter (where not exists (
          select 1 from price_period pp
          where pp.revision_id=t.selected_revision_id
            and pp.valid_from<=now() and (pp.valid_to is null or pp.valid_to>now())
        ))::int unpriced_count
      from price_timeline t
    `.execute(tx)
  ).rows[0] ?? { count: 0, scheduled_count: 0, unpriced_count: 0 };
  return {
    items: visible.map((row) => ({
      timelineId: row.timeline_id,
      version: row.version,
      revisionId: row.revision_id,
      skuId: row.sku_id,
      skuCode: row.sku_code,
      productId: row.product_id,
      productTitle: row.product_title,
      currentSellingRial: row.current_selling,
      currentComparisonRial: row.current_comparison,
      currentValidTo: row.current_valid_to?.toISOString() ?? null,
      scheduledAt: row.next_valid_from?.toISOString() ?? null,
      scheduledSellingRial: row.next_selling,
      scheduledComparisonRial: row.next_comparison,
      revisionCount: row.revision_count,
    })),
    count: totals.count,
    scheduledCount: totals.scheduled_count,
    unpricedCount: totals.unpriced_count,
    pageInfo: {
      nextCursor:
        hasNextPage && last
          ? cursor.encode({ id: last.timeline_id, sort: last.updated_at.toISOString() })
          : null,
      hasNextPage,
    },
  };
}
