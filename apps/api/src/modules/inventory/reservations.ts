import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import {
  serviceActor,
  writeTransaction,
  type Database,
  type TransactionContext,
} from '../../foundation/transaction.js';
import { createNotification } from '../notification/application.js';

const reservationTtlMinutes = 15;

type HoldLine = {
  skuId: string;
  quantity: number;
};

async function reserveLine(
  tx: TransactionContext,
  reservationId: string,
  line: HoldLine,
  operationId: string,
): Promise<void> {
  const account = (
    await sql<{
      id: string;
      on_hand: string;
      reserved: string;
      version: string;
    }>`
      select a.id,a.on_hand::text,a.reserved::text,a.version::text
      from inventory_account a
      join stock_location l on l.id=a.stock_location_id and l.status='active'
      where a.sku_id=${line.skuId}
      order by a.id
      limit 1
      for update of a
    `.execute(tx)
  ).rows[0];
  if (!account) throw new DomainError('InventoryUnavailable', { skuId: line.skuId });

  const beforeOnHand = BigInt(account.on_hand);
  const beforeReserved = BigInt(account.reserved);
  const quantity = BigInt(line.quantity);
  if (beforeOnHand - beforeReserved < quantity)
    throw new DomainError('InventoryUnavailable', { skuId: line.skuId });

  const afterReserved = beforeReserved + quantity;
  const nextVersion = (BigInt(account.version) + 1n).toString();
  const reservationLineId = randomUUID();

  await sql`
    update inventory_account
    set reserved=${afterReserved.toString()},version=${nextVersion},updated_at=now()
    where id=${account.id}
  `.execute(tx);
  await sql`
    insert into inventory_reservation_line(id,reservation_id,account_id,sku_id,quantity)
    values(${reservationLineId},${reservationId},${account.id},${line.skuId},${line.quantity})
  `.execute(tx);
  await sql`
    insert into inventory_movement(
      id,account_id,operation_id,cause_line_id,reason_code,reason,
      actor_principal_id,actor_service_code,source_reference,request_id,
      on_hand_delta,reserved_delta,before_on_hand,before_reserved,after_on_hand,after_reserved
    ) values(
      ${randomUUID()},${account.id},${operationId},${reservationLineId},
      'reservation_hold','Checkout inventory reservation',
      null,'storefront-checkout',${reservationId},${randomUUID()},
      0,${quantity.toString()},${beforeOnHand.toString()},${beforeReserved.toString()},
      ${beforeOnHand.toString()},${afterReserved.toString()}
    )
  `.execute(tx);
}

export async function holdReservation(
  tx: TransactionContext,
  checkoutAttemptId: string,
  orderId: string,
  lines: HoldLine[],
): Promise<{ id: string; expiresAt: string }> {
  if (!lines.length) throw new DomainError('ValidationError');
  const reservationId = randomUUID();
  const expiresAt = (
    await sql<{ value: Date }>`
      select transaction_timestamp() + (${reservationTtlMinutes} * interval '1 minute') as value
    `.execute(tx)
  ).rows[0]!.value;

  await sql`
    insert into inventory_reservation(id,checkout_attempt_id,order_id,expires_at)
    values(${reservationId},${checkoutAttemptId},${orderId},${expiresAt})
  `.execute(tx);

  const actor = serviceActor('storefront-checkout');
  for (const line of [...lines].sort((a, b) => a.skuId.localeCompare(b.skuId)))
    await reserveLine(tx, reservationId, line, actor.operationId);

  return { id: reservationId, expiresAt: expiresAt.toISOString() };
}

