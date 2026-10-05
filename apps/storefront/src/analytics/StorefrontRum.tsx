'use client';

import { useCallback, useEffect } from 'react';
import { useReportWebVitals } from 'next/web-vitals';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { analyticsSessionId } from './session.ts';
import {
  rumDeviceClass,
  rumNavigationType,
  rumRouteClass,
  type RumNavigationType as NavigationType,
} from './rum.ts';

type S = components['schemas'];
type Sample = S['StorefrontRumSample'];
type Metric = S['StorefrontRumMetric'];
type Rating = S['StorefrontRumRating'];
type WebVitalsMetric = Parameters<Parameters<typeof useReportWebVitals>[0]>[0];

let queue: Sample[] = [];
let flushTimer: number | undefined;
let flushing = false;

function rumRating(value: string | undefined): Rating | null {
  if (value === 'good') return 'good';
  if (value === 'poor') return 'poor';
  if (value === 'needs-improvement' || value === 'needs_improvement') return 'needs_improvement';
  return null;
}
async function flush(): Promise<void> {
  if (flushing || !queue.length) return;
  flushing = true;
  const samples = queue.splice(0, 25);
  try {
    await browserCommerceClient().call('storefront.rum.events', { body: { samples } });
  } catch {
    queue = [...samples, ...queue].slice(0, 100);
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

function beaconFlush(): void {
  if (!queue.length) return;
  const samples = queue.splice(0, 25);
  const body = JSON.stringify({ samples });
  const accepted = navigator.sendBeacon(
    '/api/v1/storefront/rum/events',
    new Blob([body], { type: 'application/json' }),
  );
  if (!accepted) queue = [...samples, ...queue].slice(0, 100);
}

function enqueue(sample: Omit<Sample, 'sampleId' | 'sessionId' | 'occurredAt'>): void {
  queue.push({
    ...sample,
    sampleId: crypto.randomUUID(),
    sessionId: analyticsSessionId(),
    occurredAt: new Date().toISOString(),
  });
  if (document.visibilityState === 'hidden') beaconFlush();
  else if (queue.length >= 10) void flush();
  else scheduleFlush();
}

function baseDimensions(release: string) {
  return {
    routeClass: rumRouteClass(window.location.pathname),
    deviceClass: rumDeviceClass(window.innerWidth),
    release,
  };
}

function navigationSample(
  metric: Metric,
  value: number,
  navigationType: NavigationType,
  release: string,
): void {
  if (!Number.isFinite(value) || value < 0 || value > 600_000) return;
  enqueue({
    metric,
    value,
    rating: null,
    navigationType,
    ...baseDimensions(release),
  });
}
export function StorefrontRum({ release }: { release: string }) {
  const reportVital = useCallback(
    (metric: WebVitalsMetric) => {
      const mapped: Metric | null =
        metric.name === 'LCP'
          ? 'lcp'
          : metric.name === 'INP'
            ? 'inp'
            : metric.name === 'CLS'
              ? 'cls'
              : null;
      if (!mapped) return;
      const rating = rumRating(metric.rating);
      if (!rating) return;
      const maximum = mapped === 'cls' ? 100 : 600_000;
      if (!Number.isFinite(metric.value) || metric.value < 0 || metric.value > maximum) return;
      enqueue({
        metric: mapped,
        value: metric.value,
        rating,
        navigationType: rumNavigationType(metric.navigationType),
        ...baseDimensions(release),
      });
    },
    [release],
  );

  useReportWebVitals(reportVital);

  useEffect(() => {
    const reportNavigation = () => {
      const navigation = performance.getEntriesByType('navigation')[0] as
        PerformanceNavigationTiming | undefined;
      if (!navigation) return;
      const navigationType = rumNavigationType(navigation.type);
      navigationSample(
        'nav_ttfb',
        Math.max(0, navigation.responseStart - navigation.requestStart),
        navigationType,
        release,
      );
      navigationSample(
        'nav_dom_interactive',
        Math.max(0, navigation.domInteractive - navigation.startTime),
        navigationType,
        release,
      );
      if (navigation.loadEventEnd > 0)
        navigationSample(
          'nav_load_complete',
          Math.max(0, navigation.loadEventEnd - navigation.startTime),
          navigationType,
          release,
        );
    };

    if (document.readyState === 'complete') reportNavigation();
    else window.addEventListener('load', reportNavigation, { once: true });

    const hidden = () => {
      if (document.visibilityState === 'hidden') beaconFlush();
    };
    const pageHide = () => beaconFlush();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', pageHide);

    return () => {
      window.removeEventListener('load', reportNavigation);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', pageHide);
    };
  }, [release]);

  return null;
}
