'use client';

import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { Homepage } from './Homepage.tsx';

type HomePageView = components['schemas']['HomePageView'];

export function HomepageClient() {
  const [home, setHome] = useState<HomePageView | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    browserCommerceClient()
      .request('storefront.home', { signal: controller.signal })
      .then((response) => setHome(response.body))
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : 'Storefront request failed');
      });
    return () => controller.abort();
  }, []);

  if (error)
    return (
      <section className="home__empty" role="alert">
        <h2>دریافت صفحه اصلی انجام نشد</h2>
        <p>{error}</p>
      </section>
    );
  if (!home) return <p role="status">در حال دریافت صفحه اصلی…</p>;
  return <Homepage home={home} />;
}
