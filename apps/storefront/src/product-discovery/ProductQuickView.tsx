'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import type { components } from '@daromarket/api-client';
import { ChevronLeft, X } from 'lucide-react';
import { AddToCart } from '../cart/AddToCart.tsx';
import { browserCommerceClient } from '../commerce/browser.ts';
import { formatSellableToman } from './money.ts';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { responsiveImageManifest } from '../ui/responsive-media.ts';

type S = components['schemas'];
type ProductCard = S['ProductCard'];
type ProductPage = S['ProductPage'];
type Offer = S['OfferView'];

function nonblank(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function displayPrice(offer: Offer | null): string | null {
  if (!offer) return null;
  const money = offer.promotion?.effectiveSelling ?? offer.selling;
  if (!money) return null;
  try {
    return formatSellableToman(money);
  } catch {
    return null;
  }
}

function availabilityLabel(offer: Offer | null): string {
  if (!offer || offer.availability === 'unknown') return 'وضعیت موجودی نامشخص';
  return offer.availability === 'available' ? 'موجود' : 'ناموجود';
}

function summary(data: ProductPage | null): string | null {
  if (!data) return null;
  if (nonblank(data.product.shortDescription)) return data.product.shortDescription;
  for (const block of data.product.body?.blocks ?? []) {
    if (block.type === 'paragraph' && nonblank(block.text)) return block.text;
    if (block.type === 'list' && block.items?.length) {
      const item = block.items.find(nonblank);
      if (item) return item;
    }
  }
  return null;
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
      sizes="(max-width: 39.99rem) 42vw, 16rem"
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
  const price = displayPrice(offer);
  const media = detail?.media[0] ?? product.media;
  const description = summary(detail);
  const canPurchase =
    skuId !== null &&
    offer?.cartEligible === true &&
    offer.availability === 'available' &&
    offer.selling !== null;

  return (
    <>
      {productLink}

      <dialog
        ref={dialogRef}
        className="product-quick-view"
        aria-labelledby={`quick-view-title-${product.id}`}
        onClose={() => setOpen(false)}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) closeQuickView();
        }}
      >
        <section className="product-quick-view__sheet">
          <div className="product-quick-view__handle" aria-hidden="true" />
          <header className="product-quick-view__header">
            <strong>مشاهده سریع</strong>
            <button
              className="product-quick-view__close"
              type="button"
              aria-label="بستن مشاهده سریع"
              onClick={closeQuickView}
            >
              <X aria-hidden="true" />
            </button>
          </header>

          <div className="product-quick-view__content">
            <div className="product-quick-view__media">
              <QuickViewImage media={media} title={product.title} />
            </div>

            <div className="product-quick-view__facts">
              {detail?.product.brand && (
                <a className="product-quick-view__brand" href={detail.product.brand.path}>
                  {detail.product.brand.name}
                </a>
              )}
              <h2 id={`quick-view-title-${product.id}`}>
                {detail?.product.title ?? product.title}
              </h2>

              <div className="product-quick-view__meta">
                <span data-state={offer?.availability ?? 'unknown'}>
                  {availabilityLabel(offer)}
                </span>
                {price && (
                  <strong>
                    <bdi>{price}</bdi> <small>تومان</small>
                  </strong>
                )}
              </div>

              {status === 'loading' && (
                <div
                  className="product-quick-view__loading"
                  role="status"
                  aria-label="در حال دریافت جزئیات محصول"
                >
                  <span className="ui-skeleton" />
                  <span className="ui-skeleton" />
                  <span className="ui-skeleton" />
                </div>
              )}

              {description && <p className="product-quick-view__summary">{description}</p>}

              {status === 'error' && (
                <p className="product-quick-view__error" role="status">
                  اطلاعات تکمیلی در حال حاضر در دسترس نیست. می‌توانید صفحه محصول را باز کنید.
                </p>
              )}
            </div>
          </div>

          <footer className="product-quick-view__actions">
            {canPurchase && skuId ? (
              <AddToCart
                skuId={skuId}
                productId={product.id}
                disabled={false}
                compact
                compactLabel="افزودن به سبد"
              />
            ) : (
              <span className="product-quick-view__availability">{availabilityLabel(offer)}</span>
            )}

            <a className="product-quick-view__details-link" href={product.path}>
              مشاهده جزئیات بیشتر
              <ChevronLeft aria-hidden="true" />
            </a>
          </footer>
        </section>
      </dialog>
    </>
  );
}
