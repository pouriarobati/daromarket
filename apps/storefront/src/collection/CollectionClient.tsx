'use client';

import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { CollectionContent } from './CollectionPage.tsx';

type CollectionPage = components['schemas']['StorefrontCollectionPage'];

export function CollectionClient({ id }: { id: string }) {
  const [data, setData] = useState<CollectionPage | null>(null);
  const [requestId, setRequestId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    browserCommerceClient()
      .request('storefront.collection', { params: { id }, signal: controller.signal })
      .then((response) => {
        setData(response.body);
        setRequestId(response.headers.get('x-request-id') ?? '');
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : 'Collection request failed');
      });
    return () => controller.abort();
  }, [id]);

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
