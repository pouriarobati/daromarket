import type { components } from '@daromarket/api-client';
import { formatSellableToman, parseIrrMoney } from '../product-discovery/money.ts';
import { ProductCard } from '../product-discovery/ProductCard.tsx';
import { AddToCart } from '../cart/AddToCart.tsx';
import { WishlistButton } from '../wishlist/WishlistButton.tsx';
import { BackInStockButton } from '../back-in-stock/BackInStock.tsx';

type S = components['schemas'];
type ProductPage = S['ProductPage'];
type Offer = S['OfferView'];
type Media = S['MediaView'];

const imageSizes = '(min-width: 64rem) 38rem, calc(100vw - 2rem)';

function nonblank(value: string | null): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function availabilityLabel(value: Offer['availability']): string {
  if (value === 'available') return 'موجود';
  if (value === 'unavailable') return 'ناموجود';
  return 'موجودی نامشخص';
}

function validPrice(value: Offer['selling']): string | null {
  if (value === null) return null;
  try {
    return formatSellableToman(value);
  } catch {
    return null;
  }
}
function validComparison(offer: Offer): string | null {
  if (offer.selling === null || offer.comparison === null) return null;
  try {
    formatSellableToman(offer.selling);
    if (parseIrrMoney(offer.comparison) <= parseIrrMoney(offer.selling)) return null;
    return formatSellableToman(offer.comparison);
  } catch {
    return null;
  }
}

function OfferFacts({ offer }: { offer: Offer }) {
  const selling = validPrice(offer.selling);
  const comparison = validComparison(offer);
  const promotion = offer.promotion ? validPrice(offer.promotion.effectiveSelling) : null;
  return (
    <section
      className="pdp__offer"
      aria-labelledby="pdp-offer-heading"
      data-availability={offer.availability}
    >
      <div className="pdp__offer-heading">
        <h2 id="pdp-offer-heading">قیمت و موجودی</h2>
        <p className="pdp__availability">{availabilityLabel(offer.availability)}</p>
      </div>

      <div className="pdp__pricing">
        {promotion ? (
          <>
            <p className="pdp__promotion-badge">
              {offer.promotion?.label}
              {offer.promotion?.percentageBps
                ? ' · ' + offer.promotion.percentageBps / 100 + '٪'
                : ''}
            </p>
            <p className="pdp__price">
              <span>قیمت داروتایم</span>
              <strong>
                <bdi>{promotion}</bdi> <small>تومان</small>
              </strong>
            </p>
            {selling && (
              <p className="pdp__base-price">
                قیمت پایه:{' '}
                <del>
                  <bdi>{selling}</bdi> تومان
                </del>
              </p>
            )}
          </>
        ) : selling ? (
          <p className="pdp__price">
            <span>قیمت پایه</span>
            <strong>
              <bdi>{selling}</bdi> <small>تومان</small>
            </strong>
          </p>
        ) : (
          <p className="pdp__price-unavailable">قیمت در دسترس نیست</p>
        )}
        {comparison && (
          <p className="pdp__comparison">
            قیمت مقایسه‌ای: <bdi>{comparison}</bdi> تومان
          </p>
        )}
      </div>

      <div className="pdp__delivery-note">
        <strong>ارسال سفارش</strong>
        <span>جزئیات زمان و هزینه ارسال در مرحله ارسال و مرور سفارش نمایش داده می‌شود.</span>
      </div>
    </section>
  );
}
function safeUrl(value: string): boolean {
  if (!value || /[\s\u0000-\u001f\u007f,]/u.test(value)) return false;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeDerivative(value: unknown): value is Media['derivatives'][number] {
  if (!isRecord(value)) return false;
  return (
    typeof value.width === 'number' &&
    Number.isSafeInteger(value.width) &&
    value.width > 0 &&
    value.width <= 10_000 &&
    typeof value.height === 'number' &&
    Number.isSafeInteger(value.height) &&
    value.height > 0 &&
    value.height <= 10_000 &&
    typeof value.url === 'string' &&
    safeUrl(value.url) &&
    ['image/png', 'image/jpeg', 'image/webp'].includes(String(value.mimeType))
  );
}

function imageManifest(media: Media) {
  const derivatives = (media as unknown as { derivatives?: unknown }).derivatives;
  if (!Array.isArray(derivatives) || !derivatives.length) return null;
  if (!derivatives.every(safeDerivative)) return null;
  const webp = derivatives.filter((item) => item.mimeType === 'image/webp');
  const fallback = derivatives.filter((item) => item.mimeType !== 'image/webp');
  const fallbackList = fallback.length ? fallback : webp;
  if (!fallbackList.length) return null;
  const source = fallbackList.reduce((best, item) => (item.width < best.width ? item : best));
  return { webp, fallback: fallbackList, source };
}
function ProductPicture({ media, primary }: { media: Media; primary: boolean }) {
  const manifest = imageManifest(media);
  if (!manifest) return <MediaPlaceholder />;
  const webpSrcSet = manifest.webp.map((item) => `${item.url} ${item.width}w`).join(', ');
  const fallbackSrcSet = manifest.fallback.map((item) => `${item.url} ${item.width}w`).join(', ');
  return (
    <picture className="pdp__picture">
      {webpSrcSet && <source type="image/webp" srcSet={webpSrcSet} sizes={imageSizes} />}
      <img
        src={manifest.source.url}
        srcSet={fallbackSrcSet || undefined}
        sizes={imageSizes}
        width={manifest.source.width}
        height={manifest.source.height}
        alt={media.alt}
        loading={primary ? 'eager' : 'lazy'}
        fetchPriority={primary ? 'high' : 'auto'}
      />
    </picture>
  );
}

function MediaPlaceholder() {
  return (
    <div className="pdp__media-placeholder" role="img" aria-label="تصویر محصول در دسترس نیست">
      تصویر محصول در دسترس نیست
    </div>
  );
}

function Gallery({ media }: { media: Media[] }) {
  if (!media.length) {
    return (
      <section className="pdp__gallery" aria-label="تصاویر محصول">
        <MediaPlaceholder />
      </section>
    );
  }
  return (
    <section className="pdp__gallery" aria-label="تصاویر محصول">
      <ol className="pdp__media-list">
        {media.map((item, index) => (
          <li key={item.assetId}>
            <ProductPicture media={item} primary={index === 0} />
          </li>
        ))}
      </ol>
    </section>
  );
}
function BodyContent({ body }: { body: ProductPage['product']['body'] }) {
  if (!body?.blocks.length) return null;
  return (
    <section className="pdp__content" aria-labelledby="pdp-content-heading">
      <h2 id="pdp-content-heading">اطلاعات محصول</h2>
      <div className="pdp__prose">
        {body.blocks.map((block) => {
          if (block.type === 'list') {
            if (!block.items?.length) return null;
            return (
              <ul key={block.id}>
                {block.items.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            );
          }
          if (block.type === 'heading') {
            if (!nonblank(block.text ?? null)) return null;
            if (block.level === 3) return <h3 key={block.id}>{block.text}</h3>;
            if (block.level === 4) return <h4 key={block.id}>{block.text}</h4>;
            return <h2 key={block.id}>{block.text}</h2>;
          }
          return nonblank(block.text ?? null) ? <p key={block.id}>{block.text}</p> : null;
        })}
      </div>
    </section>
  );
}

function formatFaNumber(value: number, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits }).format(value);
}

