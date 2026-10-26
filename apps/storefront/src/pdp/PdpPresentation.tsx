import type { components } from '@daromarket/api-client';
import { formatSellableToman, parseIrrMoney } from '../product-discovery/money.ts';
import { ProductCard } from '../product-discovery/ProductCard.tsx';
import { AddToCart } from '../cart/AddToCart.tsx';
import { WishlistButton } from '../wishlist/WishlistButton.tsx';
import { CustomerReviewForm } from '../reviews/CustomerReviewForm.tsx';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { responsiveImageManifest } from '../ui/responsive-media.ts';
import { STORE_PROFILE } from '../store/store-profile.ts';
import { normalizeProductText, summaryContent } from './product-text.ts';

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
function validPromotion(offer: Offer): string | null {
  if (!offer.promotion || offer.selling === null) return null;
  if (offer.promotion.campaignType !== 'darotime' || offer.promotion.label !== 'داروتایم')
    return null;
  try {
    const selling = parseIrrMoney(offer.selling);
    const effective = parseIrrMoney(offer.promotion.effectiveSelling);
    if (effective <= 0n || effective >= selling) return null;
    return formatSellableToman(offer.promotion.effectiveSelling);
  } catch {
    return null;
  }
}

function OfferFacts({ offer }: { offer: Offer }) {
  const selling = validPrice(offer.selling);
  const promotion = validPromotion(offer);
  const inStoreOnly = offer.saleChannel === 'in_store_only';
  return (
    <section
      className="pdp__offer"
      aria-labelledby="pdp-offer-heading"
      data-availability={offer.availability}
      data-sale-channel={offer.saleChannel}
    >
      <div className="pdp__offer-heading">
        <h2 id="pdp-offer-heading">قیمت و موجودی</h2>
        <p className="pdp__availability">
          {inStoreOnly && offer.availability === 'available'
            ? 'موجود در داروخانه'
            : availabilityLabel(offer.availability)}
        </p>
      </div>
      {inStoreOnly && offer.availability === 'available' && (
        <p className="pdp__sale-channel-status">فقط خرید حضوری</p>
      )}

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
              <span>قیمت</span>
              <strong>
                <bdi>{promotion}</bdi> <small>تومان</small>
              </strong>
            </p>
            {selling && (
              <p className="pdp__base-price">
                <del>
                  <bdi>{selling}</bdi> تومان
                </del>
              </p>
            )}
          </>
        ) : selling ? (
          <p className="pdp__price">
            <span>قیمت</span>
            <strong>
              <bdi>{selling}</bdi> <small>تومان</small>
            </strong>
          </p>
        ) : (
          <p className="pdp__price-unavailable">قیمت در دسترس نیست</p>
        )}
      </div>

      {offer.availability === 'available' && !inStoreOnly && offer.cartEligible === true && (
        <div className="pdp__delivery-note">
          <strong>ارسال سفارش</strong>
          <span>جزئیات زمان و هزینه ارسال در مرحله ارسال و مرور سفارش نمایش داده می‌شود.</span>
        </div>
      )}
    </section>
  );
}
function ProductPicture({ media, primary }: { media: Media; primary: boolean }) {
  if (!responsiveImageManifest(media)) return <MediaPlaceholder />;
  return (
    <ResponsiveMedia
      media={media}
      sizes={imageSizes}
      primary={primary}
      preferLargestSource
      pictureClassName="pdp__picture"
    />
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
function ProductSummary({ text }: { text: string | null }) {
  if (!nonblank(text)) return null;
  const content = summaryContent(text);
  if (!content.text) return null;
  return content.bullets ? (
    <ul className="pdp__summary-list">
      {content.bullets.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  ) : (
    <p className="pdp__summary">{content.text}</p>
  );
}

function BodyContent({ body }: { body: ProductPage['product']['body'] }) {
  if (!body?.blocks.length)
    return (
      <section className="pdp__content" aria-labelledby="pdp-content-heading">
        <h2 id="pdp-content-heading">اطلاعات محصول</h2>
        <p>
          اطلاعات تکمیلی این محصول هنوز منتشر نشده است. برای بررسی مشخصات پیش از خرید، با داروخانه
          تماس بگیرید.
        </p>
        <a href={STORE_PROFILE.phoneHref}>تماس با داروخانه</a>
      </section>
    );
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
                  <li key={index}>{normalizeProductText(item)}</li>
                ))}
              </ul>
            );
          }
          if (block.type === 'heading') {
            if (!nonblank(block.text ?? null)) return null;
            if (block.level === 3)
              return <h3 key={block.id}>{normalizeProductText(block.text ?? '')}</h3>;
            if (block.level === 4)
              return <h4 key={block.id}>{normalizeProductText(block.text ?? '')}</h4>;
            return <h2 key={block.id}>{normalizeProductText(block.text ?? '')}</h2>;
          }
          return nonblank(block.text ?? null) ? (
            <p key={block.id}>{normalizeProductText(block.text ?? '')}</p>
          ) : null;
        })}
      </div>
    </section>
  );
}

