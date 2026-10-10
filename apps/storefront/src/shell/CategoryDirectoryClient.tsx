'use client';

import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { CategoryDirectory } from './CategoryDirectory.tsx';

type Category = components['schemas']['CategoryFacet']['values'][number];

export function CategoryDirectoryClient() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    browserCommerceClient()
      .request('storefront.search.products', {
        query: { q: '', page: 1 },
        signal: controller.signal,
      })
      .then(({ body }) => setCategories(body.categoryFacet.values))
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, []);

  if (error)
    return <p role="alert">دریافت دسته‌بندی‌ها ممکن نشد. لطفاً صفحه را دوباره بارگذاری کنید.</p>;
  if (!categories) return <p role="status">در حال دریافت دسته‌بندی‌ها…</p>;
  return <CategoryDirectory categories={categories} />;
}
