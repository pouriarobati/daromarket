import { sql } from 'kysely';
import { audit, type Schemas } from '../../foundation/records.js';
import { DomainError } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { expireHeldReservation } from '../inventory/reservations.js';

type IssueCode = Schemas['ReconciliationIssueCode'];
type Severity = Schemas['ReconciliationSeverity'];

type OrderIssueRow = {
  code: IssueCode;
  severity: Severity;
  order_id: string | null;
  order_number: string | null;
  payment_id: string | null;
  reservation_id: string | null;
  order_payment_status: Schemas['ReconciliationIssue']['orderPaymentStatus'];
  payment_state: Schemas['ReconciliationIssue']['paymentState'];
  reservation_state: Schemas['ReconciliationIssue']['reservationState'];
  order_total_irr: string | null;
  payment_amount_irr: string | null;
  detected_at: Date;
};

type BalanceIssueRow = {
  account_id: string;
  reserved: string;
  expected_reserved: string;
  detected_at: Date;
};

function count(value: number | string | bigint | null | undefined): number {
  const result = Number(value ?? 0);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Unsafe reconciliation count');
  return result;
}

function issue(row: OrderIssueRow): Schemas['ReconciliationIssue'] {
  return {
    code: row.code,
    severity: row.severity,
    orderId: row.order_id,
    orderNumber: row.order_number,
    paymentId: row.payment_id,
    reservationId: row.reservation_id,
    inventoryAccountId: null,
    orderPaymentStatus: row.order_payment_status,
    paymentState: row.payment_state,
    reservationState: row.reservation_state,
    orderTotalIrr: row.order_total_irr,
    paymentAmountIrr: row.payment_amount_irr,
    reservedQuantity: null,
    expectedReservedQuantity: null,
    repairAction: row.code === 'stale_held_reservation' ? 'expire_reservation' : null,
    detectedAt: row.detected_at.toISOString(),
  };
}

