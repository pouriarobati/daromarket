import { DomainError } from '../../foundation/domain-error.js';

const MAX_FUTURE_MS = 5 * 60 * 1000;
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export function analyticsOccurredAt(value: string): Date {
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
