'use client';

import { useEffect } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { analyticsSessionId, telemetryId } from './session.ts';
import { BrowserTelemetryDelivery } from './delivery.ts';
import { acquisitionProperties } from './acquisition.ts';

type Event = components['schemas']['StorefrontAnalyticsEvent'];
type EventType = Event['eventType'];
type PropertyValue = string | number | boolean;

const impressionSeen = new Set<string>();
let initialDocumentPageView = true;
const delivery = new BrowserTelemetryDelivery<Event>(
  async (events) => {
    await browserCommerceClient().call('storefront.analytics.events', { body: { events } });
  },
  '/api/v1/storefront/analytics/events',
  (events) => ({ events }),
);

function safePath(): string {
  try {
    return window.location.pathname;
  } catch {
    return '/';
  }
}

export function trackStorefrontEvent(
  eventType: EventType,
  options: {
    resourceId?: string | null;
    dedupeKey?: string | null;
    properties?: Record<string, PropertyValue>;
    path?: string;
  } = {},
): void {
  try {
    delivery.enqueue({
      eventId: telemetryId(),
      sessionId: analyticsSessionId(),
      eventType,
      resourceId: options.resourceId ?? null,
      dedupeKey: options.dedupeKey ?? null,
      path: options.path ?? safePath(),
      properties: options.properties ?? {},
      occurredAt: new Date().toISOString(),
    });
  } catch {
    // Analytics is best-effort and must never affect a commerce interaction.
  }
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
    const landing = initialDocumentPageView;
    initialDocumentPageView = false;
    trackStorefrontEvent('page_view', {
      properties: {
        route: currentPath || window.location.pathname,
        ...(landing ? acquisitionProperties(window.location.href, document.referrer) : {}),
      },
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

    const pageHide = () => delivery.beaconFlush();
    const online = () => delivery.online();
    window.addEventListener('pagehide', pageHide);
    window.addEventListener('online', online);

    return () => {
      observer.disconnect();
      mutation.disconnect();
      document.removeEventListener('click', click, { capture: true });
      window.removeEventListener('pagehide', pageHide);
      window.removeEventListener('online', online);
    };
  }, []);

  return null;
}
