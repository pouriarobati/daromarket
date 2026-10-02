import type { components } from '@daromarket/api-client';
import { formatSellableToman, parseIrrMoney } from './money.ts';
import { AddToCart } from '../cart/AddToCart.tsx';

type S = components['schemas'];
type Props = {
  product: S['ProductCard'];
  requestId: string;
  primary?: boolean;
  analyticsContext?: string;
  analyticsPosition?: number;
  secondaryClickEvent?: 'search_result_click';
};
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
  | 'comparison-below-selling'
  | 'invalid-promotion';

// Min-width ordering matches the grid transitions; the wide cap reflects the 80rem container.
const PRODUCT_CARD_IMAGE_SIZES =
  '(min-width: 80rem) 12.5rem, (min-width: 64rem) 25vw, (min-width: 48rem) 33.333vw, (min-width: 21rem) calc(50vw - 3rem - 2px), calc(100vw - 3.5rem - 2px)';

function safeProductId(value: unknown): string {
  if (typeof value !== 'string') return 'unknown';
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= 128 && /^[a-zA-Z0-9._:-]+$/.test(normalized)
    ? normalized
    : 'unknown';
}
function safeRequestId(value: unknown): string {
  if (typeof value !== 'string') return 'unknown';
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= 128 && /^[a-zA-Z0-9._:-]+$/.test(normalized)
    ? normalized
    : 'unknown';
}
function reportContractViolation(
  productId: unknown,
  requestId: unknown,
  code: ViolationCode,
): void {
  console.warn(
    JSON.stringify({
      event: 'ProductDiscoveryContractViolation',
      category: 'product-discovery-contract',
      code,
      requestId: safeRequestId(requestId),
      productId: safeProductId(productId),
    }),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

type MediaDerivative = S['MediaView']['derivatives'][number];

function isAbsoluteHttpUrl(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value !== value.trim() ||
    /[\s\u0000-\u001f\u007f,]/u.test(value)
  )
    return false;
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.username === '' &&
      parsed.password === ''
    );
  } catch {
    return false;
  }
}

function isMediaDerivative(value: unknown): value is MediaDerivative {
  if (!isRecord(value)) return false;
  return (
    typeof value.profile === 'string' &&
    value.profile.length > 0 &&
    isAbsoluteHttpUrl(value.url) &&
    typeof value.width === 'number' &&
    Number.isFinite(value.width) &&
    Number.isSafeInteger(value.width) &&
    value.width > 0 &&
    value.width <= 10_000 &&
    typeof value.height === 'number' &&
    Number.isFinite(value.height) &&
    Number.isSafeInteger(value.height) &&
    value.height > 0 &&
    value.height <= 10_000 &&
    (value.mimeType === 'image/png' ||
      value.mimeType === 'image/jpeg' ||
      value.mimeType === 'image/webp')
  );
}

function isMediaView(value: unknown): value is S['MediaView'] {
  if (
    !isRecord(value) ||
    typeof value.assetId !== 'string' ||
    value.assetId.length === 0 ||
    typeof value.manifestVersion !== 'string' ||
    value.manifestVersion.length === 0 ||
    typeof value.alt !== 'string' ||
    !Array.isArray(value.derivatives)
  )
    return false;
  return value.derivatives.every(isMediaDerivative);
}

function promotionMeta(
  value: unknown,
  sellingMinor: bigint | null,
  productId: string,
  requestId: string,
): { label: string; effective: string; percent: string | null } | null {
  if (value === null || value === undefined) return null;
  if (!isRecord(value) || value.campaignType !== 'darotime' || value.label !== 'داروتایم') {
    reportContractViolation(productId, requestId, 'invalid-promotion');
    return null;
  }
  try {
    const effectiveMoney = value.effectiveSelling as S['Money'];
    const effectiveMinor = parseIrrMoney(effectiveMoney);
    if (sellingMinor === null || effectiveMinor <= 0n || effectiveMinor >= sellingMinor)
      throw new Error('invalid promotion price');
    const bps = typeof value.percentageBps === 'number' ? value.percentageBps : null;
    return {
      label: 'داروتایم',
      effective: formatSellableToman(effectiveMoney),
      percent: bps === null ? null : String(bps / 100) + '٪',
    };
  } catch {
    reportContractViolation(productId, requestId, 'invalid-promotion');
    return null;
  }
}

