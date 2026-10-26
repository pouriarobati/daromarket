import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { BackendConfig } from './config/environment.js';
import type { Logger } from './foundation/logging.js';
import { createDatabase } from './foundation/database.js';
import { createQueueRuntime } from './foundation/jobs.js';
import { createProblem } from './foundation/problem.js';
import type { Telemetry } from './foundation/telemetry.js';
import type { SecurityConfig } from './config/security.js';
import { startOutbox } from './foundation/outbox.js';
import { mediaApplication } from './modules/media/application.js';
import { processDueHomeTemplatePublications } from './modules/merchandising/application.js';
import { processExpiredReservations } from './modules/inventory/reservations.js';
import { processBackInStockSubscriptions } from './modules/back-in-stock/application.js';
import { createNotification } from './modules/notification/application.js';
import { dispatchSmsBatch, recoverAndReconcileSms } from './modules/notification/sms-outbox.js';
import { writeTransaction, type Database } from './foundation/transaction.js';
import {
  dispatchDirectoryContacts,
  type ContactDirectory,
} from './modules/customer/niksms-directory.js';
import { NikSmsHttpDirectory } from './modules/customer/niksms-http.js';
import { runRetentionSweep, type RetentionPolicy } from './foundation/retention.js';
import { TapinClient } from './modules/shipping/tapin.js';
import { DigipayGateway } from './modules/payment/digipay.js';
import { processDigipayDelivery } from './modules/payment/digipay-fulfillment.js';
import {
  processTapinRegistrations,
  processTapinStatusSync,
} from './modules/shipping/tapin-fulfillment.js';

async function notifyWorkerFailure(
  db: Database,
  route: string,
  audienceCapability: string,
): Promise<void> {
  const hour = new Date().toISOString().slice(0, 13);
  try {
    await writeTransaction(db, (tx) =>
      createNotification(tx, {
        dedupeKey: 'worker-failed:' + route + ':' + hour,
        severity: 'error',
        title: 'خطای Worker',
        body: 'پردازش پس‌زمینه ' + route + ' با خطا متوقف شد.',
        audienceCapability,
      }),
    );
  } catch {
    // A notification failure must never cascade into a second worker failure.
  }
}

