'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation.js';
import { adoptAnalyticsSessionId } from '../analytics/session.ts';
import { browserCommerceClient } from '../commerce/browser.ts';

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
  const pathname = usePathname();
  const [experimentQuantityControls, setExperimentQuantityControls] = useState<boolean | null>(
    null,
  );
  useEffect(() => {
    if (!value.cartQuantityControls) return;
    let active = true;
    setExperimentQuantityControls(null);
    // One authoritative evaluation per route, rather than a request per ProductCard.
    // Missing flags retain the original quantity-stepper experience.
    void browserCommerceClient()
      .call('storefront.feature-flags.evaluate', {
        query: {
          keys: 'storefront.cart.quantity_controls',
          surface: 'cart_quantity_controls',
          path: pathname || '/',
        },
      })
      .then((result) => {
        if (!active) return;
        adoptAnalyticsSessionId(result.measurementSessionId);
        const evaluation = result.flags.find(
          (flag) => flag.key === 'storefront.cart.quantity_controls',
        );
        setExperimentQuantityControls(evaluation?.version == null ? null : evaluation.value);
      })
      .catch(() => {
        if (active) setExperimentQuantityControls(null);
      });
    return () => {
      active = false;
    };
  }, [pathname, value.cartQuantityControls]);

  const resolved = {
    ...value,
    cartQuantityControls: value.cartQuantityControls && experimentQuantityControls !== false,
  };
  return <Features.Provider value={resolved}>{children}</Features.Provider>;
}
export function useStorefrontFeatures() {
  return useContext(Features);
}
