'use client';

import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useStorefrontFeatures } from '../config/FeatureFlags.tsx';
import { StorefrontCommerceError } from './client.ts';
import { hydrateCartState, mutateSkuQuantity, skuQuantity, useCartState } from './state.ts';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { adoptAnalyticsSessionId } from '../analytics/session.ts';
import { browserCommerceClient } from '../commerce/browser.ts';

export function AddToCart({
  skuId,
  productId,
  disabled,
  compact = false,
  compactLabel = 'افزودن',
}: {
  skuId: string;
  productId: string;
  disabled: boolean;
  compact?: boolean;
  compactLabel?: string;
}) {
  const { cart } = useCartState();
  const features = useStorefrontFeatures();
  const quantity = skuQuantity(cart, skuId);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [experimentQuantityControls, setExperimentQuantityControls] = useState<boolean | null>(
    null,
  );

  useEffect(() => {
    void hydrateCartState().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (quantity <= 0) return;
    let active = true;
    void browserCommerceClient()
      .call('storefront.feature-flags.evaluate', {
        query: {
          keys: 'storefront.cart.quantity_controls',
          surface: 'cart_quantity_controls',
          path: window.location.pathname,
        },
      })
      .then((result) => {
        if (!active) return;
        adoptAnalyticsSessionId(result.measurementSessionId);
        const evaluation = result.flags[0];
        if (evaluation?.version !== null && evaluation?.version !== undefined)
          setExperimentQuantityControls(evaluation.value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [quantity > 0]);

  const quantityControlsEnabled =
    features.cartQuantityControls && experimentQuantityControls !== false;

  async function mutate(direction: 'increment' | 'decrement') {
    setBusy(true);
    setMessage('');
    try {
      const next = await mutateSkuQuantity(skuId, direction);
      const nextQuantity = skuQuantity(next, skuId);
      if (direction === 'increment') {
        trackStorefrontEvent('add_to_cart', {
          resourceId: productId,
          properties: { skuId, quantity: nextQuantity },
        });
      } else if (nextQuantity === 0) {
        trackStorefrontEvent('remove_from_cart', {
          resourceId: productId,
          properties: { skuId },
        });
      }
    } catch (error) {
      setMessage(
        error instanceof StorefrontCommerceError && error.code === 'InventoryUnavailable'
          ? 'موجودی کافی نیست.'
          : error instanceof StorefrontCommerceError && error.code === 'PreconditionFailed'
            ? 'سبد خرید به‌روز شد؛ دوباره تلاش کنید.'
            : 'به‌روزرسانی سبد خرید انجام نشد.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={compact ? 'cart-action cart-action--compact' : 'cart-action'}>
      {quantity > 0 && quantityControlsEnabled ? (
        <div
          className="cart-action__stepper"
          role="group"
          aria-label="تعداد محصول در سبد خرید"
          aria-busy={busy || undefined}
        >
          <button
            type="button"
            className="cart-action__stepper-button"
            disabled={busy}
            aria-label={quantity === 1 ? 'حذف از سبد خرید' : 'کاهش تعداد'}
            onClick={() => void mutate('decrement')}
          >
            {quantity === 1 ? <Trash2 aria-hidden="true" /> : <Minus aria-hidden="true" />}
          </button>
          <output className="cart-action__quantity" aria-live="polite" aria-atomic="true">
            {new Intl.NumberFormat('fa-IR').format(quantity)}
          </output>
          <button
            type="button"
            className="cart-action__stepper-button"
            disabled={busy || disabled || quantity >= 999}
            aria-label="افزایش تعداد"
            onClick={() => void mutate('increment')}
          >
            <Plus aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          className="cart-action__primary"
          type="button"
          disabled={disabled || busy}
          aria-busy={busy || undefined}
          onClick={() => void mutate('increment')}
        >
          {busy ? 'در حال افزودن…' : compact ? compactLabel : 'افزودن به سبد خرید'}
        </button>
      )}
      {!compact && (
        <a className="cart-action__secondary" href="/cart">
          مشاهده سبد خرید
        </a>
      )}
      {message && (
        <p className="cart-action__message" role="alert" aria-live="assertive">
          {message}
        </p>
      )}
    </div>
  );
}
