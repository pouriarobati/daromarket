import { randomUUID } from 'node:crypto';
import { sql, type RawBuilder } from 'kysely';
import type { components } from '@daromarket/api-contracts';
import type { Actor, TransactionContext } from './transaction.js';
import { requiredRow } from './domain-error.js';
export type Schemas = components['schemas'];
export async function value<T>(
  tx: TransactionContext,
  query: RawBuilder<{ value: T }>,
): Promise<T> {
  return requiredRow((await query.execute(tx)).rows[0]).value;
}
export async function audit(
  tx: TransactionContext,
  actor: Actor,
  action: string,
  type: string,
  id: string,
  fields: string[] = [],
  reason: string | null = null,
): Promise<void> {
  await sql`insert into audit_log(id,actor_principal_id,actor_service_code,realm,action_code,resource_type,resource_id,
    after_diff,reason,operation_id,request_id) values(${randomUUID()},${actor.principalId},${actor.serviceCode},
    ${actor.principalId ? 'staff' : 'service'},${action},${type},${id},${JSON.stringify({ fields })}::jsonb,
    ${reason},${actor.operationId},${actor.requestId})`.execute(tx);
}
const registry: Record<string, string[]> = {
  'media.processing.requested.v1': ['media.processor'],
  'media.cleanup.requested.v1': ['media.cleanup'],
  'media.failed.v1': ['media.failure'],
};
const allowed = new Set([
  'catalog.product.published.v1',
  'catalog.product.updated.v1',
  'catalog.product.unpublished.v1',
  'catalog.product.archived.v1',
  'taxonomy.category.changed.v1',
  'taxonomy.brand.changed.v1',
  'pricing.sku.changed.v1',
  'promotion.campaign.changed.v1',
  'inventory.account.adjusted.v1',
  'media.processing.requested.v1',
  'media.cleanup.requested.v1',
  'media.failed.v1',
  'media.processed.v1',
  'seo.route.changed.v1',
  'order.created.v1',
  'payment.captured.v1',
  'payment.failed.v1',
  'payment.refunded.v1',
]);
const eventFields: Record<string, string[]> = {
  'catalog.product.published.v1': ['productId', 'productVersion', 'policyVersion', 'routeId'],
  'catalog.product.updated.v1': ['productId', 'productVersion', 'changedFieldCodes'],
  'catalog.product.unpublished.v1': ['productId', 'productVersion', 'reasonCode'],
  'catalog.product.archived.v1': ['productId', 'productVersion', 'reasonCode'],
  'taxonomy.brand.changed.v1': ['brandId', 'brandVersion', 'changedFieldCodes'],
  'taxonomy.category.changed.v1': [
    'categoryId',
    'categoryVersion',
    'structureVersion',
    'changedFieldCodes',
  ],
  'pricing.sku.changed.v1': ['timelineId', 'skuId', 'timelineVersion', 'selectedRevisionId'],
  'promotion.campaign.changed.v1': ['promotionId', 'promotionVersion', 'changeCode'],
  'inventory.account.adjusted.v1': ['accountId', 'accountVersion', 'operationId', 'movementIds'],
  'media.processing.requested.v1': [
    'assetId',
    'assetVersion',
    'pinnedSourceVersion',
    'profileVersion',
  ],
  'media.processed.v1': ['assetId', 'assetVersion', 'manifestVersion'],
  'media.cleanup.requested.v1': ['assetId', 'assetVersion', 'retirementClaim'],
  'media.failed.v1': ['assetId', 'assetVersion', 'safeFailureCode'],
  'seo.route.changed.v1': ['routeId', 'routeVersion', 'operationId'],
  'order.created.v1': ['orderId', 'orderNumber', 'reservationId'],
  'payment.captured.v1': ['paymentId', 'orderId', 'attemptId', 'providerCode'],
  'payment.failed.v1': ['paymentId', 'orderId', 'attemptId', 'providerCode'],
  'payment.refunded.v1': ['paymentId', 'orderId', 'refundId', 'providerCode'],
};
export function validEvent(
  type: string,
  version: number,
  payload: Record<string, unknown>,
): boolean {
  const fields = eventFields[type];
  if (version !== 1 || !fields || Object.keys(payload).length !== fields.length) return false;
  return fields.every((field) => {
    const v = payload[field];
    if (field === 'changedFieldCodes')
      return (
        Array.isArray(v) &&
        v.length <= 50 &&
        v.every((x) => typeof x === 'string' && /^[A-Za-z0-9_.]{1,64}$/.test(x))
      );
    if (field === 'movementIds')
      return (
        Array.isArray(v) &&
        v.length <= 100 &&
        v.every((x) => typeof x === 'string' && /^[a-f0-9-]{36}$/.test(x))
      );
    if (typeof v !== 'string') return false;
    if (field.endsWith('Id') || field === 'retirementClaim')
      return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
    if (field === 'pinnedSourceVersion') return /^[a-f0-9]{64}$/.test(v);
    if (field === 'orderNumber') return /^DM-[0-9]{8}-[A-Z0-9]{8}$/.test(v);
    if (field === 'providerCode') return /^[a-z][a-z0-9_.-]{1,63}$/.test(v);
    if (field === 'policyVersion') return v === 'product-publish-v1';
    if (field === 'profileVersion')
      return [
        'product-image-v1',
        'product-image-v2',
        'product-image-v3',
        'product-image-v4',
        'banner-image-v1',
      ].includes(v);
    if (field.endsWith('Version')) return /^[1-9][0-9]*$/.test(v);
    return /^[a-z][a-z0-9_.]{0,63}$/.test(v);
  });
}
export async function appendEvent(
  tx: TransactionContext,
  actor: Actor,
  type: string,
  aggregate: string,
  id: string,
  version: string,
  payload: Record<string, unknown>,
): Promise<string> {
  if (
    !allowed.has(type) ||
    !validEvent(type, 1, payload) ||
    Buffer.byteLength(JSON.stringify(payload)) > 65536
  )
    throw new Error('Invalid owner event');
  const eventId = randomUUID();
  await sql`insert into outbox_event(id,event_type,aggregate_type,aggregate_id,aggregate_version,schema_version,payload,
    operation_id,request_id,correlation_id,registry_version) values(${eventId},${type},${aggregate},${id},${version},1,
    ${JSON.stringify(payload)}::jsonb,${actor.operationId},${actor.requestId},${actor.requestId},'product-slice-v1')`.execute(
    tx,
  );
  for (const consumer of registry[type] ?? []) {
    await sql`insert into outbox_delivery(id,event_id,consumer_code,state) values(${randomUUID()},${eventId},${consumer},'pending')`.execute(
      tx,
    );
  }
  return eventId;
}
