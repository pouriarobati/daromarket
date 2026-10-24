import type { components } from '@daromarket/api-client';
import { ProgressiveProductGrid } from '../product-discovery/ProgressiveProductGrid.tsx';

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
      <header className="plp__header collection-page__header">
        <h1>{data.title}</h1>
      </header>

      {data.items.length ? (
        <ProgressiveProductGrid
          initialItems={data.items}
          initialRequestId={requestId}
          initialPage={data.pageInfo?.page ?? 1}
          pageCount={(data.pageInfo?.page ?? 1) + (data.pageInfo?.hasNextPage ? 1 : 0)}
          total={null}
          pageSize={24}
          pageHref={'/collection/' + data.id + '/'}
          source={{ kind: 'collection', resourceId: data.id }}
        />
      ) : (
        <section className="plp__empty" aria-labelledby="collection-empty-heading">
          <h2 id="collection-empty-heading">محصولی برای نمایش نیست</h2>
          <p>در حال حاضر محصول فعالی در این کالکشن وجود ندارد.</p>
        </section>
      )}
    </div>
  );
}
