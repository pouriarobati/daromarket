import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import type { Schemas } from '../../foundation/records.js';

type Event = Schemas['ErrorMonitorEvent'];
type Source = 'api' | 'storefront' | 'admin';
export const browserErrorCodes = [
  'JsException',
  'PromiseRejection',
  'RenderFailure',
  'ApiRequestFailed',
] as const;

export function fingerprint(source: Source, category: string, code: string, route: string): string {
  return createHash('sha256').update([source, category, code, route].join('|')).digest('hex');
}

export async function recordBrowserErrors(
  tx: TransactionContext,
  source: 'storefront' | 'admin',
  events: Event[],
): Promise<{ accepted: number }> {
  if (events.length < 1 || events.length > 5) throw new DomainError('ValidationError');
  let accepted = 0;
  for (const event of events) {
    if (!browserErrorCodes.includes(event.code as (typeof browserErrorCodes)[number]))
      throw new DomainError('ValidationError');
    const category =
      event.code === 'PromiseRejection'
        ? 'promise'
        : event.code === 'ApiRequestFailed'
          ? 'request'
          : event.code === 'RenderFailure'
            ? 'render'
            : 'javascript';
    const route = source === 'admin' ? 'admin' : event.routeClass;
    const result = await sql<{ id: string }>`
      insert into operational_error_event
        (id,source,category,code,route_class,device_class,release,fingerprint,request_id)
      values
        (${event.id},${source},${category},${event.code},${route},${event.deviceClass},
         ${event.release},${fingerprint(source, category, event.code, route)},${event.requestId ?? null})
      on conflict(id) do nothing returning id
    `.execute(tx);
    accepted += result.rows.length;
  }
  return { accepted };
}

export async function recordApiFailure(
  tx: TransactionContext,
  event: {
    requestId: string;
    traceId: string;
    routeClass: string;
    release: string;
    httpStatus: number;
  },
): Promise<void> {
  const category = event.httpStatus >= 500 ? 'server' : 'request';
  const code = 'Http' + event.httpStatus;
  const route =
    /^(cart|checkout|shipping|payment|account|search|product|category|brand|content)$/.test(
      event.routeClass,
    )
      ? event.routeClass
      : 'other';
  await sql`
    insert into operational_error_event
      (id,source,category,code,route_class,release,fingerprint,request_id,trace_id,http_status)
    values
      (${randomUUID()},'api',${category},${code},${route},${event.release},
       ${fingerprint('api', category, code, route)},${event.requestId},${event.traceId},${event.httpStatus})
  `.execute(tx);
}

export async function errorReport(
  tx: TransactionContext,
  query: Record<string, unknown>,
): Promise<Schemas['ErrorMonitorReport']> {
  const days = typeof query['days'] === 'number' ? query['days'] : 7;
  const source = typeof query['source'] === 'string' ? query['source'] : 'all';
  if (![1, 7, 30].includes(days) || !['all', 'api', 'storefront', 'admin'].includes(source))
    throw new DomainError('ValidationError');
  const filter = source === 'all' ? sql`` : sql`and source = ${source}`;
  const summaryRows = await sql<{ total: string; server: string; checkout: string }>`
    select count(*)::text total,
      count(*) filter(where http_status>=500)::text server,
      count(*) filter(where route_class in ('checkout','payment','shipping'))::text checkout
    from operational_error_event where received_at >= now() - make_interval(days => ${days})
      ${filter}
  `.execute(tx);
  const groups = await sql<{
    fingerprint: string;
    source: Source;
    category: string;
    code: string;
    route_class: string;
    device_class: string | null;
    release: string;
    http_status: number | null;
    sample_request_id: string | null;
    occurrences: string;
    first_seen: Date | string;
    last_seen: Date | string;
  }>`
    select fingerprint,source,category,code,route_class,
      (array_agg(device_class order by received_at desc))[1] device_class,
      (array_agg(release order by received_at desc))[1] release,
      (array_agg(http_status order by received_at desc))[1] http_status,
      (array_agg(request_id order by received_at desc))[1] sample_request_id,
      count(*)::text occurrences,min(received_at) first_seen,max(received_at) last_seen
    from operational_error_event where received_at >= now() - make_interval(days => ${days})
      ${filter}
    group by fingerprint,source,category,code,route_class
    order by max(received_at) desc, fingerprint
    limit 75
  `.execute(tx);
  const count = (value: string | undefined) => Number(value ?? '0');
  const summary = summaryRows.rows[0];
  return {
    windowDays: days as 1 | 7 | 30,
    total: count(summary?.total),
    serverFailures: count(summary?.server),
    checkoutRelated: count(summary?.checkout),
    issues: groups.rows.map((row) => ({
      fingerprint: row.fingerprint,
      source: row.source,
      category: row.category,
      code: row.code,
      routeClass: row.route_class,
      deviceClass: row.device_class,
      release: row.release,
      httpStatus: row.http_status,
      sampleRequestId: row.sample_request_id,
      occurrences: count(row.occurrences),
      firstSeen: new Date(row.first_seen).toISOString(),
      lastSeen: new Date(row.last_seen).toISOString(),
    })),
  };
}
