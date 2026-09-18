import type { components } from '@daromarket/api-client';
import { formatSellableToman, parseIrrMoney } from './money.ts';

type S = components['schemas'];
type Props = { product: S['ProductCard']; primary?: boolean };
type ViolationCode =
  | 'invalid-identity'
  | 'invalid-brand'
  | 'missing-media'
  | 'invalid-media'
  | 'invalid-availability'
  | 'invalid-offer-price-contract'
  | 'invalid-selling-money'
  | 'comparison-without-selling'
  | 'invalid-comparison-money'
  | 'comparison-below-selling';

// Wide cap reflects the 80rem container after gutters, grid gaps and card padding.
const PRODUCT_CARD_IMAGE_SIZES =
  '(max-width: 22rem) 100vw, (max-width: 48rem) 50vw, (max-width: 64rem) 33.333vw, (max-width: 80rem) 25vw, 12.5rem';

function safeProductId(value: unknown): string {
  if (typeof value !== 'string') return 'unknown';
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= 128 && /^[a-zA-Z0-9._:-]+$/.test(normalized)
    ? normalized
    : 'unknown';
}
function reportContractViolation(productId: unknown, code: ViolationCode): void {
  console.warn(
    JSON.stringify({
      event: 'ProductDiscoveryContractViolation',
      category: 'product-discovery-contract',
      code,
      productId: safeProductId(productId),
    }),
  );
}

function availabilityText(offer: S['OfferView'] | null, productId: string): string {
  if (!offer) return 'موجودی نامشخص';
  if (offer.availability === 'available') return 'موجود';
  if (offer.availability === 'unavailable') return 'ناموجود';
  if (offer.availability === 'unknown') return 'موجودی نامشخص';
  reportContractViolation(productId, 'invalid-availability');
  return 'موجودی نامشخص';
}

function CardImage({
  media,
  primary,
  productId,
}: {
  media: S['MediaView'] | null;
  primary: boolean;
  productId: string;
}) {
  if (!media) {
    reportContractViolation(productId, 'missing-media');
    return <span className="product-card__image-placeholder">تصویر در دسترس نیست</span>;
  }
  const hasInvalidDimensions = media.derivatives.some(
    (item) => item.width <= 0 || item.height <= 0,
  );
  if (hasInvalidDimensions) reportContractViolation(productId, 'invalid-media');
  const derivatives = media.derivatives.filter((item) => item.width > 0 && item.height > 0);
  const webp = derivatives.filter((item) => item.mimeType === 'image/webp');
  const nonWebp = derivatives.filter((item) => item.mimeType !== 'image/webp');
  const fallback = nonWebp[0] ?? webp[0];
  const fallbackSrcSet =
    fallback && fallback.mimeType !== 'image/webp'
      ? nonWebp
          .filter((item) => item.mimeType === fallback.mimeType)
          .map((item) => `${item.url} ${item.width}w`)
          .join(', ')
      : '';
  if (!fallback) {
    if (!hasInvalidDimensions) reportContractViolation(productId, 'invalid-media');
    return <span className="product-card__image-placeholder">تصویر در دسترس نیست</span>;
  }
  return (
    <picture className="product-card__picture">
      {webp.length > 0 && (
        <source
          type="image/webp"
          srcSet={webp.map((item) => `${item.url} ${item.width}w`).join(', ')}
          sizes={PRODUCT_CARD_IMAGE_SIZES}
        />
      )}{' '}
      <img
        src={fallback.url}
        srcSet={fallbackSrcSet || undefined}
        sizes={fallbackSrcSet ? PRODUCT_CARD_IMAGE_SIZES : undefined}
        width={fallback.width}
        height={fallback.height}
        alt=""
        loading={primary ? 'eager' : 'lazy'}
        fetchPriority={primary ? 'high' : 'auto'}
      />
    </picture>
  );
}
function CommercialFacts({
  offer,
  productId,
}: {
  offer: S['OfferView'] | null;
  productId: string;
}) {
  let selling: string | null = null;
  let sellingMinor: bigint | null = null;
  let comparison: string | null = null;

  if (offer) {
    const expectedPriceContract =
      offer.priceBasis === 'base_sellable' &&
      offer.taxStatus === 'not_calculated' &&
      offer.consumerPayable === null &&
      offer.purchasable === false;

    if (!expectedPriceContract) {
      reportContractViolation(productId, 'invalid-offer-price-contract');
    } else if (offer.selling) {
      try {
        selling = formatSellableToman(offer.selling);
        sellingMinor = parseIrrMoney(offer.selling);
      } catch {
        reportContractViolation(productId, 'invalid-selling-money');
      }
    } else if (offer.comparison) {
      reportContractViolation(productId, 'comparison-without-selling');
    }
    if (selling && sellingMinor !== null && offer.comparison) {
      try {
        const formattedComparison = formatSellableToman(offer.comparison);
        const comparisonMinor = parseIrrMoney(offer.comparison);
        if (comparisonMinor > sellingMinor) comparison = formattedComparison;
        else if (comparisonMinor < sellingMinor)
          reportContractViolation(productId, 'comparison-below-selling');
      } catch {
        reportContractViolation(productId, 'invalid-comparison-money');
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
      <p className="product-card__availability">{availabilityText(offer, productId)}</p>
      {offer && offer.saleEligibilityStatus !== 'approved' && (
        <p className="product-card__restriction">خرید این محصول فعال نیست</p>
      )}
    </div>
  );
}

function hasSafePath(value: unknown): boolean {
  if (
    typeof value !== 'string' ||
    value !== value.trim() ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    /[\\\u0000-\u001f\u007f]/.test(value)
  )
    return false;
  try {
    return new URL(value, 'https://storefront.invalid').origin === 'https://storefront.invalid';
  } catch {
    return false;
  }
}

function hasSafeIdentity(product: S['ProductCard']): boolean {
  return (
    typeof product.id === 'string' &&
    product.id.trim().length > 0 &&
    typeof product.title === 'string' &&
    product.title.trim().length > 0 &&
    hasSafePath(product.path)
  );
}

export function ProductCard({ product, primary = false }: Props) {
  if (!hasSafeIdentity(product)) {
    reportContractViolation(product.id, 'invalid-identity');
    throw new Error('InvalidProductCardIdentity');
  }
  let brandName: string | null = null;
  if (product.brand) {
    if (
      typeof product.brand.id === 'string' &&
      product.brand.id.trim().length > 0 &&
      typeof product.brand.name === 'string' &&
      product.brand.name.trim().length > 0
    ) {
      brandName = product.brand.name;
    } else {
      reportContractViolation(product.id, 'invalid-brand');
    }
  }

  return (
    <article className="product-card">
      <a className="product-card__link" href={product.path} aria-label={product.title}>
        <CardImage media={product.media} primary={primary} productId={product.id} />
        <span className="product-card__identity">
          {brandName && <span className="product-card__brand">{brandName}</span>}
          <h2 className="product-card__title">{product.title}</h2>
        </span>
      </a>
      <CommercialFacts offer={product.offer} productId={product.id} />
    </article>
  );
}