function formatFaNumber(value: number, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits }).format(value);
}

function Reviews({ reviews, productId }: { reviews: ProductPage['reviews']; productId: string }) {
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
      <CustomerReviewForm productId={productId} />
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
      id="related-products"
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

function InStoreOnlyPharmacyInfo() {
  return (
    <section className="pdp__pharmacy-info" aria-labelledby="pdp-pharmacy-info-heading">
      <div>
        <h3 id="pdp-pharmacy-info-heading">{STORE_PROFILE.pharmacyName}</h3>
        <p>{STORE_PROFILE.address}</p>
      </div>
      <div className="pdp__pharmacy-actions">
        <a href={STORE_PROFILE.phoneHref}>
          تماس: <bdi dir="ltr">{STORE_PROFILE.phoneDisplay}</bdi>
        </a>
        <a
          href={STORE_PROFILE.directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
        >
          مسیریابی
        </a>
      </div>
      {STORE_PROFILE.businessHours && (
        <p className="pdp__pharmacy-hours">ساعات کاری: {STORE_PROFILE.businessHours}</p>
      )}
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
  const promotion = validPromotion(offer);
  if (offer.availability !== 'available' || selling === null) return null;
  if (offer.saleChannel === 'in_store_only')
    return (
      <aside className="pdp-mobile-purchase" aria-label="خرید حضوری">
        <p>
          <span>قیمت</span>
          <strong>
            <bdi>{promotion ?? selling}</bdi> تومان
          </strong>
        </p>
        <span className="pdp-mobile-purchase__in-store">فقط خرید حضوری</span>
      </aside>
    );
  if (offer.cartEligible !== true) return null;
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
  if (data.skus.length > 1) throw new Error('InvalidProductPageSkuShape');
  const offer = currentOffer(data);
  const skuId = data.skus[0]?.id ?? null;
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
              <p className="pdp__brand">
                برند: <a href={data.product.brand.path}>{data.product.brand.name}</a>
              </p>
            )}
            <h1>{data.product.title}</h1>
            <div className="pdp__identity-actions">
              <WishlistButton productId={data.product.id} />
            </div>
          </header>

          <ProductSummary text={data.product.shortDescription} />

          <div className="pdp__purchase">
            {offer ? (
              <OfferFacts offer={offer} />
            ) : (
              <section className="pdp__offer" data-availability="unavailable">
                <div className="pdp__offer-heading">
                  <h2>قیمت و موجودی</h2>
                  <p className="pdp__availability">ناموجود</p>
                </div>
                <p className="pdp__price-unavailable">قیمت در دسترس نیست</p>
              </section>
            )}
            <div className="pdp__purchase-action">
              {offer?.saleChannel === 'in_store_only' && offer.availability === 'available' ? (
                <>
                  <p className="pdp__purchase-status pdp__purchase-status--in-store" role="status">
                    این محصول موجود است اما امکان خرید آنلاین ندارد و فقط به‌صورت حضوری از داروخانه
                    قابل تهیه است.
                  </p>
                  <InStoreOnlyPharmacyInfo />
                </>
              ) : (
                <>
                  {offer && skuId && (
                    <AddToCart
                      skuId={skuId}
                      productId={data.product.id}
                      disabled={
                        offer.cartEligible !== true ||
                        offer.availability !== 'available' ||
                        validPrice(offer.selling) === null
                      }
                    />
                  )}
                  {offer?.availability !== 'available' &&
                    Boolean(data.recommendations?.items.length) && (
                      <a href="#related-products">مشاهده محصولات مرتبط</a>
                    )}
                  {(!offer || offer.cartEligible !== true) && (
                    <p className="pdp__purchase-status" role="status">
                      {!offer || offer.availability !== 'available'
                        ? 'این محصول در حال حاضر موجود نیست.'
                        : validPrice(offer.selling) === null
                          ? 'قیمت این محصول در حال حاضر در دسترس نیست.'
                          : 'افزودن این محصول به سبد در حال حاضر امکان‌پذیر نیست.'}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <BodyContent body={data.product.body} />
      <Reviews reviews={data.reviews} productId={data.product.id} />
      <RelatedProducts recommendations={data.recommendations} />

      {offer && skuId && (
        <MobilePurchaseAction offer={offer} skuId={skuId} productId={data.product.id} />
      )}
    </article>
  );
}
