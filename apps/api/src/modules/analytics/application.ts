import { sql } from 'kysely';
import type { Schemas } from '../../foundation/records.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import { analyticsPath, analyticsProperties } from './privacy.js';
import { analyticsOccurredAt } from './time.js';

export async function recordStorefrontEvents(
  tx: TransactionContext,
  input: Schemas['StorefrontAnalyticsEventBatch'],
): Promise<Schemas['StorefrontAnalyticsAccepted']> {
  let accepted = 0;
  for (const event of input.events) {
    const occurredAt = analyticsOccurredAt(event.occurredAt);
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
