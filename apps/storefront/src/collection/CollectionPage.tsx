import type { components } from '@daromarket/api-client';
import { ProductCard } from '../product-discovery/ProductCard.tsx';

type CollectionPage = components['schemas']['StorefrontCollectionPage'];

export function CollectionContent({
  data,
  requestId,
}: {
  data: CollectionPage;
  requestId: string;
}) {
  return (
    <div className="plp collection-page">
      <header className="plp__header">
        <h1>{data.title}</h1>
        <p className="plp__count">{data.items.length.toLocaleString('fa-IR')} محصول در این صفحه</p>
      </header>

      {data.items.length ? (
        <ul className="product-grid" role="list">
          {data.items.map((product, index) => (
            <li key={product.id}>
              <ProductCard product={product} requestId={requestId} primary={index === 0} />
            </li>
          ))}
        </ul>
      ) : (
        <section className="plp__empty" aria-labelledby="collection-empty-heading">
          <h2 id="collection-empty-heading">محصولی برای نمایش نیست</h2>
          <p>در حال حاضر محصول فعالی در این کالکشن وجود ندارد.</p>
        </section>
      )}
      {data.pageInfo && (
        <nav className="collection-pagination" aria-label="صفحه‌های مجموعه">
          {data.pageInfo.page > 1 && (
            <a
              className="ui-button ui-button--secondary"
              href={`/collection/${data.id}/?page=${data.pageInfo.page - 1}`}
            >
              صفحه قبل
            </a>
          )}
          <span>صفحه {data.pageInfo.page.toLocaleString('fa-IR')}</span>
          {data.pageInfo.hasNextPage && (
            <a
              className="ui-button ui-button--secondary"
              href={`/collection/${data.id}/?page=${data.pageInfo.page + 1}`}
            >
              صفحه بعد
            </a>
          )}
        </nav>
      )}
    </div>
  );
}
