'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { decodeBlogSlugParam } from './blogSlug.ts';
import { ArticlePage } from './ArticlePage.tsx';

type PublicArticleDetail = components['schemas']['PublicArticleDetail'];

export function BlogArticleClient({ slug }: { slug: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<PublicArticleDetail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setDetail(null);
    setError('');
    let decoded: string;
    try {
      decoded = decodeBlogSlugParam(slug);
    } catch {
      setError('آدرس مقاله معتبر نیست.');
      return () => controller.abort();
    }
    browserCommerceClient()
      .call('storefront.content.article.get', {
        params: { slug: decoded },
        signal: controller.signal,
      })
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.redirectPath) {
          router.replace(response.redirectPath);
          return;
        }
        setDetail(response);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : 'دریافت مقاله انجام نشد.');
      });
    return () => controller.abort();
  }, [slug, router]);

  if (error) return <p className="readings-page__error" role="alert">{error}</p>;
  if (!detail) return <p role="status">در حال دریافت مقاله…</p>;
  return <ArticlePage detail={detail} />;
}
