import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';

/** Only a newly-created, OTP-verified principal is counted as a registration. */
export async function recordCustomerSignupAttribution(
  tx: TransactionContext,
  customerId: string,
  sessionId: string,
): Promise<void> {
  await sql`
    insert into customer_signup_attribution(customer_id,session_id)
    values(${customerId}::uuid,${sessionId}::uuid)
    on conflict(customer_id) do nothing
  `.execute(tx);
}