export async function startWorker(
  config: BackendConfig,
  telemetry: Telemetry,
  logger: Logger,
  security: SecurityConfig,
  retentionPolicy: RetentionPolicy | null,
  contactDirectory: ContactDirectory | null = null,
) {
  const database = createDatabase(config.database, logger);
  const boss = createQueueRuntime(config.database, logger);
  try {
    await boss.start();
    await database.checkReadiness();
  } catch {
    await boss.stop();
    await database.close();
    throw new Error('Worker dependencies unavailable');
  }
  let closing = false;
  const media = mediaApplication(database.db, config.storage, security);
  const outbox = await startOutbox(database.db, boss, media, logger, telemetry);
  const tapin =
    config.tapin.enabled && config.tapin.authorization && config.tapin.shopId
      ? new TapinClient({
          baseUrl: config.tapin.baseUrl,
          v4BaseUrl: config.tapin.v4BaseUrl,
          publicBaseUrl: config.tapin.publicBaseUrl,
          authorization: config.tapin.authorization,
          shopId: config.tapin.shopId,
          timeoutMs: config.tapin.timeoutMs,
        })
      : null;

  let publicationRun: Promise<void> | null = null;
  const triggerScheduledPublications = () => {
    if (publicationRun) return;
    publicationRun = processDueHomeTemplatePublications(database.db)
      .then((completed) => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'scheduled-homepage-publications',
          outcome: 'success',
        });
        if (completed)
          logger('info', 'RequestCompleted', {
            route: 'scheduled-homepage-publications',
            status: 200,
            code: 'completed-' + completed,
          });
      })
      .catch(async () => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'scheduled-homepage-publications',
          outcome: 'failure',
        });
        logger('error', 'RequestFailed', {
          route: 'scheduled-homepage-publications',
          code: 'WorkerSweepFailed',
        });
        await notifyWorkerFailure(
          database.db,
          'scheduled-homepage-publications',
          'content.publish',
        );
      })
      .finally(() => {
        publicationRun = null;
      });
  };
  triggerScheduledPublications();
  const publicationTimer = setInterval(triggerScheduledPublications, 15000);
  publicationTimer.unref();

  let reservationRun: Promise<void> | null = null;
  const triggerReservationExpiry = () => {
    if (reservationRun) return;
    reservationRun = processExpiredReservations(database.db)
      .then((completed) => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'inventory-reservation-expiry',
          outcome: 'success',
        });
        if (completed)
          logger('info', 'RequestCompleted', {
            route: 'inventory-reservation-expiry',
            status: 200,
            code: 'completed-' + completed,
          });
      })
      .catch(async () => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'inventory-reservation-expiry',
          outcome: 'failure',
        });
        logger('error', 'RequestFailed', {
          route: 'inventory-reservation-expiry',
          code: 'WorkerSweepFailed',
        });
        await notifyWorkerFailure(database.db, 'inventory-reservation-expiry', 'inventory.read');
      })
      .finally(() => {
        reservationRun = null;
      });
  };
  triggerReservationExpiry();
  const reservationTimer = setInterval(triggerReservationExpiry, 15000);
  reservationTimer.unref();

  let backInStockRun: Promise<void> | null = null;
  const triggerBackInStock = () => {
    if (backInStockRun) return;
    backInStockRun = processBackInStockSubscriptions(database.db)
      .then((completed) => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'back-in-stock-readiness',
          outcome: 'success',
        });
        if (completed)
          logger('info', 'RequestCompleted', {
            route: 'back-in-stock-readiness',
            status: 200,
            code: 'completed-' + completed,
          });
      })
      .catch(async () => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'back-in-stock-readiness',
          outcome: 'failure',
        });
        logger('error', 'RequestFailed', {
          route: 'back-in-stock-readiness',
          code: 'WorkerSweepFailed',
        });
        await notifyWorkerFailure(database.db, 'back-in-stock-readiness', 'inventory.read');
      })
      .finally(() => {
        backInStockRun = null;
      });
  };
  triggerBackInStock();
  const backInStockTimer = setInterval(triggerBackInStock, 15000);
  backInStockTimer.unref();

  let tapinRegistrationRun: Promise<void> | null = null;
  const triggerTapinRegistrations = () => {
    if (!tapin || tapinRegistrationRun) return;
    tapinRegistrationRun = processTapinRegistrations(database.db, tapin)
      .then((completed) => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'tapin-registration',
          outcome: 'success',
        });
        if (completed)
          logger('info', 'RequestCompleted', {
            route: 'tapin-registration',
            status: 200,
            code: 'completed-' + completed,
          });
      })
      .catch(async () => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'tapin-registration',
          outcome: 'failure',
        });
        logger('error', 'RequestFailed', {
          route: 'tapin-registration',
          code: 'WorkerSweepFailed',
        });
        await notifyWorkerFailure(database.db, 'tapin-registration', 'order.transition');
      })
      .finally(() => {
        tapinRegistrationRun = null;
      });
  };
  if (tapin) triggerTapinRegistrations();
  const tapinRegistrationTimer = tapin ? setInterval(triggerTapinRegistrations, 15_000) : null;
  tapinRegistrationTimer?.unref();

  let tapinStatusRun: Promise<void> | null = null;
  const triggerTapinStatusSync = () => {
    if (!tapin || tapinStatusRun) return;
    tapinStatusRun = processTapinStatusSync(database.db, tapin)
      .then((completed) => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'tapin-status-sync',
          outcome: 'success',
        });
        if (completed)
          logger('info', 'RequestCompleted', {
            route: 'tapin-status-sync',
            status: 200,
            code: 'completed-' + completed,
          });
      })
      .catch(async () => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'tapin-status-sync',
          outcome: 'failure',
        });
        logger('error', 'RequestFailed', {
          route: 'tapin-status-sync',
          code: 'WorkerSweepFailed',
        });
        await notifyWorkerFailure(database.db, 'tapin-status-sync', 'order.transition');
      })
      .finally(() => {
        tapinStatusRun = null;
      });
  };
  if (tapin) triggerTapinStatusSync();
  const tapinStatusTimer = tapin ? setInterval(triggerTapinStatusSync, 60_000) : null;
  tapinStatusTimer?.unref();

  let smsRun: Promise<void> | null = null;
  const triggerSms = () => {
    if (smsRun || !config.smsOutbound.enabled) return;
    smsRun = dispatchSmsBatch(database.db, config)
      .then(async (sent) => {
        const checked = await recoverAndReconcileSms(database.db, config);
        telemetry.workerSweepHeartbeat.add(1, { sweep: 'sms-outbox', outcome: 'success' });
        if (sent || checked)
          logger('info', 'RequestCompleted', {
            route: 'sms-outbox',
            status: 200,
            code: 'processed',
          });
      })
      .catch(async () => {
        telemetry.workerSweepHeartbeat.add(1, { sweep: 'sms-outbox', outcome: 'failure' });
        logger('error', 'RequestFailed', { route: 'sms-outbox', code: 'SmsOutboxFailed' });
        await notifyWorkerFailure(database.db, 'sms-outbox', 'content.publish');
      })
      .finally(() => {
        smsRun = null;
      });
  };
  if (config.smsOutbound.enabled) triggerSms();
  const smsTimer = config.smsOutbound.enabled ? setInterval(triggerSms, 30000) : null;
  smsTimer?.unref();

  // Worker-only integration, disabled until explicitly configured with provider credentials.
  const nikSmsDirectory =
    contactDirectory ?? (config.niksms.enabled ? new NikSmsHttpDirectory(config.niksms) : null);
  let nikSmsRun: Promise<void> | null = null;
  const triggerNikSms = () => {
    if (!nikSmsDirectory || nikSmsRun || closing) return;
    // Bound the batch so worst-case provider timeouts stay below the 90-second DB lease.
    const safeBatchSize = Math.max(
      1,
      Math.min(8, Math.floor(40_000 / (3 * config.niksms.timeoutMs))),
    );
    nikSmsRun = dispatchDirectoryContacts(
      database.db,
      nikSmsDirectory,
      safeBatchSize,
      config.niksms.enabled ? config.niksms.testMobile : null,
    )
      .then((count) => {
        telemetry.workerSweepHeartbeat.add(1, { sweep: 'niksms-contact-sync', outcome: 'success' });
        if (count)
          logger('info', 'RequestCompleted', {
            route: 'niksms-contact-sync',
            status: 200,
            code: 'processed',
          });
      })
      .catch(async () => {
        telemetry.workerSweepHeartbeat.add(1, { sweep: 'niksms-contact-sync', outcome: 'failure' });
        logger('error', 'RequestFailed', {
          route: 'niksms-contact-sync',
          code: 'ContactSyncFailed',
        });
        await notifyWorkerFailure(database.db, 'niksms-contact-sync', 'customer.read');
      })
      .finally(() => {
        nikSmsRun = null;
      });
  };
  if (nikSmsDirectory) triggerNikSms();
  const nikSmsTimer = nikSmsDirectory ? setInterval(triggerNikSms, 30_000) : null;
  nikSmsTimer?.unref();

  // Delivery is a separate operator-approved rollout. Never run against a
  // real PSP until delivery terms and the end-to-end UAT receipt are approved.
  const digipayDelivery =
    config.digipay.deliveryEnabled &&
    config.digipay.enabled &&
    config.digipay.username &&
    config.digipay.password &&
    config.digipay.clientId &&
    config.digipay.clientSecret
      ? new DigipayGateway({
          environment: config.digipay.mode,
          username: config.digipay.username,
          password: config.digipay.password,
          clientId: config.digipay.clientId,
          clientSecret: config.digipay.clientSecret,
          timeoutMs: config.digipay.timeoutMs,
          ...(config.digipay.redirectHost
            ? { approvedLiveRedirectHost: config.digipay.redirectHost }
            : {}),
        })
      : null;
  let digipayDeliveryRun: Promise<void> | null = null;
  const triggerDigipayDelivery = () => {
    if (!digipayDelivery || digipayDeliveryRun || closing) return;
    digipayDeliveryRun = processDigipayDelivery(database.db, digipayDelivery)
      .then(async (status) => {
        telemetry.workerSweepHeartbeat.add(1, {
          sweep: 'digipay-delivery',
          outcome: status === 'needs_reconciliation' ? 'failure' : 'success',
        });
        if (status === 'needs_reconciliation')
          await notifyWorkerFailure(database.db, 'digipay-delivery', 'payment.reconcile');
        if (status === 'delivered')
          logger('info', 'RequestCompleted', {
            route: 'digipay-delivery',
            status: 200,
            code: 'confirmed',
          });
      })
      .catch(async () => {
        telemetry.workerSweepHeartbeat.add(1, { sweep: 'digipay-delivery', outcome: 'failure' });
        logger('error', 'RequestFailed', {
          route: 'digipay-delivery',
          code: 'WorkerSweepFailed',
        });
        await notifyWorkerFailure(database.db, 'digipay-delivery', 'payment.reconcile');
      })
      .finally(() => {
        digipayDeliveryRun = null;
      });
  };
  if (digipayDelivery) triggerDigipayDelivery();
  const digipayDeliveryTimer = digipayDelivery ? setInterval(triggerDigipayDelivery, 60000) : null;
  digipayDeliveryTimer?.unref();

  let retentionRun: Promise<void> | null = null;
  const triggerRetention = () => {
    if (!retentionPolicy || retentionRun) return;
    retentionRun = runRetentionSweep(database.db, retentionPolicy)
      .then((deleted) => {
        telemetry.workerSweepHeartbeat.add(1, { sweep: 'retention-cleanup', outcome: 'success' });
        const total = Object.values(deleted).reduce((sum, value) => sum + value, 0);
        if (total)
          logger('info', 'RequestCompleted', {
            route: 'retention-cleanup',
            status: 200,
            code: 'deleted-' + total,
          });
      })
      .catch(() => {
        telemetry.workerSweepHeartbeat.add(1, { sweep: 'retention-cleanup', outcome: 'failure' });
        logger('error', 'RequestFailed', {
          route: 'retention-cleanup',
          code: 'RetentionCleanupFailed',
        });
      })
      .finally(() => {
        retentionRun = null;
      });
  };
  if (retentionPolicy) triggerRetention();
  const retentionTimer = retentionPolicy
    ? setInterval(triggerRetention, retentionPolicy.sweepIntervalMinutes * 60_000)
    : null;
  retentionTimer?.unref();

  const server = createServer((request, response) => {
    const requestId = randomUUID();
    response.setHeader('X-Request-Id', requestId);
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    request.resume();
    const route =
      request.url === '/health/live' || request.url === '/health/ready'
        ? request.url
        : '_unmatched_';
    const span = telemetry.tracer.startSpan('worker ' + route);
    const begin = performance.now();
    const finish = (status: number, body: unknown) => {
      response.statusCode = status;
      response.setHeader(
        'Content-Type',
        status === 200 ? 'application/json' : 'application/problem+json',
      );
      response.end(JSON.stringify(body));
      const durationMs = performance.now() - begin;
      telemetry.requests.add(1, { route, statusClass: Math.floor(status / 100) + 'xx' });
      telemetry.duration.record(durationMs, { route });
      logger(status >= 500 ? 'error' : 'info', 'RequestCompleted', {
        requestId,
        traceId: span.spanContext().traceId,
        route,
        status,
        durationMs,
      });
      span.end();
    };
    if (request.method !== 'GET' || route === '_unmatched_') {
      const p = createProblem('ResourceNotFound', requestId);
      finish(p.status, p);
      return;
    }
    if (route === '/health/live') {
      finish(200, { status: 'ok' });
      return;
    }
    if (closing) {
      const p = createProblem('ServiceUnavailable', requestId);
      finish(p.status, p);
      return;
    }
    void database.checkReadiness().then(
      () => finish(200, { status: 'ok' }),
      () => {
        const p = createProblem('ServiceUnavailable', requestId);
        finish(p.status, p);
      },
    );
  });
  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  try {
    server.listen(config.workerPort, config.host);
    await once(server, 'listening');
  } catch {
    await boss.stop();
    await outbox.close();
    media.close();
    await database.close();
    throw new Error('Worker listener unavailable');
  }
  return {
    close: async () => {
      closing = true;
      clearInterval(publicationTimer);
      clearInterval(reservationTimer);
      clearInterval(backInStockTimer);
      if (tapinRegistrationTimer) clearInterval(tapinRegistrationTimer);
      if (tapinStatusTimer) clearInterval(tapinStatusTimer);
      if (nikSmsTimer) clearInterval(nikSmsTimer);
      if (retentionTimer) clearInterval(retentionTimer);
      if (digipayDeliveryTimer) clearInterval(digipayDeliveryTimer);
      if (smsTimer) clearInterval(smsTimer);
      server.close();
      server.closeIdleConnections();
      await once(server, 'close');
      if (publicationRun) await publicationRun;
      if (reservationRun) await reservationRun;
      if (backInStockRun) await backInStockRun;
      if (tapinRegistrationRun) await tapinRegistrationRun;
      if (tapinStatusRun) await tapinStatusRun;
      if (nikSmsRun) await nikSmsRun;
      if (retentionRun) await retentionRun;
      if (digipayDeliveryRun) await digipayDeliveryRun;
      if (smsRun) await smsRun;
      await outbox.close();
      await boss.stop({ timeout: 3000 });
      media.close();
      await database.close();
    },
  };
}
