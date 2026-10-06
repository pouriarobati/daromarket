import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { PgBoss } from 'pg-boss';
import { DomainError } from './domain-error.js';
import { validEvent } from './records.js';
import {
  serviceActor,
  writeTransaction,
  type Database,
  type TransactionContext,
} from './transaction.js';
import {
  mediaFailed,
  sweepExpiredUploads,
  renewMediaLease,
  mediaProfile,
  type mediaApplication,
} from '../modules/media/application.js';
import type { Logger } from './logging.js';
import type { Telemetry } from './telemetry.js';
export const outboxQueue = 'product-slice';
export interface DeliveryJob {
  deliveryId: string;
  eventId: string;
  leaseToken: string;
}
interface Envelope {
  id: string;
  consumer_code: string;
  event_type: string;
  schema_version: number;
  payload: Record<string, unknown>;
  request_id: string;
  attempts: number;
}
export async function claimDeliveries(db: Database): Promise<DeliveryJob[]> {
  return writeTransaction(db, async (tx) => {
    const rows = (
      await sql<{ id: string; event_id: string }>`select id,event_id from outbox_delivery where
      ((state='pending' and next_attempt_at<=now()) or (state in ('leased','enqueued') and leased_until<=now()))
      and attempts<12 order by next_attempt_at,id for update skip locked limit 8`.execute(tx)
    ).rows;
    const result: DeliveryJob[] = [];
    for (const row of rows) {
      const token = randomUUID();
      await sql`update outbox_delivery set state='leased',lease_token=${token},leased_until=now()+interval '60 seconds',attempts=attempts+1,version=version+1,updated_at=now() where id=${row.id}`.execute(
        tx,
      );
      result.push({ deliveryId: row.id, eventId: row.event_id, leaseToken: token });
    }
    await sql`update outbox_delivery set state='dead_letter',last_error_code='retry_exhausted',lease_token=null,leased_until=null,updated_at=now()
      where attempts>=12 and ((state='pending' and next_attempt_at<=now()) or (state in ('leased','enqueued') and leased_until<=now()))`.execute(
      tx,
    );
    return result;
  });
}
async function fenced(tx: TransactionContext, job: DeliveryJob): Promise<Envelope | null> {
  return (
    (
      await sql<Envelope>`select d.id,d.consumer_code,d.attempts,e.event_type,e.schema_version,e.payload,e.request_id from outbox_delivery d join outbox_event e on e.id=d.event_id
    where d.id=${job.deliveryId} and e.id=${job.eventId} and d.lease_token=${job.leaseToken} and d.leased_until>now() and d.state in ('leased','enqueued') for update of d`.execute(
        tx,
      )
    ).rows[0] ?? null
  );
}
export async function relayOnce(db: Database, boss: PgBoss): Promise<number> {
  const jobs = await claimDeliveries(db);
  for (const job of jobs) {
    try {
      const queueId = await boss.send(outboxQueue, job, { retryLimit: 0, expireInSeconds: 60 });
      if (!queueId) throw new Error('Queue unavailable');
      await sql`update outbox_delivery set state='enqueued',queue_job_ref=${queueId},updated_at=now() where id=${job.deliveryId} and lease_token=${job.leaseToken} and state='leased'`.execute(
        db,
      );
    } catch {
      await sql`update outbox_delivery set state='pending',next_attempt_at=now()+interval '5 seconds',lease_token=null,leased_until=null,last_error_code='queue_unavailable',updated_at=now()
        where id=${job.deliveryId} and lease_token=${job.leaseToken} and state='leased'`.execute(
        db,
      );
    }
  }
  return jobs.length;
}
export async function consumeDelivery(
  db: Database,
  media: ReturnType<typeof mediaApplication>,
  job: DeliveryJob,
): Promise<void> {
  const envelope = await writeTransaction(db, (tx) => fenced(tx, job));
  if (!envelope) return;
  const receipt = (
    await sql<{
      id: string;
    }>`select id from consumer_receipt where event_id=${job.eventId} and consumer_code=${envelope.consumer_code} and effect_key='v1'`.execute(
      db,
    )
  ).rows[0];
  if (receipt) {
    await sql`update outbox_delivery set state='completed',completed_at=now(),lease_token=null,leased_until=null,updated_at=now() where id=${job.deliveryId} and lease_token=${job.leaseToken}`.execute(
      db,
    );
    return;
  }
  const assetId = envelope.payload['assetId'];
  let heartbeat: ReturnType<typeof setInterval> | undefined,
    renewal: Promise<void> | null = null;
  try {
    if (typeof assetId !== 'string' || !/^[a-f0-9-]{36}$/.test(assetId))
      throw new DomainError('ValidationError');
    if (!validEvent(envelope.event_type, envelope.schema_version, envelope.payload))
      throw new DomainError('ValidationError');
    heartbeat = setInterval(() => {
      if (renewal) return;
      renewal = writeTransaction(db, async (tx) => {
        if (!(await fenced(tx, job))) return;
        await sql`update outbox_delivery set leased_until=now()+interval '60 seconds' where id=${job.deliveryId} and lease_token=${job.leaseToken}`.execute(
          tx,
        );
        if (envelope.consumer_code === 'media.processor')
          await renewMediaLease(tx, assetId, job.leaseToken);
      })
        .catch(() => {})
        .finally(() => {
          renewal = null;
        });
    }, 20000);
    heartbeat.unref();
    const sourceVersion = envelope.payload['pinnedSourceVersion'];
    let processed: Awaited<ReturnType<typeof media.processImage>> | undefined;
    if (envelope.consumer_code === 'media.processor') {
      if (
        envelope.event_type !== 'media.processing.requested.v1' ||
        typeof sourceVersion !== 'string' ||
        (envelope.payload['profileVersion'] !== 'product-image-v1' &&
          envelope.payload['profileVersion'] !== mediaProfile)
      )
        throw new DomainError('ValidationError');
      processed = await media.processImage(assetId, sourceVersion, job.leaseToken);
    } else if (envelope.consumer_code === 'media.cleanup') {
      if (
        envelope.event_type !== 'media.cleanup.requested.v1' ||
        typeof envelope.payload['retirementClaim'] !== 'string'
      )
        throw new DomainError('ValidationError');
      await media.cleanup(assetId, envelope.payload['retirementClaim']);
    } else if (
      envelope.consumer_code !== 'media.failure' ||
      envelope.event_type !== 'media.failed.v1'
    )
      throw new DomainError('ValidationError');
    await writeTransaction(db, async (tx) => {
      if (!(await fenced(tx, job))) return;
      const duplicate = (
        await sql<{
          id: string;
        }>`select id from consumer_receipt where event_id=${job.eventId} and consumer_code=${envelope.consumer_code} and effect_key='v1'`.execute(
          tx,
        )
      ).rows[0];
      if (!duplicate) {
        const actor = { ...serviceActor(envelope.consumer_code), requestId: envelope.request_id };
        if (processed && typeof sourceVersion === 'string')
          await media.install(tx, actor, assetId, sourceVersion, job.leaseToken, processed);
        else if (envelope.consumer_code === 'media.cleanup') {
          const changed = await sql<{
            id: string;
          }>`update media_asset set state='deleted',version=version+1,updated_at=now(),updated_by=null,updated_by_service_code='media.cleanup'
            where id=${assetId} and state='retiring' and retire_claim=${envelope.payload['retirementClaim']} returning id`.execute(
            tx,
          );
          if (!changed.rows.length) throw new DomainError('Conflict');
          await sql`update media_cleanup_intent set state='complete',confirmed_absent_at=now(),updated_at=now() where asset_id=${assetId} and retirement_claim=${envelope.payload['retirementClaim']}`.execute(
            tx,
          );
        } else
          await sql`update media_processing_attempt set state='failed',safe_error_code=${envelope.payload['safeFailureCode']},updated_at=now()
          where asset_id=${assetId} and state<>'succeeded' and exists(select 1 from media_asset where id=${assetId} and state='failed' and version=${envelope.payload['assetVersion']})`.execute(
            tx,
          );
        await sql`insert into consumer_receipt(id,event_id,consumer_code,effect_key,schema_version) values(${randomUUID()},${job.eventId},${envelope.consumer_code},'v1',1)`.execute(
          tx,
        );
      }
      await sql`update outbox_delivery set state='completed',completed_at=now(),lease_token=null,leased_until=null,updated_at=now() where id=${job.deliveryId} and lease_token=${job.leaseToken}`.execute(
        tx,
      );
    });
  } catch (error) {
    const permanent =
      error instanceof DomainError &&
      ['ValidationError', 'InvalidStateTransition'].includes(error.code);
    await writeTransaction(db, async (tx) => {
      const current = await fenced(tx, job);
      if (!current) return;
      const state = permanent || current.attempts >= 12 ? 'dead_letter' : 'pending';
      const seconds =
        Math.min(900, 5 * 2 ** Math.min(current.attempts - 1, 8)) * (0.8 + Math.random() * 0.4);
      await sql`update outbox_delivery set state=${state},lease_token=null,leased_until=null,last_error_code=${permanent ? 'invalid_media' : 'consumer_failed'},next_attempt_at=now()+${seconds}*interval '1 second',updated_at=now() where id=${job.deliveryId}`.execute(
        tx,
      );
      if (
        envelope.consumer_code === 'media.processor' &&
        typeof assetId === 'string' &&
        /^[a-f0-9-]{36}$/.test(assetId)
      )
        await mediaFailed(tx, assetId, permanent ? 'invalid_image' : 'processing_failed');
    });
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    await Promise.resolve(renewal);
  }
}
export async function startOutbox(
  db: Database,
  boss: PgBoss,
  media: ReturnType<typeof mediaApplication>,
  logger: Logger,
  telemetry?: Telemetry,
) {
  await boss.work<DeliveryJob, void>(
    outboxQueue,
    { pollingIntervalSeconds: 0.5, batchSize: 1 },
    async (jobs) => {
      for (const job of jobs) {
        await consumeDelivery(db, media, job.data);
        const status = (
          await sql<{
            state: string;
            consumer_code: string;
            request_id: string;
            age: number;
          }>`select d.state,d.consumer_code,e.request_id,extract(epoch from now()-e.recorded_at)::float8 age from outbox_delivery d join outbox_event e on e.id=d.event_id where d.id=${job.data.deliveryId}`.execute(
            db,
          )
        ).rows[0];
        if (status) {
          telemetry?.outboxAttempts.add(1, { consumer: status.consumer_code, state: status.state });
          telemetry?.outboxAge.record(status.age, {
            consumer: status.consumer_code,
            state: status.state,
          });
          logger(
            status.state === 'dead_letter' ? 'error' : 'info',
            status.state === 'completed' ? 'RequestCompleted' : 'RequestFailed',
            {
              eventId: job.data.eventId,
              deliveryId: job.data.deliveryId,
              consumerCode: status.consumer_code,
              requestId: status.request_id,
              code: status.state,
            },
          );
        }
      }
    },
  );
  let active: Promise<void> | null = null,
    closing = false;
  let sweepAt = 0;
  const tick = () => {
    if (active || closing) return;
    active = (async () => {
      if (Date.now() > sweepAt) {
        await sweepExpiredUploads(db);
        sweepAt = Date.now() + 10000;
      }
      const count = await relayOnce(db, boss);
      if (count) logger('info', 'RequestCompleted', { route: 'outbox.relay', status: 200 });
    })()
      .catch(() => {
        logger('error', 'QueueError', { code: 'QueueUnavailable' });
      })
      .finally(() => {
        active = null;
      });
  };
  const timer = setInterval(tick, 500);
  timer.unref();
  tick();
  return {
    close: async () => {
      closing = true;
      clearInterval(timer);
      await active;
    },
  };
}
