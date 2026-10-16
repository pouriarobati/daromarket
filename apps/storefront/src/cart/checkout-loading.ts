import type { components } from '@daromarket/api-client';

type Attempt = components['schemas']['CheckoutAttemptView'];
type RecoveredOrder = components['schemas']['CustomerAccountOrder'];

export type CheckoutInitialRead =
  | { kind: 'checkout'; value: Attempt }
  | { kind: 'recovered-order'; value: RecoveredOrder };

// A 404 on an open Checkout is a normal authorization/scope boundary after the
// cart converts to an Order. Check /result only in that case, not on every
// ordinary visit to an open Checkout (which would always generate a 404).
export async function readCheckoutOrRecoveredOrder(
  id: string,
  request: typeof fetch = fetch,
): Promise<CheckoutInitialRead> {
  const path = '/api/checkout/' + encodeURIComponent(id);
  const current = await request(path + '/', { cache: 'no-store' });
  if (current.status === 404) {
    const recovered = await request(path + '/result/', { cache: 'no-store' });
    if (recovered.status === 404) throw new Error('checkout-not-found');
    if (!recovered.ok) throw new Error('order-recovery');
    return { kind: 'recovered-order', value: (await recovered.json()) as RecoveredOrder };
  }
  if (!current.ok) throw new Error('checkout');
  return { kind: 'checkout', value: (await current.json()) as Attempt };
}
