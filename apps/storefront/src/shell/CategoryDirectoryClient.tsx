'use client';

import { useEffect, useState } from 'react';
import { directoryCategories, type DirectoryCategory } from './category-directory-data.ts';
import { browserCommerceClient } from '../commerce/browser.ts';
import { CategoryDirectory } from './CategoryDirectory.tsx';

export function CategoryDirectoryClient() {
  const [categories, setCategories] = useState<DirectoryCategory[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const client = browserCommerceClient();
    Promise.allSettled([
      client.request('storefront.search.products', {
        query: { q: '', page: 1 },
        signal: controller.signal,
      }),
      client.request('storefront.home', { signal: controller.signal }),
    ])
      .then(([results, home]) => {
        if (controller.signal.aborted) return;
        if (results.status === 'rejected' && home.status === 'rejected') throw results.reason;
        setCategories(
          directoryCategories(
            results.status === 'fulfilled' ? results.value.body.categoryFacet : null,
            home.status === 'fulfilled' ? home.value.body : null,
          ),
        );
      })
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
