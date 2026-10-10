import { sql } from 'kysely';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';

type PolicyRow = {
  version: string;
  minimum_order_subtotal_irr: string;
  updated_at: Date;
};
const maxMinimumIrr = 10000000000000000n;

async function row(tx: TransactionContext, lock = false): Promise<PolicyRow> {
  const query = lock
    ? sql<PolicyRow>`select version::text,minimum_order_subtotal_irr::text,updated_at
      from commerce_checkout_policy where id=1 for update`
    : sql<PolicyRow>`select version::text,minimum_order_subtotal_irr::text,updated_at
      from commerce_checkout_policy where id=1`;
  const found = (await query.execute(tx)).rows[0];
  if (!found) throw new DomainError('ServiceUnavailable', { reasonCode: 'CheckoutPolicyMissing' });
  return found;
}

function view(p: PolicyRow): Schemas['CheckoutPolicyView'] {
  return {
    version: p.version,
    minimumOrderSubtotalIrr: p.minimum_order_subtotal_irr,
    updatedAt: p.updated_at.toISOString(),
  };
}

export async function getCheckoutPolicy(tx: TransactionContext) {
  return view(await row(tx));
}

export async function updateCheckoutPolicy(
  tx: TransactionContext,
  actor: Actor,
  expected: string | undefined,
  input: Schemas['CheckoutPolicyWrite'],
): Promise<Schemas['CheckoutPolicyView']> {
  const amount = input.minimumOrderSubtotalIrr;
  if (
    !/^(0|[1-9][0-9]*0)$/.test(amount) ||
    BigInt(amount) > maxMinimumIrr ||
    input.reason.trim().length < 3
  )
    throw new DomainError('ValidationError');
  const current = await row(tx, true);
  requireVersion(current.version, expected);
  await sql`update commerce_checkout_policy set minimum_order_subtotal_irr=${amount},
    version=version+1,updated_at=now() where id=1`.execute(tx);
  await audit(
    tx,
    actor,
    'checkout.policy.updated',
    'CheckoutPolicy',
    '00000000-0000-0000-0000-000000000001',
    ['minimumOrderSubtotalIrr'],
    input.reason,
  );
  return getCheckoutPolicy(tx);
}

export function minimumShortfallIrr(subtotalIrr: string, minimumIrr: string): string {
  const shortfall = BigInt(minimumIrr) - BigInt(subtotalIrr);
  return shortfall > 0n ? shortfall.toString() : '0';
}

export async function assertMinimumSubtotal(
  tx: TransactionContext,
  subtotalIrr: string,
): Promise<void> {
  // A shared row lock serializes this check with admin policy changes until checkout commits.
  const current = (
    await sql<{ amount: string }>`
    select minimum_order_subtotal_irr::text as amount
    from commerce_checkout_policy where id=1 for share
  `.execute(tx)
  ).rows[0];
  if (!current)
    throw new DomainError('ServiceUnavailable', { reasonCode: 'CheckoutPolicyMissing' });
  const missing = minimumShortfallIrr(subtotalIrr, current.amount);
  if (missing !== '0') {
    throw new DomainError('Conflict', {
      reasonCode: 'MinimumOrderSubtotalNotMet',
      minimumOrderSubtotalIrr: current.amount,
      remainingIrr: missing,
    });
  }
}
