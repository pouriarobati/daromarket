'use client';

import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { BlogListing } from './BlogListing.tsx';

type PublicArticlePage = components['schemas']['PublicArticlePage'];

export function BlogListingClient({
  page,
  category,
  tag,
  heading,
  basePath,
}: {
  page: number;
  category?: string;
  tag?: string;
  heading?: string;
  basePath?: string;
}) {
  const [data, setData] = useState<PublicArticlePage | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    browserCommerceClient()
      .call('storefront.content.article.list', {
        query: { page, pageSize: 12, ...(category ? { category } : {}), ...(tag ? { tag } : {}) },
        signal: controller.signal,
      })
      .then((response) => {
        if (!controller.signal.aborted) setData(response);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : 'دریافت مقالات انجام نشد.');
      });
    return () => controller.abort();
  }, [page, category, tag]);

  if (error) return <p className="readings-page__error" role="alert">{error}</p>;
  if (!data) return <p role="status">در حال دریافت مقالات…</p>;
  const resolvedHeading = category
    ? 'خواندنی‌های ' +
      (data.items[0]?.categories.find((item) => item.slug === category)?.name ?? category)
    : heading;
  return (
    <BlogListing
      page={data}
      heading={resolvedHeading ?? 'خواندنی‌های دارومارکت'}
      basePath={basePath ?? '/blog'}
    />
  );
}
