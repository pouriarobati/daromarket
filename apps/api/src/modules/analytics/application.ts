import { sql } from 'kysely';
import type { Schemas } from '../../foundation/records.js';
import { DomainError } from '../../foundation/domain-error.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import { analyticsPath, analyticsProperties } from './privacy.js';

const MAX_FUTURE_MS = 5 * 60 * 1000;
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

function validateOccurredAt(value: string): Date {
  const occurredAt = new Date(value);
  const timestamp = occurredAt.getTime();
  const current = Date.now();
  if (
    !Number.isFinite(timestamp) ||
    timestamp > current + MAX_FUTURE_MS ||
    timestamp < current - MAX_AGE_MS
  )
    throw new DomainError('ValidationError', { reasonCode: 'AnalyticsEventTimeInvalid' });
  return occurredAt;
}

export async function recordStorefrontEvents(
  tx: TransactionContext,
  input: Schemas['StorefrontAnalyticsEventBatch'],
): Promise<Schemas['StorefrontAnalyticsAccepted']> {
  let accepted = 0;
  for (const event of input.events) {
    const occurredAt = validateOccurredAt(event.occurredAt);
    const result = await sql<{ id: string }>`
      insert into storefront_analytics_event(
        id,event_type,session_id,resource_id,path,properties,occurred_at
      ) values(
        ${event.eventId},${event.eventType},${event.sessionId},${event.resourceId},
        ${analyticsPath(event.path)},${JSON.stringify(analyticsProperties(event.properties))}::jsonb,${occurredAt}
      )
      on conflict(id) do nothing
      returning id
    `.execute(tx);
    accepted += result.rows.length;
  }
  return { accepted };
}
