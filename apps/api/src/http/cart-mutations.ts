import type { TransactionContext } from '../foundation/transaction.js';
import type { Schemas } from '../foundation/records.js';
import { DomainError } from '../foundation/domain-error.js';
import * as cart from '../modules/cart/application.js';
import * as checkout from '../modules/checkout/application.js';
import * as shipping from '../modules/shipping/application.js';
import { createOrderFromCheckout } from '../workflows/checkout-order.js';

// Called only after HTTP validation, origin/rate-limit checks, ownership and idempotency.
export async function executeCartMutation(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  op: string,
  id: string,
  expectedVersion: string | undefined,
  body: unknown,
  customerId: string | null,
  taxBps: number,
  mediaOrigin: string,
  measurementSessionId: string | null,
) {
  if (op === 'storefront.cart.add')
    return cart.addItem(tx, key, token, expectedVersion, body as Schemas['CartItemWrite']);
  if (op === 'storefront.cart.quantity')
    return cart.setItemQuantity(
      tx,
      key,
      token,
      id,
      expectedVersion,
      body as Schemas['CartQuantityWrite'],
    );
  if (op === 'storefront.cart.remove') return cart.removeItem(tx, key, token, id, expectedVersion);
  if (op === 'storefront.checkout.start')
    return checkout.startCheckout(
      tx,
      key,
      token,
      expectedVersion,
      body as Schemas['CheckoutStartWrite'],
      customerId,
    );
  if (op === 'storefront.shipping.select')
    return shipping.selectOption(
      tx,
      key,
      token,
      id,
      expectedVersion,
      (body as Schemas['ShippingSelectionWrite']).rateId,
      taxBps,
      mediaOrigin,
    );
  if (op !== 'storefront.checkout.order') throw new DomainError('ValidationError');
  if (!measurementSessionId) throw new DomainError('ValidationError');
  return createOrderFromCheckout(
    tx,
    key,
    token,
    id,
    expectedVersion,
    body as Schemas['CheckoutOrderCreateWrite'],
    measurementSessionId,
  );
}
