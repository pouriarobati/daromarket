'use client';

import { createContext, useContext, type ReactNode } from 'react';

export interface StorefrontFeatures {
  cartQuantityControls: boolean;
}
const Features = createContext<StorefrontFeatures>({ cartQuantityControls: true });
export function StorefrontFeaturesProvider({
  value,
  children,
}: {
  value: StorefrontFeatures;
  children: ReactNode;
}) {
  return <Features.Provider value={value}>{children}</Features.Provider>;
}
export function useStorefrontFeatures() {
  return useContext(Features);
}