function availabilityMeta(
  offer: S['OfferView'] | null,
  productId: string,
  requestId: string,
): { label: string; state: 'available' | 'unavailable' | 'unknown' } {
  if (offer === null) return { label: 'موجودی نامشخص', state: 'unknown' };
  if (offer.availability === 'available') return { label: 'موجود', state: 'available' };
  if (offer.availability === 'unavailable') return { label: 'ناموجود', state: 'unavailable' };
  if (offer.availability === 'unknown') return { label: 'موجودی نامشخص', state: 'unknown' };
  reportContractViolation(productId, requestId, 'invalid-availability');
  return { label: 'موجودی نامشخص', state: 'unknown' };
}

function CardImage({
  media,
  primary,
  productId,
  requestId,
}: {
  media: S['MediaView'] | null;
  primary: boolean;
  productId: string;
  requestId: string;
}) {
  if (media === null) {
    reportContractViolation(productId, requestId, 'missing-media');
    return <span className="product-card__image-placeholder">تصویر در دسترس نیست</span>;
  }
  if (!isMediaView(media)) {
    reportContractViolation(productId, requestId, 'invalid-media');
    return <span className="product-card__image-placeholder">تصویر در دسترس نیست</span>;
  }
  const hasInvalidDimensions = media.derivatives.some(
    (item) => item.width <= 0 || item.height <= 0,
  );
  if (hasInvalidDimensions) {
    reportContractViolation(productId, requestId, 'invalid-media');
    return <span className="product-card__image-placeholder">تصویر در دسترس نیست</span>;
  }
  const derivatives = media.derivatives;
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
    reportContractViolation(productId, requestId, 'invalid-media');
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
  requestId,
}: {
  offer: S['OfferView'] | null;
  productId: string;
  requestId: string;
}) {
  let selling: string | null = null;
  let sellingMinor: bigint | null = null;
  let comparison: string | null = null;

  const currentOffer = offer === null ? null : isRecord(offer) ? offer : null;
  if (offer !== null && currentOffer === null)
    reportContractViolation(productId, requestId, 'invalid-offer-price-contract');

  if (currentOffer) {
    const expectedPriceContract =
      currentOffer.priceBasis === 'base_sellable' &&
      currentOffer.taxStatus === 'not_calculated' &&
      currentOffer.consumerPayable === null &&
      currentOffer.purchasable === false;

    if (!expectedPriceContract) {
      reportContractViolation(productId, requestId, 'invalid-offer-price-contract');
    } else if (currentOffer.selling !== null) {
      try {
        selling = formatSellableToman(currentOffer.selling);
        sellingMinor = parseIrrMoney(currentOffer.selling);
      } catch {
        reportContractViolation(productId, requestId, 'invalid-selling-money');
      }
    } else if (currentOffer.comparison !== null) {
      reportContractViolation(productId, requestId, 'comparison-without-selling');
    }
    if (selling !== null && sellingMinor !== null && currentOffer.comparison !== null) {
      try {
        const formattedComparison = formatSellableToman(currentOffer.comparison);
        const comparisonMinor = parseIrrMoney(currentOffer.comparison);
        if (comparisonMinor > sellingMinor) comparison = formattedComparison;
        else if (comparisonMinor < sellingMinor)
          reportContractViolation(productId, requestId, 'comparison-below-selling');
      } catch {
        reportContractViolation(productId, requestId, 'invalid-comparison-money');
      }
    }
  }

  const promotion = promotionMeta(currentOffer?.promotion, sellingMinor, productId, requestId);
  const availability = availabilityMeta(currentOffer, productId, requestId);

  return (
    <div className="product-card__commercial">
      {comparison && (
        <p className="product-card__comparison">
          قیمت مقایسه‌ای: <bdi>{comparison}</bdi> تومان
        </p>
      )}
      {promotion && (
        <p className="product-card__promotion-badge">
          {promotion.label}
          {promotion.percent ? ' · ' + promotion.percent : ''}
        </p>
      )}
      <p className="product-card__price">
        {promotion ? (
          <>
            <span>قیمت داروتایم</span>
            <strong>
              <bdi>{promotion.effective}</bdi> <small>تومان</small>
            </strong>
            {selling && (
              <del className="product-card__base-price">
                <bdi>{selling}</bdi> تومان
              </del>
            )}
          </>
        ) : selling ? (
          <>
            <span>قیمت پایه</span>
            <strong>
              <bdi>{selling}</bdi> <small>تومان</small>
            </strong>
          </>
        ) : (
          <span className="product-card__price-unavailable">قیمت در دسترس نیست</span>
        )}
      </p>
      <div className="product-card__status-row">
        <span
          className={'product-card__availability product-card__availability--' + availability.state}
        >
          {availability.label}
        </span>
      </div>
    </div>
  );
}

