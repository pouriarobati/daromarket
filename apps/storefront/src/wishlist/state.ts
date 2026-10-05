'use client';

import { useSyncExternalStore } from 'react';
import type { components } from '@daromarket/api-client';
import { addWishlistProduct, readWishlist, removeWishlistProduct } from './client.ts';

type Wishlist = components['schemas']['WishlistView'];
type WishlistState = { wishlist: Wishlist | null; hydrated: boolean; busyProductId: string | null };

const serverState: WishlistState = { wishlist: null, hydrated: false, busyProductId: null };
let state: WishlistState = serverState;
let hydration: Promise<void> | null = null;
let mutationQueue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function emit(next: WishlistState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useWishlistState(): WishlistState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => serverState,
  );
}

export async function hydrateWishlistState(): Promise<void> {
  if (state.hydrated) return;
  if (!hydration) {
    hydration = readWishlist()
      .then((wishlist) => emit({ wishlist, hydrated: true, busyProductId: null }))
      .catch(() => emit({ wishlist: null, hydrated: true, busyProductId: null }))
      .finally(() => {
        hydration = null;
      });
  }
  await hydration;
}

export function hasWishlistProduct(wishlist: Wishlist | null, productId: string): boolean {
  return wishlist?.items.some((item) => item.id === productId) ?? false;
}

export function toggleWishlistProduct(productId: string): Promise<Wishlist | null> {
  const run = mutationQueue.then(async () => {
    if (!state.hydrated) await hydrateWishlistState();
    const active = hasWishlistProduct(state.wishlist, productId);
    emit({ ...state, busyProductId: productId });
    try {
      const wishlist = active
        ? await removeWishlistProduct(productId)
        : await addWishlistProduct(productId);
      emit({ wishlist, hydrated: true, busyProductId: null });
      return wishlist;
    } catch (error) {
      emit({ ...state, busyProductId: null });
      throw error;
    }
  });
  mutationQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
