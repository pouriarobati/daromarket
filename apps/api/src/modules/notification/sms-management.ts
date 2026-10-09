import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { audit } from '../../foundation/records.js';

export const smsEventFields = {
  customer_login: ['otp'],
  order_created: ['order_number'],
  payment_confirmed: ['order_number'],
  shipping_dispatched: ['order_number', 'shipping_provider', 'tracking_code'],
  order_delivered: ['order_number'],
  back_in_stock: ['product_name'],
} as const;
export type SmsEvent = keyof typeof smsEventFields;

export type SmsTemplate = {
  eventKey: SmsEvent;
  title: string;
  channel: 'otp' | 'transactional';
  variables: string[];
  draftBody: string;
  draftProviderTemplate: string | null;
  publishedBody: string | null;
  publishedApproved: boolean;
  publishedProviderTemplate: string | null;
  enabled: boolean;
  providerApproval: 'unverified' | 'PendingReview' | 'Approved' | 'Rejected';
  version: string;
  publishedVersion: number | null;
  updatedAt: string;
};
type Row = {
  id: string;
  event_key: SmsEvent;
  title: string;
  channel: 'otp' | 'transactional';
  variables: string[];
  draft_body: string;
  draft_provider_template: string | null;
  published_body: string | null;
  published_provider_template: string | null;
  published_approved: boolean;
  enabled: boolean;
  provider_approval: SmsTemplate['providerApproval'];
  version: number;
  published_version: number | null;
  updated_at: Date;
};
function view(row: Row): SmsTemplate {
  return {
    eventKey: row.event_key,
    title: row.title,
    channel: row.channel,
    variables: row.variables,
    draftBody: row.draft_body,
    draftProviderTemplate: row.draft_provider_template,
    publishedBody: row.published_body,
    publishedProviderTemplate: row.published_provider_template,
    publishedApproved: row.published_approved,
    enabled: row.enabled,
    providerApproval: row.provider_approval,
    version: String(row.version),
    publishedVersion: row.published_version,
    updatedAt: row.updated_at.toISOString(),
  };
}
export function tokens(body: string): string[] {
  const values = new Set<string>();
  const found = body.matchAll(/\{([^{}]+)\}/g);
  for (const match of found) values.add(match[1]!);
  return [...values];
}
export function validateSmsBody(
  event: SmsEvent,
  body: string,
  providerTemplate: string | null,
): void {
  const allowed = smsEventFields[event];
  if (
    !body ||
    body.trim() !== body ||
    body.length > 1800 ||
    body.length < 6 ||
    /[{}]/.test(body.replace(/\{[a-z_]+\}/g, '')) ||
    tokens(body).some((token) => !(allowed as readonly string[]).includes(token)) ||
    allowed.some((field) => !tokens(body).includes(field))
  )
    throw new DomainError('ValidationError');
  if (
    event === 'customer_login' &&
    (!providerTemplate ||
      !/^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(providerTemplate) ||
      !body.includes('{otp}'))
  )
    throw new DomainError('ValidationError');
  if (providerTemplate && !/^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(providerTemplate))
    throw new DomainError('ValidationError');
}
export function previewSms(body: string, values: Record<string, string>): string {
  return body.replace(/\{([a-z_]+)\}/g, (_, field: string) => values[field] ?? '—');
}
async function current(tx: TransactionContext, id: string, lock = false): Promise<Row> {
  if (!(id in smsEventFields)) throw new DomainError('ResourceNotFound');
  const r = (
    await sql<Row>`select id,event_key,title,channel,variables,draft_body,draft_provider_template,
    published_body,published_provider_template,published_approved,enabled,provider_approval,version,
    published_version,updated_at from sms_template where event_key=${id}
    ${lock ? sql`for update` : sql``}`.execute(tx)
  ).rows[0];
  if (!r) throw new DomainError('ResourceNotFound');
  return r;
}
export async function listTemplates(tx: TransactionContext): Promise<{ items: SmsTemplate[] }> {
  const rows = (
    await sql<Row>`select id,event_key,title,channel,variables,draft_body,
    draft_provider_template,published_body,published_provider_template,published_approved,enabled,
    provider_approval,version,published_version,updated_at from sms_template
    order by case event_key when 'customer_login' then 0
    when 'order_created' then 1 when 'payment_confirmed' then 2
    when 'shipping_dispatched' then 3 when 'order_delivered' then 4 else 5 end`.execute(tx)
  ).rows;
  return { items: rows.map(view) };
}
export async function history(tx: TransactionContext, event: string) {
  await current(tx, event);
  return {
    items: (
      await sql<{
        version: number;
        action: string;
        body: string;
        provider_template: string | null;
        reason: string;
        created_at: Date;
      }>`select version,action,body,provider_template,reason,created_at
    from sms_template_revision where event_key=${event} order by version desc limit 60`.execute(tx)
    ).rows.map((x) => ({
      version: String(x.version),
      action: x.action,
      body: x.body,
      providerTemplate: x.provider_template,
      reason: x.reason,
      createdAt: x.created_at.toISOString(),
    })),
  };
}
async function record(
  tx: TransactionContext,
  actor: Actor,
  row: Row,
  action: string,
  reason: string,
) {
  await sql`insert into sms_template_revision
    (id,event_key,version,action,body,provider_template,actor_id,reason)
    values(${randomUUID()},${row.event_key},${row.version},${action},
      ${row.draft_body},${row.draft_provider_template},${actor.principalId},${reason})`.execute(tx);
  await audit(
    tx,
    actor,
    'sms.template.' + action,
    'SmsTemplate',
    row.id,
    ['draftBody', 'providerTemplate', 'enabled', 'publishedBody', 'publishedVersion'],
    reason,
  );
}
type Write = { body: string; providerTemplate: string | null; reason: string };
function reasonValid(reason: string): boolean {
  return !!reason && reason.trim() === reason && reason.length >= 3 && reason.length <= 500;
}
export async function updateTemplate(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Write,
) {
  const row = await current(tx, id, true);
  requireVersion(row.version.toString(), expected);
  if (!reasonValid(input.reason)) throw new DomainError('ValidationError');
  validateSmsBody(row.event_key, input.body, input.providerTemplate);
  const providerChanged =
    row.draft_provider_template !== input.providerTemplate || row.draft_body !== input.body;
  await sql`update sms_template set draft_body=${input.body},
    draft_provider_template=${input.providerTemplate},
    provider_approval=case when ${providerChanged && row.channel === 'otp'} then 'unverified' else provider_approval end,
    version=version+1,updated_at=now() where event_key=${id}`.execute(tx);
  const updated = await current(tx, id);
  await record(tx, actor, updated, 'save', input.reason);
  return view(updated);
}
export async function publishTemplate(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: { reason: string },
  providerApproved: boolean,
) {
  const row = await current(tx, id, true);
  requireVersion(row.version.toString(), expected);
  if (!reasonValid(input.reason)) throw new DomainError('ValidationError');
  validateSmsBody(row.event_key, row.draft_body, row.draft_provider_template);
  if (row.channel === 'otp' && !providerApproved) throw new DomainError('InvalidStateTransition');
  await sql`update sms_template set published_body=draft_body,
    published_provider_template=draft_provider_template,
    provider_approval=case when channel='otp' then 'Approved' else provider_approval end,
    published_approved=case when channel='otp' then true else published_approved end,
    enabled=true,version=version+1,published_version=version+1,
    published_at=now(),updated_at=now() where event_key=${id}`.execute(tx);
  const updated = await current(tx, id);
  await record(tx, actor, updated, 'publish', input.reason);
  return view(updated);
}
export async function toggleTemplate(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: { enabled: boolean; reason: string },
) {
  const row = await current(tx, id, true);
  requireVersion(row.version.toString(), expected);
  if (!reasonValid(input.reason)) throw new DomainError('ValidationError');
  if (input.enabled && !row.published_body) throw new DomainError('InvalidStateTransition');
  await sql`update sms_template set enabled=${input.enabled},
    version=version+1,updated_at=now() where event_key=${id}`.execute(tx);
  const updated = await current(tx, id);
  await record(tx, actor, updated, 'toggle', input.reason);
  return view(updated);
}
export async function deliveries(tx: TransactionContext) {
  return {
    items: (
      await sql<{
        id: string;
        event_key: string;
        template_version: number | null;
        recipient_hint: string;
        state: string;
        provider_message_id: string | null;
        failure_code: string | null;
        created_at: Date;
      }>`select id,event_key,template_version,recipient_hint,state,provider_message_id,
    failure_code,created_at from sms_delivery_log order by created_at desc,id desc limit 100`.execute(
        tx,
      )
    ).rows.map((row) => ({
      id: row.id,
      eventKey: row.event_key,
      templateVersion: row.template_version,
      recipientHint: row.recipient_hint,
      state: row.state,
      providerMessageId: row.provider_message_id,
      failureCode: row.failure_code,
      createdAt: row.created_at.toISOString(),
    })),
  };
}
export async function submitRecord(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) {
  const row = await current(tx, id, true);
  requireVersion(row.version.toString(), expected);
  if (row.channel !== 'otp' || !reasonValid(reason) || !row.draft_provider_template)
    throw new DomainError('ValidationError');
  await sql`update sms_template set provider_approval='PendingReview',
    version=version+1,updated_at=now() where event_key=${id}`.execute(tx);
  const updated = await current(tx, id);
  await record(tx, actor, updated, 'submit', reason);
  return view(updated);
}
export async function syncApproval(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  state: 'Approved' | 'PendingReview' | 'Rejected',
  reason: string,
) {
  const row = await current(tx, id, true);
  requireVersion(row.version.toString(), expected);
  if (row.channel !== 'otp' || !reasonValid(reason)) throw new DomainError('ValidationError');
  await sql`update sms_template set provider_approval=${state},
    version=version+1,updated_at=now() where event_key=${id}`.execute(tx);
  const updated = await current(tx, id);
  await record(tx, actor, updated, 'sync', reason);
  return view(updated);
}
export async function otpProviderTemplate(tx: TransactionContext): Promise<string | null> {
  const row = await current(tx, 'customer_login');
  return row.enabled && row.published_approved ? row.published_provider_template : null;
}
