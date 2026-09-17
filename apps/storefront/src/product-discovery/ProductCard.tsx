import type { components } from '@daromarket/api-client';
import { formatSellableToman, parseIrrMoney } from './money.ts';

type S = components['schemas'];
type Props = { product: S['ProductCard']; primary?: boolean };

function availabilityText(offer: S['OfferView'] | null): string {
  if (!offer) return 'موجودی نامشخص';
  return offer.availability === 'available'
    ? 'موجود'
    : offer.availability === 'unavailable'
      ? 'ناموجود'
      : 'موجودی نامشخص';
}

function CardImage({ media, primary }: { media: S['MediaView'] | null; primary: boolean }) {
  const derivatives = media?.derivatives.filter((item) => item.width > 0 && item.height > 0) ?? [];
  const webp = derivatives.filter((item) => item.mimeType === 'image/webp');
  const fallback = derivatives.find((item) => item.mimeType !== 'image/webp') ?? webp[0];
  if (!media || !fallback)
    return <span className="product-card__image-placeholder">تصویر در دسترس نیست</span>;
  return (
    <picture className="product-card__picture">
      {webp.length > 0 && (
        <source
          type="image/webp"
          srcSet={webp.map((item) => `${item.url} ${item.width}w`).join(', ')}
          sizes="(max-width: 48rem) 50vw, 20vw"
        />
      )}{' '}
      <img
        src={fallback.url}
        width={fallback.width}
        height={fallback.height}
        alt=""
        loading={primary ? 'eager' : 'lazy'}
        fetchPriority={primary ? 'high' : 'auto'}
      />
    </picture>
  );
}

function CommercialFacts({ offer }: { offer: S['OfferView'] | null }) {
  let selling: string | null = null;
  let comparison: string | null = null;
  if (
    offer?.selling &&
    offer.priceBasis === 'base_sellable' &&
    offer.consumerPayable === null &&
    offer.purchasable === false
  ) {
    try {
      selling = formatSellableToman(offer.selling);
    } catch {
      selling = null;
    }
    if (selling && offer.comparison) {
      try {
        if (parseIrrMoney(offer.comparison) > parseIrrMoney(offer.selling))
          comparison = formatSellableToman(offer.comparison);
      } catch {
        comparison = null;
      }
    }
  }
  return (
    <div className="product-card__commercial">
      {comparison && (
        <p className="product-card__comparison">
          قیمت مقایسه‌ای: <bdi>{comparison}</bdi> تومان
        </p>
      )}
      <p className="product-card__price">
        {selling ? (
          <>
            قیمت پایه:{' '}
            <strong>
              <bdi>{selling}</bdi> تومان
            </strong>
          </>
        ) : (
          'قیمت در دسترس نیست'
        )}
      </p>
      <p className="product-card__availability">{availabilityText(offer)}</p>
      {offer && offer.saleEligibilityStatus !== 'approved' && (
        <p className="product-card__restriction">خرید این محصول فعال نیست</p>
      )}
    </div>
  );
}

function hasSafeIdentity(product: S['ProductCard']): boolean {
  return (
    product.id.trim().length > 0 &&
    product.title.trim().length > 0 &&
    product.path === product.path.trim() &&
    product.path.startsWith('/') &&
    !product.path.startsWith('//')
  );
}
export function ProductCard({ product, primary = false }: Props) {
  if (!hasSafeIdentity(product)) throw new Error('InvalidProductCardIdentity');
  return (
    <article className="product-card">
      <a className="product-card__link" href={product.path} aria-label={product.title}>
        <CardImage media={product.media} primary={primary} />
        <span className="product-card__identity">
          {product.brand?.name?.trim() && (
            <span className="product-card__brand">{product.brand.name}</span>
          )}
          <h2 className="product-card__title">{product.title}</h2>
        </span>
      </a>
      <CommercialFacts offer={product.offer} />
    </article>
  );
}
