'use client';

import { useEffect, useState } from 'react';
import {
  directoryCategories,
  publicDirectoryCategories,
  type DirectoryCategory,
} from './category-directory-data.ts';
import { browserCommerceClient } from '../commerce/browser.ts';
import { CategoryDirectory } from './CategoryDirectory.tsx';

export function CategoryDirectoryClient() {
  const [categories, setCategories] = useState<DirectoryCategory[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    const client = browserCommerceClient();
    client
      .request('storefront.catalog.categories', { signal: controller.signal })
      .then(({ body }) => {
        if (!controller.signal.aborted) setCategories(publicDirectoryCategories(body));
      })
      .catch(async () => {
        if (controller.signal.aborted) return;
        const fallback = await Promise.allSettled([
          client.request('storefront.search.products', {
            query: { q: '', page: 1 },
            signal: controller.signal,
          }),
          client.request('storefront.home', { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        const [results, home] = fallback;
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
  }, [retry]);

  if (error)
    return (
      <section className="plp__empty" role="alert">
        <h1>دریافت دسته‌بندی‌ها ممکن نشد</h1>
        <p>لطفاً دوباره تلاش کنید.</p>
        <button className="ui-button" onClick={() => setRetry((value) => value + 1)}>
          تلاش دوباره
        </button>
      </section>
    );
  if (!categories) return <p role="status">در حال دریافت دسته‌بندی‌ها…</p>;
  return <CategoryDirectory categories={categories} />;
}