async function releaseReservation(
  tx: TransactionContext,
  reservationId: string,
  state: 'released' | 'expired',
): Promise<void> {
  const reservation = (
    await sql<{ id: string; order_id: string; state: string }>`
      select id,order_id,state from inventory_reservation
      where id=${reservationId} for update
    `.execute(tx)
  ).rows[0];
  if (!reservation || reservation.state !== 'held') return;

  const lines = (
    await sql<{ id: string; account_id: string; quantity: string }>`
      select id,account_id,quantity::text
      from inventory_reservation_line
      where reservation_id=${reservationId}
      order by account_id
    `.execute(tx)
  ).rows;
  const actor = serviceActor('inventory-reservation-worker');

  for (const line of lines) {
    const account = (
      await sql<{ on_hand: string; reserved: string; version: string }>`
        select on_hand::text,reserved::text,version::text
        from inventory_account where id=${line.account_id} for update
      `.execute(tx)
    ).rows[0]!;
    const beforeReserved = BigInt(account.reserved);
    const quantity = BigInt(line.quantity);
    if (beforeReserved < quantity) throw new Error('Reservation balance corruption');
    const afterReserved = beforeReserved - quantity;
    const onHand = BigInt(account.on_hand);
    await sql`
      update inventory_account
      set reserved=${afterReserved.toString()},version=version+1,updated_at=now()
      where id=${line.account_id}
    `.execute(tx);
    await sql`
      insert into inventory_movement(
        id,account_id,operation_id,cause_line_id,reason_code,reason,
        actor_principal_id,actor_service_code,source_reference,request_id,
        on_hand_delta,reserved_delta,before_on_hand,before_reserved,after_on_hand,after_reserved
      ) values(
        ${randomUUID()},${line.account_id},${actor.operationId},${line.id},
        'reservation_release',${state === 'expired' ? 'Reservation expired' : 'Reservation released'},
        null,${actor.serviceCode},${reservationId},${actor.requestId},
        0,${(-quantity).toString()},${onHand.toString()},${beforeReserved.toString()},
        ${onHand.toString()},${afterReserved.toString()}
      )
    `.execute(tx);
  }
  await sql`
    update inventory_reservation set state=${state},updated_at=now()
    where id=${reservationId}
  `.execute(tx);

  if (state === 'expired') {
    await createNotification(tx, {
      dedupeKey: 'reservation-expired:' + reservationId,
      severity: 'warning',
      title: 'رزرو موجودی منقضی شد',
      body: 'رزرو موجودی سفارش قبل از تکمیل پرداخت منقضی شد.',
      audienceCapability: 'order.read',
      resourceType: 'Order',
      resourceId: reservation.order_id,
    });
    const order = (
      await sql<{ status: string }>`
        select status from commerce_order where id=${reservation.order_id} for update
      `.execute(tx)
    ).rows[0];
    if (order?.status === 'pending') {
      await sql`
        update commerce_order
        set status='cancelled',fulfillment_status='cancelled',version=version+1,updated_at=now()
        where id=${reservation.order_id}
      `.execute(tx);
      await sql`
        insert into order_status_history(
          id,order_id,from_status,to_status,reason,actor_principal_id,actor_service_code
        ) values(
          ${randomUUID()},${reservation.order_id},'pending','cancelled',
          'Inventory reservation expired',null,'inventory-reservation-worker'
        )
      `.execute(tx);
    }
  }
}
export async function processExpiredReservations(db: Database): Promise<number> {
  const due = await writeTransaction(db, async (tx) => {
    return (
      await sql<{ id: string }>`
        select id from inventory_reservation
        where state='held' and expires_at<=now()
        order by expires_at,id
        limit 50
        for update skip locked
      `.execute(tx)
    ).rows.map((row) => row.id);
  });

  let completed = 0;
  for (const id of due) {
    await writeTransaction(db, async (tx) => {
      await releaseReservation(tx, id, 'expired');
    });
    completed++;
  }
  return completed;
}

export async function releaseHeldReservation(
  tx: TransactionContext,
  reservationId: string,
): Promise<void> {
  await releaseReservation(tx, reservationId, 'released');
}

export async function expireHeldReservation(
  tx: TransactionContext,
  reservationId: string,
): Promise<void> {
  const reservation = (
    await sql<{ state: string; expires_at: Date }>`
      select state,expires_at from inventory_reservation
      where id=${reservationId} for update
    `.execute(tx)
  ).rows[0];
  if (!reservation) throw new DomainError('ResourceNotFound');
  if (reservation.state !== 'held' || reservation.expires_at.getTime() > Date.now())
    throw new DomainError('InvalidStateTransition', {
      reasonCode: 'ReservationNotExpiredHeld',
    });
  await releaseReservation(tx, reservationId, 'expired');
}

