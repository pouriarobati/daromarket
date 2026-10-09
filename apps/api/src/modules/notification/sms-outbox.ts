import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { BackendConfig } from '../../config/environment.js';
import type { Database, TransactionContext } from '../../foundation/transaction.js';
import { writeTransaction } from '../../foundation/transaction.js';
import { DomainError } from '../../foundation/domain-error.js';
import { normalizeIranMobile } from '../../foundation/locale-input.js';
import {
  SmsDeliveryError,
  sendTransactionalSms,
  lookupTransactionalSmsByLocalId,
} from './kavenegar.js';
import { previewSms, type SmsEvent } from './sms-management.js';

type Kind = 'order' | 'payment' | 'shipment' | 'restock' | 'test';
type Job = {
  id: string;
  event_key: SmsEvent;
  source_kind: Kind;
  source_id: string;
  body_snapshot: string;
  provider_local_id: string;
  recipient_hint: string;
  attempts: number;
};
const labels: Record<SmsEvent, readonly string[]> = {
  customer_login: ['otp'],
  order_created: ['order_number'],
  payment_confirmed: ['order_number'],
  shipping_dispatched: ['order_number', 'shipping_provider', 'tracking_code'],
  order_delivered: ['order_number'],
  back_in_stock: ['product_name'],
};
export const testValues: Readonly<Record<string, string>> = {
  order_number: 'DM-20261009-TEST0001',
  shipping_provider: 'پست',
  tracking_code: 'TEST123456',
  product_name: 'محصول آزمایشی',
};
function dedupe(event: SmsEvent, source: Kind, id: string) {
  return 'sms-v1:' + event + ':' + source + ':' + id;
}
export async function enqueueSms(
  tx: TransactionContext,
  event: Exclude<SmsEvent, 'customer_login'>,
  kind: Kind,
  sourceId: string,
): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(sourceId)) throw new DomainError('ValidationError');
  const row = (
    await sql<{ id: string }>`
   insert into sms_delivery_log(id,event_key,template_version,dedupe_key,recipient_hint,state,
     source_kind,source_id,body_snapshot)
   select ${randomUUID()},t.event_key,t.published_version,${dedupe(event, kind, sourceId)},'••••',
     'pending',${kind},${sourceId}::uuid,t.published_body
   from sms_template t where t.event_key=${event} and t.channel='transactional'
      and t.enabled and t.published_body is not null and t.published_version is not null
   on conflict(dedupe_key) do nothing returning id
 `.execute(tx)
  ).rows[0];
  return row?.id ?? null;
}
async function recipientAndVariables(
  db: Database,
  job: Job,
  config: BackendConfig,
): Promise<{ mobile: string; values: Record<string, string> } | null> {
  if (job.source_kind === 'test')
    return config.smsOutbound.testRecipient
      ? { mobile: config.smsOutbound.testRecipient, values: { ...testValues } }
      : null;
  if (job.source_kind === 'restock') {
    const row = (
      await sql<{ phone: string; title: string }>`
    select p.phone,pr.title from back_in_stock_subscription s
    join customer_profile p on p.principal_id=s.customer_id and p.status='active'
    join customer_mobile_identity i on i.principal_id=p.principal_id
      and i.normalized_mobile=p.phone
    join product pr on pr.id=s.product_id
    where s.id=${job.source_id}::uuid and s.state='ready'
  `.execute(db)
    ).rows[0];
    return row?.phone ? { mobile: row.phone, values: { product_name: row.title } } : null;
  }
  let orderId: string | null = null;
  if (job.source_kind === 'order') orderId = job.source_id;
  if (job.source_kind === 'payment') {
    const row = (
      await sql<{ order_id: string }>`select order_id from payment where id=${job.source_id}::uuid
  `.execute(db)
    ).rows[0];
    orderId = row?.order_id ?? null;
  }
  if (job.source_kind === 'shipment') {
    const row = (
      await sql<{ order_id: string }>`select s.order_id from shipment_event e
    join shipment s on s.id=e.shipment_id
    where e.id=${job.source_id}::uuid and e.to_status in ('shipped','delivered')
  `.execute(db)
    ).rows[0];
    orderId = row?.order_id ?? null;
  }
  if (!orderId) return null;
  const row = (
    await sql<{
      phone: string | null;
      number: string;
      method: string | null;
      tracking: string | null;
    }>`
  select o.customer_phone phone,o.order_number number,s.method_name method,s.tracking_code tracking
  from commerce_order o left join shipment s on s.order_id=o.id
  where o.id=${orderId}::uuid
 `.execute(db)
  ).rows[0];
  if (!row?.phone) return null;
  if (job.event_key === 'shipping_dispatched' && !row.tracking) return null;
  return {
    mobile: row.phone,
    values: {
      order_number: row.number,
      shipping_provider: row.method ?? 'شرکت حمل‌ونقل',
      tracking_code: row.tracking ?? '',
    },
  };
}
async function mark(
  db: Database,
  id: string,
  state: 'failed' | 'accepted' | 'unknown' | 'delivered',
  info: { hint?: string; providerId?: string; failure?: string },
) {
  await sql`update sms_delivery_log set state=${state},
   recipient_hint=coalesce(${info.hint ?? null},recipient_hint),
   provider_message_id=coalesce(${info.providerId ?? null},provider_message_id),
   failure_code=${info.failure ?? null},updated_at=now(),
   checked_at=case when ${state} in ('accepted','unknown') then null else now() end,
   next_attempt_at=now()+interval '5 minutes' where id=${id} and state='sending'`.execute(db);
}
export async function dispatchSmsBatch(db: Database, config: BackendConfig): Promise<number> {
  if (!config.smsOutbound.enabled || config.sms.provider !== 'kavenegar' || !config.sms.sender)
    return 0;
  const rows = await writeTransaction(db, async (tx) => {
    await sql`select pg_advisory_xact_lock(446887552)`.execute(tx);
    await sql`update sms_delivery_log set state='failed',failure_code='notification_stale', updated_at=now() where state='pending' and created_at<now()-interval '24 hours'`.execute(
      tx,
    );
    const claimed = (
      await sql<Job>`
    select id,event_key,source_kind,source_id,body_snapshot,provider_local_id::text,recipient_hint,attempts
    from sms_delivery_log where state='pending' and next_attempt_at<=now() and created_at>=now()-interval '24 hours'
      and attempts<${config.smsOutbound.maxAttempts}
    order by created_at,id limit 5 for update skip locked
  `.execute(tx)
    ).rows;
    const out: Job[] = [];
    for (const job of claimed) {
      const gate = (
        await sql<{ enabled: boolean }>`select enabled from sms_template
      where event_key=${job.event_key} and channel='transactional'`.execute(tx)
      ).rows[0];
      if (!gate?.enabled) {
        await sql`update sms_delivery_log set state='failed',failure_code='template_disabled',
      updated_at=now() where id=${job.id}`.execute(tx);
        continue;
      }
      const cap = (
        await sql<{ cnt: string }>`select count(*)::text cnt from sms_delivery_log
     where attempts>0 and claimed_at >= current_date::timestamptz`.execute(tx)
      ).rows[0];
      if (Number(cap?.cnt ?? '0') >= config.smsOutbound.dailyCap) break;
      await sql`update sms_delivery_log set state='sending',attempts=attempts+1,
     claimed_at=now(),updated_at=now() where id=${job.id}`.execute(tx);
      out.push(job);
    }
    return out;
  });
  for (const job of rows) {
    try {
      const data = await recipientAndVariables(db, job, config);
      if (!data) {
        await mark(db, job.id, 'failed', { failure: 'recipient_missing' });
        continue;
      }
      const mobile = normalizeIranMobile(data.mobile);
      const hint = '••••' + mobile.slice(-4);
      if (job.source_kind === 'test' && mobile !== config.smsOutbound.testRecipient) {
        await mark(db, job.id, 'failed', { failure: 'test_recipient_denied' });
        continue;
      }
      if (labels[job.event_key].some((key) => !(key in data.values))) {
        await mark(db, job.id, 'failed', { hint, failure: 'invalid_template_fields' });
        continue;
      }
      const message = previewSms(job.body_snapshot, data.values);
      if (message.includes('{') || message.includes('}') || message.includes('—')) {
        await mark(db, job.id, 'failed', { hint, failure: 'unresolved_template' });
        continue;
      }
      const providerId = await sendTransactionalSms(
        config.sms,
        mobile,
        message,
        undefined,
        job.provider_local_id,
      );
      await mark(db, job.id, 'accepted', { hint, providerId });
    } catch (error) {
      // A lost provider response may follow successful acceptance. Never automatically send again.
      await mark(
        db,
        job.id,
        error instanceof SmsDeliveryError && error.reason === 'InvalidInput' ? 'failed' : 'unknown',
        {
          failure:
            error instanceof SmsDeliveryError
              ? 'provider_' + error.reason.toLowerCase()
              : 'provider_uncertain',
        },
      );
    }
  }
  return rows.length;
}
export async function recoverAndReconcileSms(db: Database, config: BackendConfig): Promise<number> {
  if (!config.smsOutbound.enabled || config.sms.provider !== 'kavenegar' || !config.sms.sender)
    return 0;
  await sql`update sms_delivery_log set state='unknown',failure_code='worker_interrupted',
   checked_at=null,updated_at=now()
   where state='sending' and claimed_at<now()-interval '90 seconds'`.execute(db);
  const jobs = (
    await sql<{ id: string; provider_local_id: string; attempts: number }>`
   select id,provider_local_id::text,attempts from sms_delivery_log
   where state in ('accepted','unknown') and
   (checked_at is null or checked_at<now()-interval '10 minutes')
   and created_at>now()-interval '7 days' and status_checks<12
   order by created_at,id limit 12
 `.execute(db)
  ).rows;
  for (const job of jobs) {
    try {
      const status = await lookupTransactionalSmsByLocalId(config.sms, job.provider_local_id);
      const next = status === 'delivered' ? 'delivered' : status === 'failed' ? 'failed' : null;
      await sql`update sms_delivery_log set state=coalesce(${next},state),
     checked_at=now(),status_checks=status_checks+1,updated_at=now() where id=${job.id}
     and state in ('accepted','unknown')`.execute(db);
    } catch {
      await sql`update sms_delivery_log set checked_at=now(),status_checks=status_checks+1 where id=${job.id}
     and state in ('accepted','unknown')`.execute(db);
    }
  }
  return jobs.length;
}

export async function queueControlledTestSms(
  tx: TransactionContext,
  config: BackendConfig,
  event: Exclude<SmsEvent, 'customer_login'>,
): Promise<string> {
  if (
    !config.smsOutbound.enabled ||
    config.sms.provider !== 'kavenegar' ||
    !config.sms.sender ||
    !config.smsOutbound.testRecipient
  )
    throw new DomainError('ServiceUnavailable');
  const id = await enqueueSms(tx, event, 'test', randomUUID());
  if (!id) throw new DomainError('InvalidStateTransition');
  return id;
}
