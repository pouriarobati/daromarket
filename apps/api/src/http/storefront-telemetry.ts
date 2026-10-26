import type { FastifyReply } from 'fastify';
import type { SecurityConfig } from '../config/security.js';
import type { Schemas } from '../foundation/records.js';
import { writeTransaction, type Database } from '../foundation/transaction.js';
import type { BrowserProof } from '../modules/identity/application.js';
import * as analytics from '../modules/analytics/application.js';
import * as analyticsRum from '../modules/analytics/rum.js';
import * as errorMonitoring from '../modules/analytics/error-monitoring.js';
import * as featureFlags from '../modules/feature-flags/application.js';

type StorefrontTelemetryOperation =
  'storefront.analytics.events' | 'storefront.rum.events' | 'storefront.errors.events';

export async function executeStorefrontTelemetry(
  op: StorefrontTelemetryOperation,
  body: unknown,
  reply: FastifyReply,
  db: Database,
  security: SecurityConfig,
  browserProof: BrowserProof,
): Promise<{ body: unknown }> {
  if (op === 'storefront.analytics.events') {
    const events = body as Schemas['StorefrontAnalyticsEventBatch'];
    const measurementSubject = featureFlags.ensureFeatureSubject(
      browserProof.cookie,
      security.publicOrigin,
    );
    if (measurementSubject.cookies.length) reply.header('set-cookie', measurementSubject.cookies);
    const trustedEvents: Schemas['StorefrontAnalyticsEventBatch'] = {
      events: events.events.map((event) => ({
        ...event,
        sessionId: measurementSubject.sessionId,
      })),
    };
    return writeTransaction(db, async (tx) => ({
      body: await analytics.recordStorefrontEvents(tx, trustedEvents),
    }));
  }

  if (op === 'storefront.errors.events') {
    return writeTransaction(db, async (tx) => ({
      body: await errorMonitoring.recordBrowserErrors(
        tx,
        'storefront',
        (body as Schemas['ErrorMonitorBatch']).events,
      ),
    }));
  }

  const samples = body as Schemas['StorefrontRumBatch'];
  return writeTransaction(db, async (tx) => ({
    body: await analyticsRum.recordRumSamples(tx, samples),
  }));
}
