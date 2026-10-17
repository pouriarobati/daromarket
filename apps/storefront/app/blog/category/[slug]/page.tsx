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
    title: 'مطالب دسته ' + decodeURIComponent(slug) + ' | دارومارکت',
    ...(loadStorefrontConfig().renderMode === 'client'
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}

export default async function CategoryArticles({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
  const basePath = '/blog/category/' + slug;
  if (loadStorefrontConfig().renderMode === 'client')
    return (
      <StorefrontShell currentPath={basePath}>
        <BlogListingClient page={page} category={slug} basePath={basePath} />
      </StorefrontShell>
    );

  const data = await (
    await serverCommerceClient()
  ).call('storefront.content.article.list', { query: { page, pageSize: 12, category: slug } });
  const name =
    data.items[0]?.categories.find((item) => item.slug === slug)?.name ?? decodeURIComponent(slug);
  return (
    <StorefrontShell currentPath={basePath}>
      <BlogListing page={data} heading={'خواندنی‌های ' + name} basePath={basePath} />
    </StorefrontShell>
  );
}