function Reviews({ reviews }: { reviews: ProductPage['reviews'] }) {
  const { summary, items } = reviews;
  return (
    <section className="pdp-reviews" id="reviews" aria-labelledby="pdp-reviews-heading">
      <header className="pdp-reviews__heading">
        <div>
          <span className="pdp-reviews__eyebrow">تجربه خریداران</span>
          <h2 id="pdp-reviews-heading">امتیازها و نظرات</h2>
        </div>
        {summary.reviewCount > 0 && (
          <div
            className="pdp-reviews__summary"
            aria-label={`میانگین ${formatFaNumber(summary.averageRating, 2)} از ۵، ${formatFaNumber(summary.reviewCount)} نظر`}
          >
            <strong>{formatFaNumber(summary.averageRating, 2)}</strong>
            <span aria-hidden="true">★</span>
            <small>{formatFaNumber(summary.reviewCount)} نظر</small>
          </div>
        )}
      </header>

      {summary.reviewCount === 0 ? (
        <p className="pdp-reviews__empty">هنوز نظری برای این محصول ثبت نشده است.</p>
      ) : (
        <>
          <div className="pdp-reviews__distribution" aria-label="توزیع امتیازها">
            {[5, 4, 3, 2, 1].map((rating) => {
              const count =
                rating === 5
                  ? summary.fiveStar
                  : rating === 4
                    ? summary.fourStar
                    : rating === 3
                      ? summary.threeStar
                      : rating === 2
                        ? summary.twoStar
                        : summary.oneStar;
              const percentage = summary.reviewCount ? (count / summary.reviewCount) * 100 : 0;
              return (
                <div key={rating} className="pdp-reviews__distribution-row">
                  <span>{formatFaNumber(rating)} ستاره</span>
                  <progress max={100} value={percentage}>
                    {Math.round(percentage)}%
                  </progress>
                  <small>{formatFaNumber(count)}</small>
                </div>
              );
            })}
          </div>

          <ol className="pdp-reviews__list">
            {items.map((review) => (
              <li key={review.id}>
                <article className="pdp-review">
                  <header className="pdp-review__header">
                    <div>
                      <strong>{review.reviewerDisplayName}</strong>
                      {review.verifiedPurchase && (
                        <span className="pdp-review__verified">خرید تأییدشده</span>
                      )}
                    </div>
                    <span
                      className="pdp-review__rating"
                      aria-label={`امتیاز ${formatFaNumber(review.rating)} از ۵`}
                    >
                      <span aria-hidden="true">
                        {'★'.repeat(review.rating)}
                        {'☆'.repeat(5 - review.rating)}
                      </span>
                    </span>
                  </header>
                  {nonblank(review.text) && <p className="pdp-review__text">{review.text}</p>}
                  <time dateTime={review.createdAt}>
                    {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(
                      new Date(review.createdAt),
                    )}
                  </time>
                  {review.replies.length > 0 && (
                    <div className="pdp-review__replies">
                      {review.replies.map((reply) => (
                        <article key={reply.id} className="pdp-review__reply">
                          <strong>{reply.authorDisplayName}</strong>
                          <p>{reply.text}</p>
                        </article>
                      ))}
                    </div>
                  )}
                </article>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function currentOffer(data: ProductPage): Offer | null {
  if (data.skus.length !== 1) return null;
  return data.skus[0]?.offer ?? null;
}

function RelatedProducts({ recommendations }: { recommendations: ProductPage['recommendations'] }) {
  if (!recommendations || recommendations.items.length === 0) return null;
  return (
    <section
      className="pdp__recommendations"
      aria-labelledby="pdp-related-heading"
      data-recommendation-strategy={recommendations.strategyVersion}
      data-recommendation-basis={recommendations.basis}
    >
      <header className="pdp__recommendations-heading">
        <div>
          <p>پیشنهاد مرتبط</p>
          <h2 id="pdp-related-heading">محصولات مرتبط</h2>
        </div>
      </header>
      <ul className="product-grid pdp__recommendation-grid" role="list">
        {recommendations.items.map((product, index) => (
          <li key={product.id}>
            <ProductCard
              product={product}
              requestId="pdp-related"
              analyticsContext="pdp_related"
              analyticsPosition={index + 1}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MobilePurchaseAction({
  offer,
  skuId,
  productId,
}: {
  offer: Offer;
  skuId: string;
  productId: string;
}) {
  const selling = validPrice(offer.selling);
  const promotion = offer.promotion ? validPrice(offer.promotion.effectiveSelling) : null;
  if (offer.cartEligible !== true || offer.availability !== 'available' || selling === null)
    return null;
  return (
    <aside className="pdp-mobile-purchase" aria-label="خرید سریع">
      <p>
        <span>قیمت</span>
        <strong>
          <bdi>{promotion ?? selling}</bdi> تومان
        </strong>
      </p>
      <AddToCart
        skuId={skuId}
        productId={productId}
        disabled={false}
        compact
        compactLabel="افزودن به سبد"
      />
    </aside>
  );
}

export function ProductDetail({ data }: { data: ProductPage }) {
  if (!nonblank(data.product.title)) throw new Error('InvalidProductPageIdentity');
  const offer = currentOffer(data);
  if (!offer) throw new Error('InvalidProductPageSkuShape');
  return (
    <article
      className="pdp"
      data-analytics-impression="product_view"
      data-analytics-resource-id={data.product.id}
      data-analytics-context="pdp"
    >
      <div className="pdp__core">
        <Gallery media={data.media} />
        <div className="pdp__facts">
          <header className="pdp__identity">
            {data.product.brand && nonblank(data.product.brand.name) && (
              <p className="pdp__brand">برند: {data.product.brand.name}</p>
            )}
            <h1>{data.product.title}</h1>
            <div className="pdp__identity-actions">
              <WishlistButton productId={data.product.id} />
            </div>
          </header>

          {nonblank(data.product.shortDescription) && (
            <p className="pdp__summary">{data.product.shortDescription}</p>
          )}

          <div className="pdp__purchase">
            <OfferFacts offer={offer} />
            <div className="pdp__purchase-action">
              <AddToCart
                skuId={data.skus[0]!.id}
                productId={data.product.id}
                disabled={
                  offer.cartEligible !== true ||
                  offer.availability !== 'available' ||
                  validPrice(offer.selling) === null
                }
              />
              {offer.cartEligible !== true && (
                <p className="pdp__purchase-status" role="status">
                  {offer.availability !== 'available'
                    ? 'این محصول در حال حاضر موجود نیست.'
                    : validPrice(offer.selling) === null
                      ? 'قیمت این محصول در حال حاضر در دسترس نیست.'
                      : 'افزودن این محصول به سبد در حال حاضر امکان‌پذیر نیست.'}
                </p>
              )}
              {offer.availability === 'unavailable' && (
                <BackInStockButton productId={data.product.id} skuId={data.skus[0]!.id} />
              )}
            </div>
          </div>
        </div>
      </div>

      <BodyContent body={data.product.body} />
      <Reviews reviews={data.reviews} />
      <RelatedProducts recommendations={data.recommendations} />

      <MobilePurchaseAction offer={offer} skuId={data.skus[0]!.id} productId={data.product.id} />
    </article>
  );
}
