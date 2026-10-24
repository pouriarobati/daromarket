import type { Metadata } from 'next';
import { BlogListing } from '../../../../src/content/BlogListing';
import { serverCommerceClient } from '../../../../src/commerce/server';
import { StorefrontShell } from '../../../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return { title: 'مطالب دسته ' + decodeURIComponent(slug) + ' | دارومارکت' };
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
  const data = await (
    await serverCommerceClient()
  ).call('storefront.content.article.list', { query: { page, pageSize: 12, category: slug } });
  const name =
    data.items[0]?.categories.find((item) => item.slug === slug)?.name ?? decodeURIComponent(slug);
  return (
    <StorefrontShell currentPath={'/blog/category/' + slug}>
      <BlogListing
        page={data}
        heading={'خواندنی‌های ' + name}
        basePath={'/blog/category/' + slug}
        category={slug}
      />
    </StorefrontShell>
  );
}
