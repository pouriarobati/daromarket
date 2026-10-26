'use client';

import { useCallback, useEffect } from 'react';
import { useReportWebVitals } from 'next/web-vitals';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { analyticsSessionId, telemetryId } from './session.ts';
import { BrowserTelemetryDelivery } from './delivery.ts';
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

const delivery = new BrowserTelemetryDelivery<Sample>(
  async (samples) => {
    await browserCommerceClient().call('storefront.rum.events', { body: { samples } });
  },
  '/api/v1/storefront/rum/events',
  (samples) => ({ samples }),
);

function rumRating(value: string | undefined): Rating | null {
  if (value === 'good') return 'good';
  if (value === 'poor') return 'poor';
  if (value === 'needs-improvement' || value === 'needs_improvement') return 'needs_improvement';
  return null;
}
function enqueue(sample: Omit<Sample, 'sampleId' | 'sessionId' | 'occurredAt'>): void {
  try {
    delivery.enqueue({
      ...sample,
      sampleId: telemetryId(),
      sessionId: analyticsSessionId(),
      occurredAt: new Date().toISOString(),
    });
  } catch {
    // RUM is best-effort and must never affect rendering or navigation.
  }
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
    let reportedErrors = 0;
    const reportError = (code: 'JsException' | 'PromiseRejection') => {
      if (++reportedErrors > 10) return;
      // Only allowlisted, non-identifying dimensions. Never transmit messages, stacks or URLs.
      void browserCommerceClient()
        .call('storefront.errors.events', {
          body: {
            events: [
              {
                id: telemetryId(),
                code,
                release,
                routeClass: rumRouteClass(window.location.pathname),
                deviceClass: rumDeviceClass(window.innerWidth),
              },
            ],
          },
        })
        .catch(() => undefined);
    };
    const onError = () => reportError('JsException');
    const onRejection = () => reportError('PromiseRejection');
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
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
      if (document.visibilityState === 'hidden') delivery.beaconFlush();
    };
    const pageHide = () => delivery.beaconFlush();
    const online = () => delivery.online();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', pageHide);
    window.addEventListener('online', online);

    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('load', reportNavigation);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', pageHide);
      window.removeEventListener('online', online);
    };
  }, [release]);

  return null;
}
