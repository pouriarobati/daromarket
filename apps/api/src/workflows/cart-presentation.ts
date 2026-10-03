import type { TransactionContext } from '../foundation/transaction.js';
import type { Schemas } from '../foundation/records.js';
import { mediaRefs } from '../modules/catalog/media.js';
import { mediaViews } from '../modules/media/application.js';

// Presentation-only immutable media; commercial facts stay in the original cart snapshot.
export async function cartPresentation(
  tx: TransactionContext,
  cart: Schemas['CartView'],
  origin: string,
): Promise<Schemas['CartView']> {
  const refs = await mediaRefs(tx, [...new Set(cart.items.map((item) => item.productId))]);
  const media = await mediaViews(tx, [...new Set(refs.map((ref) => ref.assetId))], origin);
  const primary = new Map<string, Schemas['MediaView']>();
  for (const ref of refs) {
    const view = media.get(ref.assetId);
    if (view && !primary.has(ref.productId)) primary.set(ref.productId, { ...view, alt: ref.alt });
  }
  return {
    ...cart,
    items: cart.items.map((item) => ({ ...item, media: primary.get(item.productId) ?? null })),
  };
}
