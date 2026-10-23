'use client';

import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { CollectionContent } from './CollectionPage.tsx';

type CollectionPage = components['schemas']['StorefrontCollectionPage'];

export function CollectionClient({ id, page = 1 }: { id: string; page?: number }) {
  const [data, setData] = useState<CollectionPage | null>(null);
  const [requestId, setRequestId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setData(null);
    browserCommerceClient()
      .request('storefront.collection', {
        params: { id },
        query: { page },
        signal: controller.signal,
      })
      .then((response) => {
        if (controller.signal.aborted) return;
        setData(response.body);
        setRequestId(response.headers.get('x-request-id') ?? '');
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : 'Collection request failed');
      });
    return () => controller.abort();
  }, [id, page]);

  if (error)
    return (
      <section className="plp__empty" role="alert">
        <h2>دریافت کالکشن انجام نشد</h2>
        <p>{error}</p>
      </section>
    );
  if (!data) return <p role="status">در حال دریافت کالکشن…</p>;
  return <CollectionContent data={data} requestId={requestId} />;
}
