'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { browserCommerceClient } from '../commerce/browser.ts';
import { StorefrontFeaturesProvider, type StorefrontFeatures } from './FeatureFlags.tsx';

const KILL_KEY = 'ops.kill.storefront.cart_quantity_controls';

export function StorefrontRuntimeFeatures({
  features,
  clientMode,
  children,
}: {
  features: StorefrontFeatures;
  clientMode: boolean;
  children: ReactNode;
}) {
  const [quantityControlsKilled, setQuantityControlsKilled] = useState(false);

  useEffect(() => {
    if (!clientMode) return;
    const controller = new AbortController();
    browserCommerceClient()
      .call('storefront.feature-flags.evaluate', {
        query: { keys: KILL_KEY, surface: 'shell', path: '/' },
        signal: controller.signal,
      })
      .then((response) => {
        if (!controller.signal.aborted)
          setQuantityControlsKilled(
            response.flags.some((flag) => flag.key === KILL_KEY && flag.value),
          );
      })
      .catch(() => {
        // Match the existing server-side fallback when the feature flag API is unavailable.
        if (!controller.signal.aborted) setQuantityControlsKilled(false);
      });
    return () => controller.abort();
  }, [clientMode]);

  return (
    <StorefrontFeaturesProvider
      value={{
        ...features,
        cartQuantityControls: features.cartQuantityControls && !quantityControlsKilled,
      }}
    >
      {children}
    </StorefrontFeaturesProvider>
  );
}
