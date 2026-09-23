import type { components } from '@daromarket/api-client';
import { ProductCard } from './product-discovery/ProductCard.tsx';
type S = components['schemas'];
function Media({ media, primary = false }: { media: S['MediaView']; primary?: boolean }) {
  const images = media.derivatives.filter((d) => d.mimeType === 'image/webp');
  const fallback = media.derivatives.find((d) => d.mimeType !== 'image/webp') ?? images[0]!;
  return (
    <picture>
      <source
        type="image/webp"
        srcSet={images.map((d) => d.url + ' ' + d.width + 'w').join(', ')}
        sizes="(max-width: 600px) 90vw, 480px"
      />
      <img
        src={fallback.url}
        width={fallback.width}
        height={fallback.height}
        alt={media.alt}
        loading={primary ? 'eager' : 'lazy'}
        fetchPriority={primary ? 'high' : 'auto'}
      />
    </picture>
  );
}
function Price({ offer }: { offer: S['OfferView'] | null }) {
  if (!offer?.selling) return <p>قیمت در دسترس نیست</p>;
  // Formatting uses canonical integer IRR without converting through binary floating-point.
  return (
    <>
      <p>
        قیمت پایه: <b>{new Intl.NumberFormat('fa-IR').format(BigInt(offer.selling.minor))}</b> ریال
      </p>
      <p>
        {offer.availability === 'available'
          ? 'موجود'
          : offer.availability === 'unavailable'
            ? 'ناموجود'
            : 'موجودی نامشخص'}
      </p>
    </>
  );
}
function Breadcrumb({ items }: { items: S['ProductPage']['breadcrumb'] }) {
  return (
    <nav aria-label="مسیر صفحه">
      <a href="/">دارومارکت</a>
      {items.map((c) => (
        <span key={c.path}>
          {' '}
          / <a href={c.path}>{c.label}</a>
        </span>
      ))}
    </nav>
  );
}
export function ProductContent({ data }: { data: S['ProductPage'] }) {
  return (
    <>
      <Breadcrumb items={data.breadcrumb} />
      <h1>{data.product.title}</h1>
      {data.media.map((m, i) => (
        <Media key={m.assetId} media={m} primary={i === 0} />
      ))}
      {data.product.brand && <p>برند: {data.product.brand.name}</p>}
      <p>{data.product.shortDescription}</p>
      {data.skus.map((s) => (
        <section key={s.id}>
          <Price offer={s.offer} />
        </section>
      ))}
      <p>خرید آنلاین در این مرحله فعال نیست.</p>
      {data.product.body?.blocks.map((b) =>
        b.type === 'list' ? (
          <ul key={b.id}>
            {b.items?.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        ) : b.type === 'heading' ? (
          <h2 key={b.id}>{b.text}</h2>
        ) : (
          <p key={b.id}>{b.text}</p>
        ),
      )}
    </>
  );
}
export function CategoryContent({
  data,
  requestId,
}: {
  data: S['CategoryPage'];
  requestId: string;
}) {
  const { page, pageCount, total } = data.pageInfo;
  return (
    <div className="plp">
      <Breadcrumb items={data.breadcrumb} />
      <header className="plp__header">
        <h1>{data.category.name}</h1>
        <p className="plp__count">{formatFaInteger(total)} محصول</p>
      </header>
      {data.items.length ? (
        <ul className="product-grid">
          {data.items.map((product, index) => (
            <li key={productListKey(product, index)}>
              <ProductCard product={product} requestId={requestId} primary={index === 0} />
            </li>
          ))}
        </ul>
      ) : (
        <section className="plp__empty" aria-labelledby="plp-empty-heading">
          <h2 id="plp-empty-heading">محصولی برای نمایش نیست</h2>
          <p>هنوز محصول منتشرشده‌ای در این دسته‌بندی وجود ندارد.</p>
        </section>
      )}
      {pageCount > 1 && (
        <nav className="plp__pagination" aria-label="صفحه‌بندی">
          {page > 1 && (
            <a rel="prev" href={categoryPageHref(data.seo.path, page - 1)}>
              صفحه قبل
            </a>
          )}
          <span className="plp__page" aria-current="page">
            صفحه {formatFaInteger(page)} از {formatFaInteger(pageCount)}
          </span>
          {page < pageCount && (
            <a rel="next" href={categoryPageHref(data.seo.path, page + 1)}>
              صفحه بعد
            </a>
          )}
        </nav>
      )}
    </div>
  );
}

function categoryPageHref(path: string, page: number): string {
  return page === 1 ? path : `${path}?page=${page}`;
}

function formatFaInteger(value: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value);
}

function productListKey(product: S['ProductCard'], index: number): string {
  const value = product as unknown;
  if (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0
  ) {
    return value.id;
  }
  return `invalid-product-${index}`;
}
