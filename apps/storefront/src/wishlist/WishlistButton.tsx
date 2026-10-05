'use client';

import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import {
  hasWishlistProduct,
  hydrateWishlistState,
  toggleWishlistProduct,
  useWishlistState,
} from './state.ts';

export function WishlistButton({
  productId,
  compact = false,
}: {
  productId: string;
  compact?: boolean;
}) {
  const { wishlist, busyProductId } = useWishlistState();
  const [error, setError] = useState(false);
  const saved = hasWishlistProduct(wishlist, productId);
  const busy = busyProductId === productId;

  useEffect(() => {
    void hydrateWishlistState();
  }, []);

  return (
    <button
      type="button"
      className={'wishlist-button' + (compact ? ' wishlist-button--compact' : '')}
      aria-pressed={saved}
      aria-label={saved ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
      title={saved ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
      disabled={busy}
      data-saved={saved ? 'true' : 'false'}
      onClick={() => {
        setError(false);
        void toggleWishlistProduct(productId).catch(() => setError(true));
      }}
    >
      <Heart aria-hidden="true" fill={saved ? 'currentColor' : 'none'} />
      {!compact && <span>{saved ? 'ذخیره شده' : 'علاقه‌مندی'}</span>}
      {error && <span className="ui-visually-hidden">ذخیره علاقه‌مندی انجام نشد.</span>}
    </button>
  );
}
