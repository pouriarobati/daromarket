'use client';

import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import type { components } from '@daromarket/api-client';
import { addSku, readCartIfPresent, removeItem, setQuantity } from './client.ts';

type Cart = components['schemas']['CartView'];

type CartState = {
  cart: Cart | null;
  hydrated: boolean;
};

const serverState: CartState = { cart: null, hydrated: false };
let state: CartState = serverState;
let revision = 0;
let refreshPromise: Promise<Cart | null> | null = null;
export const cartStateSnapshot = () => state;
let hydrationPromise: Promise<void> | null = null;
let mutationQueue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function emit(next: CartState) {
  revision++;
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCartState(): CartState {
  return useSyncExternalStore(subscribe, cartStateSnapshot, () => serverState);
}

const BADGE_CACHE_KEY = 'daromarket.cart.badge.v1';
const BADGE_CACHE_TTL_MS = 15 * 60 * 1000;
function cachedBadgeQuantity(): number {
  try {
    const raw = sessionStorage.getItem(BADGE_CACHE_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return 0;
    const cache = value as { quantity?: unknown; expiresAt?: unknown };
    if (
      typeof cache.quantity !== 'number' ||
      !Number.isInteger(cache.quantity) ||
      cache.quantity < 0 ||
      cache.quantity > 99999 ||
      typeof cache.expiresAt !== 'number' ||
      cache.expiresAt <= Date.now()
    ) {
      sessionStorage.removeItem(BADGE_CACHE_KEY);
      return 0;
    }
    return cache.quantity;
  } catch {
    return 0;
  }
}

export function useCartBadgeCount(): number {
  const { cart, hydrated } = useCartState();
  const [cached, setCached] = useState(0);
  // Read on each new page before paint. The authoritative cart always overrides this hint.
  useLayoutEffect(() => {
    if (!hydrated) setCached(cachedBadgeQuantity());
  }, [hydrated]);
  return hydrated ? totalCartQuantity(cart) : cached;
}

export function publishCart(cart: Cart | null): void {
  emit({ cart, hydrated: true });
  try {
    sessionStorage.setItem(
      BADGE_CACHE_KEY,
      JSON.stringify({
        quantity: totalCartQuantity(cart),
        expiresAt: Date.now() + BADGE_CACHE_TTL_MS,
      }),
    );
  } catch {
    // Storage disabled/private mode must not block cart operations.
  }
}

export async function hydrateCartState(): Promise<void> {
  if (state.hydrated) return;
  if (!hydrationPromise) {
    hydrationPromise = refreshCartState()
      .then(() => undefined)
      .finally(() => {
        hydrationPromise = null;
      });
  }
  await hydrationPromise;
}

export async function refreshCartState(): Promise<Cart | null> {
  if (!refreshPromise) {
    const requestedRevision = revision;
    refreshPromise = readCartIfPresent()
      .then((cart) => {
        if (revision === requestedRevision) publishCart(cart);
        return state.cart;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export function totalCartQuantity(cart: Cart | null): number {
  return cart?.items.reduce((total, item) => total + item.quantity, 0) ?? 0;
}

export function skuQuantity(cart: Cart | null, skuId: string): number {
  return cart?.items.find((item) => item.skuId === skuId)?.quantity ?? 0;
}

function enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export function mutateSkuQuantity(
  skuId: string,
  direction: 'increment' | 'decrement',
): Promise<Cart | null> {
  return enqueueMutation(async () => {
    if (!state.hydrated) await hydrateCartState();
    const current = state.cart;
    const line = current?.items.find((item) => item.skuId === skuId);

    try {
      let next: Cart | null;
      if (direction === 'increment' && !line) {
        next = await addSku(skuId, current?.version);
      } else if (!line || !current) {
        return current;
      } else if (direction === 'decrement' && line.quantity <= 1) {
        next = await removeItem(line.id, current.version);
      } else {
        const quantity = line.quantity + (direction === 'increment' ? 1 : -1);
        next = await setQuantity(line.id, quantity, current.version);
      }
      publishCart(next);
      return next;
    } catch (error) {
      // A lost response can hide a committed mutation. Re-read without replaying it.
      // An already pending read may predate that mutation, so wait for a fresh read.
      await refreshPromise?.catch(() => null);
      await refreshCartState().catch(() => null);
      throw error;
    }
  });
}
