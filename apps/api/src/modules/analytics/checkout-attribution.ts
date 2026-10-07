import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';

export async function recordCheckoutOrderAttribution(
  tx: TransactionContext,
  orderId: string,
  sessionId: string,
): Promise<void> {
  await sql`
    insert into checkout_order_attribution(order_id,session_id)
    values(${orderId},${sessionId}::uuid)
    on conflict(order_id) do nothing
  `.execute(tx);
}
