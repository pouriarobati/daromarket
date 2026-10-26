import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import {
  writeTransaction,
  type Database,
  type TransactionContext,
} from '../../foundation/transaction.js';
import {
  type DigipayInstallmentType,
  validDigipayTrackingCode,
  type DigipayGateway,
} from './digipay.js';

/**
 * Persist the Digipay purchase proof atomically with the existing Payment capture.
 * The provider ID is the immutable payment_attempt.id. Replay must match every fact.
 */
export async function recordDigipayPurchase(
  tx: TransactionContext,
  purchase: {
    attemptId: string;
    trackingCode: string;
    type: DigipayInstallmentType;
    amountIrr: string;
  },
): Promise<void> {
  if (
    !validDigipayTrackingCode(purchase.trackingCode) ||
    ![5, 13].includes(purchase.type) ||
    !/^[1-9][0-9]{0,15}$/.test(purchase.amountIrr)
  )
    throw new DomainError('ValidationError');

  await sql`
    insert into payment_digipay_purchase(attempt_id,tracking_code,ticket_type,verified_amount_irr)
    values(${purchase.attemptId},${purchase.trackingCode},
           ${purchase.type},${purchase.amountIrr})
    on conflict(attempt_id) do nothing
  `.execute(tx);
  const existing = (
    await sql<{
      tracking_code: string;
      ticket_type: number;
      verified_amount_irr: string;
    }>`
    select tracking_code,ticket_type,verified_amount_irr::text
    from payment_digipay_purchase where attempt_id=${purchase.attemptId}
    for update
  `.execute(tx)
  ).rows[0];
  if (
    !existing ||
    existing.tracking_code !== purchase.trackingCode ||
    existing.ticket_type !== purchase.type ||
    existing.verified_amount_irr !== purchase.amountIrr
  )
    throw new DomainError('Conflict', { reasonCode: 'DigipayPurchaseProofMismatch' });
}

export interface DigipayDeliveryClaim {
  attemptId: string;
  claimId: string;
  type: DigipayInstallmentType;
  trackingCode: string;
  invoiceNumber: string;
  deliveryDate: number;
  products: string[];
}

/**
 * A delivered Order is the only business proof eligible for provider delivery.
 * A claim is persisted before any external call. Inconclusive responses are
 * never automatically retried, because the PSP may have accepted the delivery.
 */
export async function claimDigipayDelivery(db: Database): Promise<DigipayDeliveryClaim | null> {
  return writeTransaction(db, async (tx) => {
    const purchase = (
      await sql<{
        attempt_id: string;
        tracking_code: string;
        ticket_type: number;
        order_id: string;
        order_number: string;
      }>`
      select d.attempt_id,d.tracking_code,d.ticket_type,
        o.id order_id,o.order_number
      from payment_digipay_purchase d
      join payment_attempt pa on pa.id=d.attempt_id and pa.provider_code='digipay-upg'
      join payment p on p.id=pa.payment_id and p.state='captured'
      join commerce_order o on o.id=p.order_id
        and o.status='delivered' and o.fulfillment_status='delivered'
        and o.payment_status='paid'
      where d.delivery_state='pending'
      order by d.verified_at,d.attempt_id
      for update of d skip locked
      limit 1
    `.execute(tx)
    ).rows[0];
    if (!purchase) return null;
    const delivered = (
      await sql<{ occurred_at: Date }>`
      select occurred_at from order_status_history
      where order_id=${purchase.order_id} and to_status='delivered'
      order by occurred_at desc,id desc limit 1
    `.execute(tx)
    ).rows[0];
    const lines = (
      await sql<{ sku_code: string | null; quantity: number }>`
      select sku_code,quantity from commerce_order_line
      where order_id=${purchase.order_id} order by position
    `.execute(tx)
    ).rows;
    const claimId = randomUUID();
    const products = lines.flatMap((line) =>
      line.sku_code && Number.isSafeInteger(line.quantity) && line.quantity > 0
        ? Array<string>(Math.min(line.quantity, 100)).fill(line.sku_code)
        : [],
    );
    const date = delivered?.occurred_at.getTime();
    const complete = Boolean(
      date &&
      Number.isSafeInteger(date) &&
      date <= Date.now() &&
      lines.length &&
      lines.every((line) => line.sku_code && line.quantity > 0 && line.quantity <= 100) &&
      products.length > 0 &&
      products.length <= 100 &&
      purchase.order_number,
    );
    if (!complete) {
      await sql`
        update payment_digipay_purchase
        set delivery_state='needs_reconciliation',delivery_claim_id=${claimId},
            delivery_claimed_at=now(),updated_at=now()
        where attempt_id=${purchase.attempt_id} and delivery_state='pending'
      `.execute(tx);
      return null;
    }
    const request = {
      attemptId: purchase.attempt_id,
      claimId,
      type: purchase.ticket_type as DigipayInstallmentType,
      trackingCode: purchase.tracking_code,
      invoiceNumber: purchase.order_number,
      deliveryDate: date!,
      products,
    };
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          type: request.type,
          trackingCode: request.trackingCode,
          invoiceNumber: request.invoiceNumber,
          deliveryDate: request.deliveryDate,
          products: request.products,
        }),
      )
      .digest('hex');
    await sql`
      update payment_digipay_purchase
      set delivery_state='claimed',delivery_claim_id=${claimId},
          delivery_claimed_at=now(),delivery_invoice=${request.invoiceNumber},
          delivery_request_hash=${requestHash},updated_at=now()
      where attempt_id=${purchase.attempt_id} and delivery_state='pending'
    `.execute(tx);
    return request;
  });
}

export async function processDigipayDelivery(
  db: Database,
  gateway: Pick<DigipayGateway, 'deliver'>,
): Promise<'idle' | 'delivered' | 'needs_reconciliation'> {
  const claim = await claimDigipayDelivery(db);
  if (!claim) return 'idle';
  let succeeded = false;
  try {
    await gateway.deliver({
      trackingCode: claim.trackingCode,
      type: claim.type,
      deliveryDate: claim.deliveryDate,
      invoiceNumber: claim.invoiceNumber,
      products: claim.products,
    });
    succeeded = true;
  } catch {
    // Missing receipt, transport timeout and PSP rejection are all ambiguous
    // from the perspective of a financial commitment. Operator review is required.
  }
  await writeTransaction(db, async (tx) => {
    const changed = (
      await sql<{ attempt_id: string }>`
      update payment_digipay_purchase
      set delivery_state=${succeeded ? 'delivered' : 'needs_reconciliation'},
          delivered_at=${succeeded ? new Date() : null},
          updated_at=now()
      where attempt_id=${claim.attemptId} and delivery_state='claimed'
        and delivery_claim_id=${claim.claimId}
      returning attempt_id
    `.execute(tx)
    ).rows;
    if (changed.length !== 1)
      throw new DomainError('Conflict', {
        reasonCode: 'DigipayDeliveryClaimLost',
      });
  });
  return succeeded ? 'delivered' : 'needs_reconciliation';
}
