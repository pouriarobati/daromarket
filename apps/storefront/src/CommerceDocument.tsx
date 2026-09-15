import type { components } from '@daromarket/api-client';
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
export function CategoryContent({ data }: { data: S['CategoryPage'] }) {
  return (
    <>
      <Breadcrumb items={data.breadcrumb} />
      <h1>{data.category.name}</h1>
      <p>{data.pageInfo.total} محصول</p>
      {data.items.length ? (
        <div className="products">
          {data.items.map((p, i) => (
            <article key={p.id}>
              {p.media && (
                <a href={p.path}>
                  <Media media={p.media} primary={i === 0} />
                </a>
              )}
              <h2>
                <a href={p.path}>{p.title}</a>
              </h2>
              {p.brand && <p>{p.brand.name}</p>}
              <Price offer={p.offer} />
            </article>
          ))}
        </div>
      ) : (
        <p>هنوز محصول منتشرشده‌ای در این دسته‌بندی وجود ندارد.</p>
      )}
      <nav aria-label="صفحه‌بندی">
        {data.pageInfo.page > 1 && (
          <a
            rel="prev"
            href={
              data.seo.path + (data.pageInfo.page === 2 ? '' : '?page=' + (data.pageInfo.page - 1))
            }
          >
            صفحه قبل
          </a>
        )}{' '}
        {data.pageInfo.page < data.pageInfo.pageCount && (
          <a rel="next" href={data.seo.path + '?page=' + (data.pageInfo.page + 1)}>
            صفحه بعد
          </a>
        )}
      </nav>
    </>
  );
}