export async function commitHeldReservation(
  tx: TransactionContext,
  reservationId: string,
): Promise<void> {
  const reservation = (
    await sql<{ state: string }>`
      select state from inventory_reservation where id=${reservationId} for update
    `.execute(tx)
  ).rows[0];
  if (!reservation) throw new DomainError('ResourceNotFound');
  if (reservation.state === 'committed') return;
  if (reservation.state !== 'held') throw new DomainError('InvalidStateTransition');

  const lines = (
    await sql<{ id: string; account_id: string; quantity: string }>`
      select id,account_id,quantity::text from inventory_reservation_line
      where reservation_id=${reservationId} order by account_id
    `.execute(tx)
  ).rows;
  const actor = serviceActor('payment-capture');
  for (const line of lines) {
    const account = (
      await sql<{ on_hand: string; reserved: string }>`
        select on_hand::text,reserved::text from inventory_account
        where id=${line.account_id} for update
      `.execute(tx)
    ).rows[0]!;
    const onHand = BigInt(account.on_hand);
    const reserved = BigInt(account.reserved);
    const quantity = BigInt(line.quantity);
    if (onHand < quantity || reserved < quantity) throw new Error('Reservation balance corruption');
    const afterOnHand = onHand - quantity;
    const afterReserved = reserved - quantity;

    await sql`
      update inventory_account
      set on_hand=${afterOnHand.toString()},reserved=${afterReserved.toString()},
        version=version+1,updated_at=now()
      where id=${line.account_id}
    `.execute(tx);
    await sql`
      insert into inventory_movement(
        id,account_id,operation_id,cause_line_id,reason_code,reason,
        actor_principal_id,actor_service_code,source_reference,request_id,
        on_hand_delta,reserved_delta,before_on_hand,before_reserved,after_on_hand,after_reserved
      ) values(
        ${randomUUID()},${line.account_id},${actor.operationId},${line.id},
        'reservation_commit','Payment captured; inventory committed',
        null,${actor.serviceCode},${reservationId},${actor.requestId},
        ${(-quantity).toString()},${(-quantity).toString()},${onHand.toString()},
        ${reserved.toString()},${afterOnHand.toString()},${afterReserved.toString()}
      )
    `.execute(tx);
  }

  await sql`
    update inventory_reservation set state='committed',updated_at=now()
    where id=${reservationId}
  `.execute(tx);
}

export async function restoreCommittedReservation(
  tx: TransactionContext,
  reservationId: string,
): Promise<void> {
  const reservation = (
    await sql<{ state: string }>`
      select state from inventory_reservation where id=${reservationId} for update
    `.execute(tx)
  ).rows[0];
  if (!reservation) throw new DomainError('ResourceNotFound');
  if (reservation.state === 'restored') return;
  if (reservation.state !== 'committed') throw new DomainError('InvalidStateTransition');

  const lines = (
    await sql<{ id: string; account_id: string; quantity: string }>`
      select id,account_id,quantity::text from inventory_reservation_line
      where reservation_id=${reservationId} order by account_id
    `.execute(tx)
  ).rows;
  const actor = serviceActor('payment-refund');
  for (const line of lines) {
    const account = (
      await sql<{ on_hand: string; reserved: string }>`
        select on_hand::text,reserved::text from inventory_account
        where id=${line.account_id} for update
      `.execute(tx)
    ).rows[0]!;
    const onHand = BigInt(account.on_hand);
    const reserved = BigInt(account.reserved);
    const quantity = BigInt(line.quantity);
    const afterOnHand = onHand + quantity;
    await sql`
      update inventory_account
      set on_hand=${afterOnHand.toString()},version=version+1,updated_at=now()
      where id=${line.account_id}
    `.execute(tx);
    await sql`
      insert into inventory_movement(
        id,account_id,operation_id,cause_line_id,reason_code,reason,
        actor_principal_id,actor_service_code,source_reference,request_id,
        on_hand_delta,reserved_delta,before_on_hand,before_reserved,after_on_hand,after_reserved
      ) values(
        ${randomUUID()},${line.account_id},${actor.operationId},${line.id},
        'refund_restore','Refund succeeded; inventory restored',
        null,${actor.serviceCode},${reservationId},${actor.requestId},
        ${quantity.toString()},0,${onHand.toString()},${reserved.toString()},
        ${afterOnHand.toString()},${reserved.toString()}
      )
    `.execute(tx);
  }
  await sql`
    update inventory_reservation set state='restored',updated_at=now()
    where id=${reservationId}
  `.execute(tx);
}
