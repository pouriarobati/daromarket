'use client';

import { useEffect } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';

type Event = components['schemas']['StorefrontAnalyticsEvent'];
type EventType = Event['eventType'];
type PropertyValue = string | number | boolean;

const SESSION_KEY = 'daromarket.analytics.session';
const impressionSeen = new Set<string>();
let queue: Event[] = [];
let flushTimer: number | undefined;
let flushing = false;

function sessionId(): string {
  const current = sessionStorage.getItem(SESSION_KEY);
  if (
    current &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(current)
  )
    return current;
  const value = crypto.randomUUID();
  sessionStorage.setItem(SESSION_KEY, value);
  return value;
}

function safePath(): string {
  return window.location.pathname + window.location.search;
}

async function flush(): Promise<void> {
  if (flushing || !queue.length) return;
  flushing = true;
  const events = queue.splice(0, 25);
  try {
    await browserCommerceClient().call('storefront.analytics.events', { body: { events } });
  } catch {
    queue = [...events, ...queue].slice(0, 100);
  } finally {
    flushing = false;
    if (queue.length) scheduleFlush();
  }
}

function scheduleFlush(): void {
  if (flushTimer !== undefined) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = undefined;
    void flush();
  }, 350);
}

export function trackStorefrontEvent(
  eventType: EventType,
  options: {
    resourceId?: string | null;
    properties?: Record<string, PropertyValue>;
    path?: string;
  } = {},
): void {
  queue.push({
    eventId: crypto.randomUUID(),
    sessionId: sessionId(),
    eventType,
    resourceId: options.resourceId ?? null,
    path: options.path ?? safePath(),
    properties: options.properties ?? {},
    occurredAt: new Date().toISOString(),
  });
  if (queue.length >= 10) void flush();
  else scheduleFlush();
}

function metadata(element: HTMLElement): {
  resourceId: string | null;
  properties: Record<string, PropertyValue>;
} {
  const properties: Record<string, PropertyValue> = {};
  if (element.dataset.analyticsLabel)
    properties.label = element.dataset.analyticsLabel.slice(0, 300);
  if (element.dataset.analyticsPosition) {
    const position = Number(element.dataset.analyticsPosition);
    if (Number.isSafeInteger(position) && position >= 0) properties.position = position;
  }
  if (element.dataset.analyticsContext)
    properties.context = element.dataset.analyticsContext.slice(0, 300);
  return {
    resourceId: element.dataset.analyticsResourceId || null,
    properties,
  };
}

function isEventType(value: string | undefined): value is EventType {
  return (
    value === 'page_view' ||
    value === 'product_impression' ||
    value === 'product_click' ||
    value === 'product_view' ||
    value === 'add_to_cart' ||
    value === 'remove_from_cart' ||
    value === 'cart_view' ||
    value === 'checkout_start' ||
    value === 'checkout_step' ||
    value === 'purchase' ||
    value === 'promotion_impression' ||
    value === 'promotion_click' ||
    value === 'collection_impression' ||
    value === 'collection_click' ||
    value === 'search_result_click'
  );
}

export function StorefrontAnalytics({ currentPath }: { currentPath?: string | undefined }) {
  useEffect(() => {
    trackStorefrontEvent('page_view', {
      properties: { route: currentPath || window.location.pathname },
    });
  }, [currentPath]);

  useEffect(() => {
    const root = document.documentElement;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.5) continue;
          const element = entry.target as HTMLElement;
          const eventType = element.dataset.analyticsImpression;
          if (!isEventType(eventType)) continue;
          const key =
            eventType +
            ':' +
            (element.dataset.analyticsResourceId || element.dataset.analyticsKey || 'anonymous');
          if (impressionSeen.has(key)) {
            observer.unobserve(element);
            continue;
          }
          impressionSeen.add(key);
          trackStorefrontEvent(eventType, metadata(element));
          observer.unobserve(element);
        }
      },
      { threshold: [0.5] },
    );

    const observe = () => {
      root.querySelectorAll<HTMLElement>('[data-analytics-impression]').forEach((element) => {
        if (element.dataset.analyticsObserved === 'true') return;
        element.dataset.analyticsObserved = 'true';
        observer.observe(element);
      });
    };
    observe();
    const mutation = new MutationObserver(observe);
    mutation.observe(root, { childList: true, subtree: true });

    const click = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      let target: HTMLElement | null = event.target.closest<HTMLElement>('[data-analytics-click]');
      while (target) {
        const eventType = target.dataset.analyticsClick;
        if (isEventType(eventType)) trackStorefrontEvent(eventType, metadata(target));
        const secondaryEventType = target.dataset.analyticsClickSecondary;
        if (isEventType(secondaryEventType))
          trackStorefrontEvent(secondaryEventType, metadata(target));
        target = target.parentElement?.closest<HTMLElement>('[data-analytics-click]') ?? null;
      }
    };
    document.addEventListener('click', click, { capture: true });

    const pageHide = () => {
      if (!queue.length) return;
      const events = queue.splice(0, 25);
      const body = JSON.stringify({ events });
      navigator.sendBeacon(
        '/api/v1/storefront/analytics/events',
        new Blob([body], { type: 'application/json' }),
      );
    };
    window.addEventListener('pagehide', pageHide);

    return () => {
      observer.disconnect();
      mutation.disconnect();
      document.removeEventListener('click', click, { capture: true });
      window.removeEventListener('pagehide', pageHide);
    };
  }, []);

  return null;
}
