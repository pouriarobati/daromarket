'use client';

import { useEffect } from 'react';

interface Props {
  normalizedQuery: string;
  queryState: 'results' | 'no_results' | 'empty';
  resultCount: number;
  filters: Record<string, string | boolean>;
}

export function SearchTelemetry({ normalizedQuery, queryState, resultCount, filters }: Props) {
  useEffect(() => {
    if (!normalizedQuery || queryState === 'empty') return;
    const controller = new AbortController();
    void fetch('/api/v1/storefront/search/events/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        eventId: crypto.randomUUID(),
        normalizedQuery: '[redacted]',
        queryState,
        resultCount,
        filters: {},
      }),
      signal: controller.signal,
      keepalive: true,
    }).catch(() => undefined);
    return () => controller.abort();
  }, [normalizedQuery, queryState, resultCount, JSON.stringify(filters)]);
  return null;
}
