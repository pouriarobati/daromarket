'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { cartSnapshot, serverCartSnapshot, subscribeCart, loadCartSnapshot } from './client.ts';

export function useCart() {
  const cart = useSyncExternalStore(subscribeCart, cartSnapshot, serverCartSnapshot);
  useEffect(() => {
    void loadCartSnapshot().catch(() => undefined);
  }, []);
  return cart;
}
