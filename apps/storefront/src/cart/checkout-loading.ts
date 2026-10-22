import type { components } from '@daromarket/api-client';

type Attempt = components['schemas']['CheckoutAttemptView'];
type RecoveredOrder = components['schemas']['CustomerAccountOrder'];

export type CheckoutInitialRead =
  { kind: 'checkout'; value: Attempt } | { kind: 'recovered-order'; value: RecoveredOrder };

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

// Browser-side limits: the proxy bounds its upstream call, but a stalled request between
// the browser and the Storefront would otherwise leave the customer waiting indefinitely.
export const ORDER_REQUEST_TIMEOUT_MS = 20_000;

export type RecoveryOptions = { timeoutMs?: number; retryDelaysMs?: readonly number[] };

// Looks up the committed Order after an order request ended without a usable response.
// 404 means no committed Order (or no ownership proof); stalls and temporary failures are
// retried before reporting that the status is unknown.
export async function recoverCommittedOrder(
  id: string,
  request: typeof fetch = fetch,
  { timeoutMs = 8_000, retryDelaysMs = [1_000, 2_000] }: RecoveryOptions = {},
): Promise<RecoveredOrder | null> {
  const path = '/api/checkout/' + encodeURIComponent(id) + '/result/';
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await request(path, {
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 404) return null;
      if (response.ok) return (await response.json()) as RecoveredOrder;
    } catch {
      // Stalled or offline; retried below.
    }
    const delay = retryDelaysMs[attempt];
    if (delay === undefined) throw new Error('order-recovery');
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
