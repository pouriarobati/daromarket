import type { Metadata } from 'next';
import { BlogListing } from '../../../../src/content/BlogListing';
import { BlogListingClient } from '../../../../src/content/BlogListingClient';
import { serverCommerceClient } from '../../../../src/commerce/server';
import { loadStorefrontConfig } from '../../../../src/config/server';
import { StorefrontShell } from '../../../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: 'مطالب مرتبط با ' + decodeURIComponent(slug) + ' | دارومارکت',
    robots: { index: false, follow: loadStorefrontConfig().renderMode !== 'client' },
  };
}

export default async function TagArticles({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
  const basePath = '/blog/tag/' + slug;
  const heading = 'مطالب مرتبط با «' + decodeURIComponent(slug) + '»';
  if (loadStorefrontConfig().renderMode === 'client')
    return (
      <StorefrontShell currentPath={basePath}>
        <BlogListingClient page={page} tag={slug} heading={heading} basePath={basePath} />
      </StorefrontShell>
    );

  const data = await (
    await serverCommerceClient()
  ).call('storefront.content.article.list', { query: { page, pageSize: 12, tag: slug } });
  return (
    <StorefrontShell currentPath={basePath}>
      <BlogListing page={data} heading={heading} basePath={basePath} />
    </StorefrontShell>
  );
}