function canAddToCart(offer: S['OfferView'] | null): offer is S['OfferView'] {
  if (
    offer === null ||
    offer.cartEligible !== true ||
    offer.availability !== 'available' ||
    offer.selling === null
  )
    return false;
  try {
    formatSellableToman(offer.selling);
    return true;
  } catch {
    return false;
  }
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
    isRecord(product) &&
    typeof product.id === 'string' &&
    product.id.trim().length > 0 &&
    typeof product.title === 'string' &&
    product.title.trim().length > 0 &&
    hasSafePath(product.path)
  );
}

export function ProductCard({
  product,
  requestId,
  primary = false,
  analyticsContext,
  analyticsPosition,
  secondaryClickEvent,
}: Props) {
  if (!hasSafeIdentity(product)) {
    reportContractViolation(
      isRecord(product) ? product.id : undefined,
      requestId,
      'invalid-identity',
    );
    throw new Error('InvalidProductCardIdentity');
  }
  let brandName: string | null = null;
  if (product.brand !== null) {
    if (
      isRecord(product.brand) &&
      typeof product.brand.id === 'string' &&
      product.brand.id.trim().length > 0 &&
      typeof product.brand.name === 'string' &&
      product.brand.name.trim().length > 0
    ) {
      brandName = product.brand.name;
    } else {
      reportContractViolation(product.id, requestId, 'invalid-brand');
    }
  }

  const analyticsSource =
    analyticsContext ?? (requestId === 'homepage' ? 'homepage' : 'product_discovery');
  return (
    <article
      className="product-card"
      data-analytics-impression="product_impression"
      data-analytics-resource-id={product.id}
      data-analytics-context={analyticsSource}
      data-analytics-position={analyticsPosition}
    >
      <a
        className="product-card__link"
        href={product.path}
        aria-label={product.title}
        data-analytics-click="product_click"
        data-analytics-click-secondary={secondaryClickEvent}
        data-analytics-resource-id={product.id}
        data-analytics-context={analyticsSource}
        data-analytics-position={analyticsPosition}
      >
        <CardImage
          media={product.media}
          primary={primary}
          productId={product.id}
          requestId={requestId}
        />
        <span className="product-card__identity">
          {brandName && <span className="product-card__brand">{brandName}</span>}
          <h2 className="product-card__title">{product.title}</h2>
        </span>
      </a>
      <CommercialFacts offer={product.offer} productId={product.id} requestId={requestId} />
      {canAddToCart(product.offer) && (
        <AddToCart skuId={product.offer.skuId} productId={product.id} disabled={false} compact />
      )}
    </article>
  );
}
