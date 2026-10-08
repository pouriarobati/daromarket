'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import type { components } from '@daromarket/api-client';
import { BadgePercent, Check, ChevronLeft, X } from 'lucide-react';
import { AddToCart } from '../cart/AddToCart.tsx';
import { WishlistButton } from '../wishlist/WishlistButton.tsx';
import { browserCommerceClient } from '../commerce/browser.ts';
import { formatSellableToman } from './money.ts';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { ProductPresentationIcon } from './ProductPresentationIcon.tsx';
import { responsiveImageManifest } from '../ui/responsive-media.ts';

type S = components['schemas'];
type ProductCard = S['ProductCard'];
type ProductPage = S['ProductPage'];
type Offer = S['OfferView'];
type QuickView = S['ProductQuickViewPresentation'];

const EMPTY_QUICK_VIEW: QuickView = {
  tags: [],
  facts: [],
  benefits: [],
  labels: [],
};

function nonblank(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function displayPrice(offer: Offer | null, effective: boolean): string | null {
  if (!offer) return null;
  const value = effective ? (offer.promotion?.effectiveSelling ?? offer.selling) : offer.selling;
  if (!value) return null;
  try {
    return formatSellableToman(value);
  } catch {
    return null;
  }
}

function promotionPercentage(offer: Offer | null): string | null {
  const bps = offer?.promotion?.percentageBps;
  if (typeof bps !== 'number' || bps <= 0) return null;
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(bps / 100) + '٪';
}

function descriptionLines(value: string | null | undefined): string[] {
  if (!nonblank(value)) return [];
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter(
      (line) =>
        !/^(نوع محصول|فرم محصول|سایز|حجم|وزن|محل مصرف|کد بهداشتی|جنسیت مصرف)\s*:/u.test(line),
    )
    .slice(0, 5);
}

function labelTone(label: string): 'danger' | 'warning' | 'brand' {
  if (/داروتایم|تخفیف/u.test(label)) return 'danger';
  if (/پرفروش|محبوب|ویژه|پریمیوم/u.test(label)) return 'warning';
  return 'brand';
}

function localizeDigits(value: string): string {
  const digits = '۰۱۲۳۴۵۶۷۸۹';
  return value.replace(/\d/g, (digit) => digits[Number(digit)] ?? digit);
}

function QuickViewImage({ media, title }: { media: S['MediaView'] | null; title: string }) {
  if (!media || !responsiveImageManifest(media)) {
    return (
      <div
        className="product-quick-view__image-placeholder"
        role="img"
        aria-label="تصویر محصول در دسترس نیست"
      >
        تصویر محصول در دسترس نیست
      </div>
    );
  }
  return (
    <ResponsiveMedia
      media={media}
      sizes="(max-width: 39.99rem) 100vw, 40rem"
      alt={title}
      pictureClassName="product-quick-view__picture"
    />
  );
}

type Props = {
  product: ProductCard;
  children: ReactNode;
  ariaLabel: string;
  analyticsContext: string;
  analyticsPosition?: number | undefined;
  secondaryClickEvent?: 'search_result_click' | undefined;
};

export function ProductQuickView({
  product,
  children,
  ariaLabel,
  analyticsContext,
  analyticsPosition,
  secondaryClickEvent,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<ProductPage | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(
    () => () => {
      requestRef.current?.abort();
    },
    [],
  );

  async function loadDetail() {
    if (detail || status === 'loading') return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setStatus('loading');
    try {
      const response = await browserCommerceClient().request('storefront.product', {
        params: { id: product.id },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setDetail(response.body);
      setStatus('ready');
    } catch {
      if (controller.signal.aborted) return;
      setStatus('error');
    }
  }

  function openQuickView() {
    setActiveMediaIndex(0);
    setOpen(true);
    void loadDetail();
  }

  function closeQuickView() {
    dialogRef.current?.close();
  }

  function handleProductClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !window.matchMedia('(max-width: 39.99rem)').matches
    ) {
      return;
    }
    event.preventDefault();
    openQuickView();
  }

  const productLink = (
    <a
      className="product-card__link product-card__quick-view-link"
      href={product.path}
      aria-label={ariaLabel}
      aria-haspopup="dialog"
      data-analytics-click="product_click"
      data-analytics-click-secondary={secondaryClickEvent}
      data-analytics-resource-id={product.id}
      data-analytics-context={analyticsContext}
      data-analytics-position={analyticsPosition}
      onClick={handleProductClick}
    >
      {children}
    </a>
  );

  if (!open) return productLink;

  const sku = detail?.skus.length === 1 ? detail.skus[0] : null;
  const offer = sku?.offer ?? product.offer;
  const skuId = sku?.id ?? product.offer?.skuId ?? null;
  const effectivePrice = displayPrice(offer, true);
  const basePrice = displayPrice(offer, false);
  const discount = promotionPercentage(offer);
  const quickView = detail?.product.quickView ?? EMPTY_QUICK_VIEW;
  const gallery =
    detail?.media.length && detail.media.length > 0
      ? detail.media
      : product.media
        ? [product.media]
        : [];
  const media = gallery[activeMediaIndex] ?? gallery[0] ?? null;
  const description = descriptionLines(detail?.product.shortDescription);
  const subtitle = description[0] ?? null;
  const benefits =
    quickView.benefits.length > 0
      ? quickView.benefits.filter((benefit) => benefit !== subtitle).slice(0, 4)
      : description.slice(1, 5);
  const visibleTags = quickView.tags.slice(0, 4);
  const visibleLabels = quickView.labels.slice(0, 2);
  const visibleFacts = quickView.facts.slice(0, 4);
  const inStoreOnly = offer?.saleChannel === 'in_store_only' && offer.availability === 'available';
  const canPurchase =
    skuId !== null &&
    offer?.saleChannel === 'online_and_in_store' &&
    offer.cartEligible === true &&
    offer.availability === 'available' &&
    offer.selling !== null;

  const categoryCrumbs = detail?.breadcrumb ?? [];
  const breadcrumb = [
    ...categoryCrumbs,
    ...(detail?.product.brand
      ? [{ label: detail.product.brand.name, path: detail.product.brand.path }]
      : []),
  ].filter(
    (item, index, all) => all.findIndex((candidate) => candidate.path === item.path) === index,
  );

  return (
    <>
      {productLink}
      <dialog
        ref={dialogRef}
        className="product-quick-view"
        aria-labelledby={`quick-view-title-${product.id}`}
        onClose={() => setOpen(false)}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) event.stopPropagation();
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          event.stopPropagation();
          closeQuickView();
        }}
      >
        <section className="product-quick-view__sheet">
          <div className="product-quick-view__handle" aria-hidden="true" />
          <div className="product-quick-view__wishlist">
            <WishlistButton productId={product.id} compact />
          </div>
          <button
            className="product-quick-view__close"
            type="button"
            aria-label="بستن کوییک پی‌دی‌پی"
            onClick={closeQuickView}
          >
            <X aria-hidden="true" />
          </button>

          <div className="product-quick-view__scroll">
            <div className="product-quick-view__hero">
              <QuickViewImage media={media} title={product.title} />
              {gallery.length > 1 && (
                <div className="product-quick-view__gallery-dots" aria-label="تصاویر محصول">
                  {gallery.map((item, index) => (
                    <button
                      key={item.assetId}
                      type="button"
                      className={index === activeMediaIndex ? 'is-active' : undefined}
                      aria-label={`تصویر ${new Intl.NumberFormat('fa-IR').format(index + 1)} از ${new Intl.NumberFormat('fa-IR').format(gallery.length)}`}
                      aria-current={index === activeMediaIndex ? 'true' : undefined}
                      onClick={() => setActiveMediaIndex(index)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="product-quick-view__body">
              {breadcrumb.length > 0 && (
                <nav className="product-quick-view__breadcrumb" aria-label="مسیر محصول">
                  {breadcrumb.map((item, index) => (
                    <span key={item.path}>
                      {index > 0 && <ChevronLeft aria-hidden="true" />}
                      <a href={item.path}>{item.label}</a>
                    </span>
                  ))}
                </nav>
              )}

              <h2 id={`quick-view-title-${product.id}`}>
                {localizeDigits(detail?.product.title ?? product.title)}
              </h2>

              {subtitle && <p className="product-quick-view__subtitle">{subtitle}</p>}

              {visibleLabels.length > 0 && (
                <div className="product-quick-view__labels" aria-label="لیبل‌های محصول">
                  {visibleLabels.map((label) => (
                    <span
                      key={label.definitionId ?? label.label}
                      data-tone={labelTone(label.label)}
                    >
                      <ProductPresentationIcon iconKey={label.iconKey} />
                      <span>
                        {label.label}
                        {label.value && <>: {label.value}</>}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {visibleTags.length > 0 && (
                <div className="product-quick-view__tags" aria-label="تگ‌های محصول">
                  {visibleTags.map((tag) => (
                    <span key={tag.definitionId ?? tag.label}>
                      <ProductPresentationIcon iconKey={tag.iconKey} />
                      <span>
                        {tag.label}
                        {tag.value && <>: {tag.value}</>}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {visibleFacts.length > 0 && (
                <dl className="product-quick-view__facts" data-count={visibleFacts.length}>
                  {visibleFacts.map((fact) => (
                    <div key={fact.definitionId ?? fact.label}>
                      <dt>
                        <ProductPresentationIcon iconKey={fact.iconKey} />
                        <span>{fact.label}</span>
                      </dt>
                      <dd>{localizeDigits(fact.value)}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {benefits.length > 0 && (
                <section
                  className="product-quick-view__benefits"
                  aria-labelledby={`quick-benefits-${product.id}`}
                >
                  <h3 id={`quick-benefits-${product.id}`}>ویژگی‌ها و مزایا</h3>
                  <ul>
                    {benefits.map((benefit) => (
                      <li key={benefit}>
                        <Check aria-hidden="true" />
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {offer?.promotion && (
                <section className="product-quick-view__promotion" aria-label="تخفیف داروتایم">
                  <div className="product-quick-view__promotion-copy">
                    <span className="product-quick-view__promotion-icon" aria-hidden="true">
                      <BadgePercent />
                    </span>
                    <span>
                      <strong>{offer.promotion.label || 'داروتایم'}</strong>
                      <small>تخفیف داروتایم</small>
                    </span>
                  </div>
                  {discount && <b>{discount}</b>}
                </section>
              )}

              {status === 'loading' && (
                <div
                  className="product-quick-view__loading"
                  role="status"
                  aria-label="در حال دریافت جزئیات محصول"
                >
                  <span className="ui-skeleton" />
                  <span className="ui-skeleton" />
                </div>
              )}

              {status === 'error' && (
                <p className="product-quick-view__error" role="status">
                  اطلاعات تکمیلی در حال حاضر در دسترس نیست. از «جزئیات بیشتر» وارد صفحه محصول شوید.
                </p>
              )}
            </div>
          </div>

          <footer className="product-quick-view__actions">
            <div
              className="product-quick-view__price"
              data-promoted={offer?.promotion ? 'true' : 'false'}
            >
              {effectivePrice ? (
                <>
                  {offer?.promotion && basePrice && basePrice !== effectivePrice && (
                    <del>{basePrice} تومان</del>
                  )}
                  <strong>
                    <bdi>{effectivePrice}</bdi> <small>تومان</small>
                  </strong>
                </>
              ) : (
                <span>قیمت در دسترس نیست</span>
              )}
            </div>

            <a className="product-quick-view__details-link" href={product.path}>
              جزئیات بیشتر
            </a>

            {canPurchase && skuId ? (
              <AddToCart
                skuId={skuId}
                productId={product.id}
                disabled={false}
                compact
                compactLabel="افزودن به سبد"
              />
            ) : (
              <span className="product-quick-view__availability">
                {inStoreOnly
                  ? 'موجود در داروخانه · فقط خرید حضوری'
                  : offer?.availability === 'unavailable'
                    ? 'ناموجود'
                    : offer?.availability === 'unknown'
                      ? 'موجودی نامشخص'
                      : 'امکان خرید آنلاین نیست'}
              </span>
            )}
          </footer>
        </section>
      </dialog>
    </>
  );
}
