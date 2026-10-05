import { sql } from 'kysely';
import type { Schemas } from '../../foundation/records.js';
import { DomainError } from '../../foundation/domain-error.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import { analyticsOccurredAt } from './time.js';

const metrics: Schemas['StorefrontRumMetric'][] = [
  'lcp',
  'inp',
  'cls',
  'nav_ttfb',
  'nav_dom_interactive',
  'nav_load_complete',
];

const routeClasses = [
  'home',
  'category',
  'brand',
  'product',
  'search',
  'collection',
  'cart',
  'checkout',
  'account',
  'login',
  'content',
  'other',
] as const;

const deviceClasses = ['mobile', 'tablet', 'desktop'] as const;

function count(value: string | number | bigint | null | undefined): number {
  const result = Number(value ?? 0);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Unsafe RUM count');
  return result;
}

function decimal(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const result = Number(value);
  if (!Number.isFinite(result) || result < 0) throw new Error('Unsafe RUM metric');
  return Math.round(result * 10000) / 10000;
}

export function validateRumSample(sample: Schemas['StorefrontRumSample']): void {
  const core = sample.metric === 'lcp' || sample.metric === 'inp' || sample.metric === 'cls';
  if (core !== (sample.rating !== null))
    throw new DomainError('ValidationError', { reasonCode: 'RumRatingInvalid' });
  const maximum = sample.metric === 'cls' ? 100 : 600_000;
  if (!Number.isFinite(sample.value) || sample.value < 0 || sample.value > maximum)
    throw new DomainError('ValidationError', { reasonCode: 'RumValueInvalid' });
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(sample.release))
    throw new DomainError('ValidationError', { reasonCode: 'RumReleaseInvalid' });
}
export async function recordRumSamples(
  tx: TransactionContext,
  input: Schemas['StorefrontRumBatch'],
): Promise<Schemas['StorefrontRumAccepted']> {
  let accepted = 0;
  for (const sample of input.samples) {
    validateRumSample(sample);
    const occurredAt = analyticsOccurredAt(sample.occurredAt);
    const result = await sql<{ id: string }>`
      insert into storefront_rum_sample(
        id,session_id,metric,value,rating,route_class,device_class,navigation_type,
        release,occurred_at
      ) values(
        ${sample.sampleId},${sample.sessionId},${sample.metric},${sample.value},
        ${sample.rating},${sample.routeClass},${sample.deviceClass},
        ${sample.navigationType},${sample.release},${occurredAt}
      )
      on conflict(id) do nothing
      returning id
    `.execute(tx);
    accepted += result.rows.length;
  }
  return { accepted };
}

export async function rumReport(
  tx: TransactionContext,
  query: Record<string, unknown>,
): Promise<Schemas['RumReport']> {
  const days = typeof query['days'] === 'number' ? query['days'] : 7;
  if (![1, 7, 30].includes(days)) throw new DomainError('ValidationError');

  const routeClass = typeof query['routeClass'] === 'string' ? query['routeClass'] : 'all';
  if (routeClass !== 'all' && !routeClasses.includes(routeClass as (typeof routeClasses)[number]))
    throw new DomainError('ValidationError');

  const deviceClass = typeof query['deviceClass'] === 'string' ? query['deviceClass'] : 'all';
  if (
    deviceClass !== 'all' &&
    !deviceClasses.includes(deviceClass as (typeof deviceClasses)[number])
  )
    throw new DomainError('ValidationError');

  const release = typeof query['release'] === 'string' ? query['release'] : null;
  if (release !== null && !/^[A-Za-z0-9._-]{1,64}$/.test(release))
    throw new DomainError('ValidationError');

  const routeFilter = routeClass === 'all' ? sql`` : sql`and route_class=${routeClass}`;
  const deviceFilter = deviceClass === 'all' ? sql`` : sql`and device_class=${deviceClass}`;
  const releaseFilter = release === null ? sql`` : sql`and release=${release}`;
  const metricRows = (
    await sql<{
      metric: Schemas['StorefrontRumMetric'];
      sample_count: string;
      p75: string | number | null;
      good_rate_pct: string | number | null;
    }>`
      select metric,
        count(*)::text sample_count,
        (percentile_cont(0.75) within group(order by value))::text p75,
        case
          when count(*) filter(where rating is not null)=0 then null
          else round(
            100.0 * count(*) filter(where rating='good')
            / count(*) filter(where rating is not null),
            2
          )::text
        end good_rate_pct
      from storefront_rum_sample
      where occurred_at>=now()-make_interval(days=>${days})
        ${routeFilter} ${deviceFilter} ${releaseFilter}
      group by metric
    `.execute(tx)
  ).rows;

  const metricMap = new Map(metricRows.map((row) => [row.metric, row]));
  const summaries: Schemas['RumMetricSummary'][] = metrics.map((metric) => {
    const row = metricMap.get(metric);
    return {
      metric,
      sampleCount: count(row?.sample_count),
      p75: decimal(row?.p75),
      goodRatePct: decimal(row?.good_rate_pct),
    };
  });

  const releaseRows = (
    await sql<{ release: string }>`
      select release
      from storefront_rum_sample
      where occurred_at>=now()-make_interval(days=>${days})
      group by release
      order by max(occurred_at) desc,release
      limit 20
    `.execute(tx)
  ).rows;
  const breakdownRows = (
    await sql<{
      route_class: Schemas['StorefrontRumRouteClass'];
      device_class: Schemas['StorefrontRumDeviceClass'];
      release: string;
      lcp_samples: string;
      lcp_p75: string | number | null;
      inp_p75: string | number | null;
      cls_p75: string | number | null;
    }>`
      select route_class,device_class,release,
        count(*) filter(where metric='lcp')::text lcp_samples,
        (percentile_cont(0.75) within group(order by value)
          filter(where metric='lcp'))::text lcp_p75,
        (percentile_cont(0.75) within group(order by value)
          filter(where metric='inp'))::text inp_p75,
        (percentile_cont(0.75) within group(order by value)
          filter(where metric='cls'))::text cls_p75
      from storefront_rum_sample
      where occurred_at>=now()-make_interval(days=>${days})
        ${routeFilter} ${deviceFilter} ${releaseFilter}
      group by route_class,device_class,release
      order by count(*) filter(where metric='lcp') desc,route_class,device_class,release
      limit 100
    `.execute(tx)
  ).rows;

  return {
    windowDays: days as 1 | 7 | 30,
    releases: releaseRows.map((row) => row.release),
    metrics: summaries,
    breakdown: breakdownRows.map((row) => ({
      routeClass: row.route_class,
      deviceClass: row.device_class,
      release: row.release,
      lcpSamples: count(row.lcp_samples),
      lcpP75: decimal(row.lcp_p75),
      inpP75: decimal(row.inp_p75),
      clsP75: decimal(row.cls_p75),
    })),
  };
}
