'use client';

import { useSyncExternalStore } from 'react';
import type { components } from '@daromarket/api-client';
import { addWishlistProduct, readWishlist, removeWishlistProduct } from './client.ts';

type Wishlist = components['schemas']['WishlistView'];
type WishlistState = { wishlist: Wishlist | null; hydrated: boolean; busyProductId: string | null };

const serverState: WishlistState = { wishlist: null, hydrated: false, busyProductId: null };
let state: WishlistState = serverState;
let hydration: Promise<void> | null = null;
let stateGeneration = 0;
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

/** Drop cached wishlist data when the authenticated customer changes. */
export function invalidateWishlistState(): void {
  stateGeneration += 1;
  hydration = null;
  mutationQueue = Promise.resolve();
  emit(serverState);
}

export async function hydrateWishlistState(): Promise<void> {
  if (state.hydrated) return;
  if (!hydration) {
    const generation = stateGeneration;
    const pending = readWishlist()
      .then((wishlist) => {
        if (generation === stateGeneration) emit({ wishlist, hydrated: true, busyProductId: null });
      })
      .catch(() => {
        if (generation === stateGeneration)
          emit({ wishlist: null, hydrated: true, busyProductId: null });
      })
      .finally(() => {
        if (hydration === pending) hydration = null;
      });
    hydration = pending;
  }
  await hydration;
}

export function hasWishlistProduct(wishlist: Wishlist | null, productId: string): boolean {
  return wishlist?.items.some((item) => item.id === productId) ?? false;
}

export function toggleWishlistProduct(productId: string): Promise<Wishlist | null> {
  const generation = stateGeneration;
  const run = mutationQueue.then(async () => {
    // A queued click belongs to the identity active when it was made.
    if (generation !== stateGeneration) return null;
    if (!state.hydrated) await hydrateWishlistState();
    if (generation !== stateGeneration) return null;
    const active = hasWishlistProduct(state.wishlist, productId);
    emit({ ...state, busyProductId: productId });
    try {
      const wishlist = active
        ? await removeWishlistProduct(productId)
        : await addWishlistProduct(productId);
      if (generation === stateGeneration) emit({ wishlist, hydrated: true, busyProductId: null });
      return wishlist;
    } catch (error) {
      if (generation === stateGeneration) emit({ ...state, busyProductId: null });
      throw error;
    }
  });
  mutationQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