export async function reconciliationReport(
  tx: TransactionContext,
): Promise<Schemas['ReconciliationReport']> {
  const orderIssues = (
    await sql<OrderIssueRow>`
      with joined as (
        select
          o.id order_id,
          o.order_number,
          o.payment_status order_payment_status,
          o.total_irr::text order_total_irr,
          o.reservation_id,
          r.order_id reservation_order_id,
          r.state reservation_state,
          r.expires_at,
          p.id payment_id,
          p.state payment_state,
          p.amount_irr::text payment_amount_irr,
          exists(
            select 1 from payment_attempt pa
            where pa.payment_id=p.id and pa.state='captured'
          ) captured_attempt
        from commerce_order o
        left join inventory_reservation r on r.id=o.reservation_id
        left join payment p on p.order_id=o.id
      )
      select 'stale_held_reservation'::text code,'warning'::text severity,
        order_id,order_number,payment_id,reservation_id,order_payment_status,payment_state,
        reservation_state,order_total_irr,payment_amount_irr,now() detected_at
      from joined
      where reservation_state='held' and expires_at<=now()
      union all
      select 'order_reservation_mismatch','error',
        order_id,order_number,payment_id,reservation_id,order_payment_status,payment_state,
        reservation_state,order_total_irr,payment_amount_irr,now()
      from joined
      where reservation_id is not null
        and (reservation_order_id is null or reservation_order_id<>order_id)
      union all
      select 'paid_reservation_not_committed','critical',
        order_id,order_number,payment_id,reservation_id,order_payment_status,payment_state,
        reservation_state,order_total_irr,payment_amount_irr,now()
      from joined
      where order_payment_status in ('paid','refunded')
        and coalesce(reservation_state,'missing') not in ('committed','restored')
      union all
      select 'unpaid_committed_reservation','critical',
        order_id,order_number,payment_id,reservation_id,order_payment_status,payment_state,
        reservation_state,order_total_irr,payment_amount_irr,now()
      from joined
      where order_payment_status in ('unpaid','failed','authorized')
        and reservation_state in ('committed','restored')
      union all
      select 'payment_order_state_mismatch','error',
        order_id,order_number,payment_id,reservation_id,order_payment_status,payment_state,
        reservation_state,order_total_irr,payment_amount_irr,now()
      from joined
      where payment_id is not null and (
        (payment_state='captured' and order_payment_status<>'paid')
        or (payment_state='refunded' and order_payment_status<>'refunded')
        or (payment_state='authorized' and order_payment_status<>'authorized')
        or (payment_state='failed' and order_payment_status not in ('failed','paid','refunded'))
      )
      union all
      select 'payment_amount_mismatch','critical',
        order_id,order_number,payment_id,reservation_id,order_payment_status,payment_state,
        reservation_state,order_total_irr,payment_amount_irr,now()
      from joined
      where payment_id is not null and payment_amount_irr<>order_total_irr
      union all
      select 'captured_attempt_payment_mismatch','error',
        order_id,order_number,payment_id,reservation_id,order_payment_status,payment_state,
        reservation_state,order_total_irr,payment_amount_irr,now()
      from joined
      where captured_attempt=true and payment_state not in ('captured','refunded')
      order by severity desc,code,order_number nulls last
      limit 200
    `.execute(tx)
  ).rows;

  const balanceIssues = (
    await sql<BalanceIssueRow>`
      select
        ia.id account_id,
        ia.reserved::text reserved,
        coalesce(sum(irl.quantity) filter(where ir.state='held'),0)::text expected_reserved,
        now() detected_at
      from inventory_account ia
      left join inventory_reservation_line irl on irl.account_id=ia.id
      left join inventory_reservation ir on ir.id=irl.reservation_id
      group by ia.id,ia.reserved
      having ia.reserved<>coalesce(sum(irl.quantity) filter(where ir.state='held'),0)
      order by ia.id
      limit 100
    `.execute(tx)
  ).rows;

  const items: Schemas['ReconciliationIssue'][] = [
    ...orderIssues.map(issue),
    ...balanceIssues.map((row) => ({
      code: 'inventory_reserved_balance_mismatch' as const,
      severity: 'critical' as const,
      orderId: null,
      orderNumber: null,
      paymentId: null,
      reservationId: null,
      inventoryAccountId: row.account_id,
      orderPaymentStatus: null,
      paymentState: null,
      reservationState: null,
      orderTotalIrr: null,
      paymentAmountIrr: null,
      reservedQuantity: row.reserved,
      expectedReservedQuantity: row.expected_reserved,
      repairAction: null,
      detectedAt: row.detected_at.toISOString(),
    })),
  ];

  const codes: IssueCode[] = [
    'stale_held_reservation',
    'order_reservation_mismatch',
    'paid_reservation_not_committed',
    'unpaid_committed_reservation',
    'payment_order_state_mismatch',
    'payment_amount_mismatch',
    'captured_attempt_payment_mismatch',
    'inventory_reserved_balance_mismatch',
  ];
  return {
    total: items.length,
    critical: items.filter((item) => item.severity === 'critical').length,
    error: items.filter((item) => item.severity === 'error').length,
    warning: items.filter((item) => item.severity === 'warning').length,
    counts: codes.map((code) => ({
      code,
      count: count(items.filter((item) => item.code === code).length),
    })),
    items,
  };
}

export async function expireReservationRepair(
  tx: TransactionContext,
  actor: Actor,
  reservationId: string,
): Promise<Schemas['ReconciliationRepairResult']> {
  const before = (
    await sql<{ state: string; expires_at: Date }>`
      select state,expires_at from inventory_reservation where id=${reservationId} for update
    `.execute(tx)
  ).rows[0];
  if (!before) throw new DomainError('ResourceNotFound');
  if (before.state !== 'held' || before.expires_at.getTime() > Date.now())
    throw new DomainError('InvalidStateTransition', { reasonCode: 'ReservationNotExpiredHeld' });

  await expireHeldReservation(tx, reservationId);
  await audit(tx, actor, 'inventory.reservation.expire', 'InventoryReservation', reservationId, [
    'state',
  ]);
  return { reservationId, state: 'expired' };
}
