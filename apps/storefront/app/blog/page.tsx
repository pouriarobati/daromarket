import type { Metadata } from 'next';
import { BlogListing } from '../../src/content/BlogListing';
import { BlogListingClient } from '../../src/content/BlogListingClient';
import { serverCommerceClient } from '../../src/commerce/server';
import { loadStorefrontConfig } from '../../src/config/server';
import { StorefrontShell } from '../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return {
    title: 'خواندنی‌های دارومارکت',
    description:
      'مجله سلامت و سبک زندگی دارومارکت؛ راهنماهای کاربردی درباره مکمل‌ها، سلامت و مراقبت شخصی.',
    ...(loadStorefrontConfig().renderMode === 'client'
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const config = loadStorefrontConfig();
  if (config.renderMode === 'client')
    return (
      <StorefrontShell currentPath="/blog">
        <BlogListingClient page={page} />
      </StorefrontShell>
    );

  const data = await (
    await serverCommerceClient()
  ).call('storefront.content.article.list', {
    query: { page, pageSize: 12 },
  });
  return (
    <StorefrontShell currentPath="/blog">
      <div data-indexable={config.indexable ? 'true' : 'false'}>
        <BlogListing page={data} />
      </div>
    </StorefrontShell>
  );
}
