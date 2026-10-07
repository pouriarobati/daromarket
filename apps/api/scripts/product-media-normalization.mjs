import { sql } from 'kysely';
import { readDatabaseConfig } from '../dist/config/environment.js';
import { createDatabase } from '../dist/foundation/database.js';
import { serviceActor, writeTransaction } from '../dist/foundation/transaction.js';
import { mediaProfile, requestReprocess } from '../dist/modules/media/application.js';

const apply = process.argv.includes('--apply');
const recover = process.argv.includes('--recover');
const limitArgument = process.argv.find((argument) => argument.startsWith('--limit='));
const limit = limitArgument
  ? Number(limitArgument.slice('--limit='.length))
  : Number.POSITIVE_INFINITY;
if ((!Number.isSafeInteger(limit) && limit !== Number.POSITIVE_INFINITY) || limit <= 0)
  throw new Error('Invalid --limit');
if (recover && !apply) throw new Error('--recover requires --apply');

const foundation = createDatabase(readDatabaseConfig(process.env), () => {});
const { db } = foundation;

try {
  if (recover) {
    const liveQueueDeliveries = await sql`
      update outbox_delivery delivery
      set state='enqueued',
          lease_token=(job.data->>'leaseToken')::uuid,
          leased_until=now()+interval '7 days',
          last_error_code=null,
          completed_at=null,
          version=version+1,
          updated_at=now()
      from outbox_event event, pgboss.job job
      where delivery.event_id=event.id
        and job.id::text=delivery.queue_job_ref
        and job.state in ('created','retry','active')
        and delivery.consumer_code='media.processor'
        and event.event_type='media.processing.requested.v1'
        and event.payload->>'profileVersion'=${mediaProfile}
        and delivery.state<>'completed'
      returning delivery.id
    `.execute(db);

    const requeuedDeliveries = await sql`
      update outbox_delivery delivery
      set state='pending',
          attempts=0,
          next_attempt_at=now(),
          lease_token=null,
          leased_until=null,
          queue_job_ref=null,
          last_error_code=null,
          completed_at=null,
          version=version+1,
          updated_at=now()
      from outbox_event event
      where delivery.event_id=event.id
        and delivery.consumer_code='media.processor'
        and event.event_type='media.processing.requested.v1'
        and event.payload->>'profileVersion'=${mediaProfile}
        and delivery.state<>'completed'
        and not exists (
          select 1 from pgboss.job job
          where job.id::text=delivery.queue_job_ref
            and job.state in ('created','retry','active')
        )
      returning delivery.id
    `.execute(db);

    const recoveredAttempts = await sql`
      update media_processing_attempt attempt
      set state='pending',
          attempts=0,
          lease_token=null,
          leased_until=null,
          safe_error_code=null,
          updated_at=now()
      from media_asset asset, product_media product_media
      where attempt.asset_id=asset.id
        and product_media.media_asset_id=asset.id
        and attempt.source_version=asset.source_version
        and attempt.profile_version=${mediaProfile}
        and attempt.state<>'succeeded'
      returning attempt.asset_id
    `.execute(db);

    console.log(
      JSON.stringify(
        {
          recovery: true,
          profileVersion: mediaProfile,
          recoveredAttempts: recoveredAttempts.rows.length,
          preservedQueueDeliveries: liveQueueDeliveries.rows.length,
          requeuedDeliveries: requeuedDeliveries.rows.length,
        },
        null,
        2,
      ),
    );
  }

  const candidates = (
    await sql`
      select distinct a.id,a.version::text
      from media_asset a
      join product_media pm on pm.media_asset_id=a.id
      where a.state='ready'
        and a.source_version is not null
        and not exists (
          select 1 from media_processing_attempt attempt
          where attempt.asset_id=a.id
            and attempt.source_version=a.source_version
            and attempt.profile_version=${mediaProfile}
        )
      order by a.id
    `.execute(db)
  ).rows;

  const existingV2 = (
    await sql`
      select attempt.state,count(distinct attempt.asset_id)::int count
      from media_processing_attempt attempt
      join media_asset a on a.id=attempt.asset_id and a.source_version=attempt.source_version
      join product_media pm on pm.media_asset_id=a.id
      where attempt.profile_version=${mediaProfile}
      group by attempt.state
      order by attempt.state
    `.execute(db)
  ).rows;

  const selected = candidates.slice(0, limit);
  console.log(
    JSON.stringify(
      {
        profileVersion: mediaProfile,
        mode: apply ? 'apply' : 'preview',
        recover,
        candidates: candidates.length,
        selected: selected.length,
        existingV2,
      },
      null,
      2,
    ),
  );

  if (apply) {
    let enqueued = 0;
    for (const row of selected) {
      await writeTransaction(db, (tx) =>
        requestReprocess(
          tx,
          serviceActor('media.normalization.backfill'),
          String(row.id),
          String(row.version),
        ),
      );
      enqueued += 1;
      if (enqueued % 100 === 0 || enqueued === selected.length)
        console.log(JSON.stringify({ enqueued, total: selected.length }));
    }
    console.log(
      JSON.stringify(
        { applied: true, enqueued, recovered: recover, profileVersion: mediaProfile },
        null,
        2,
      ),
    );
  }
} finally {
  await foundation.close();
}
