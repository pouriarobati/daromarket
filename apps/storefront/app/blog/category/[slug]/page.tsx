import type { Metadata } from 'next';
import { BlogListing } from '../../../../src/content/BlogListing';
import {
  blogListingCanonical,
  blogListingPage,
} from '../../../../src/content/listing-pagination-seo';
import { loadStorefrontConfig } from '../../../../src/config/server';
import { serverCommerceClient } from '../../../../src/commerce/server';
import { StorefrontShell } from '../../../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = blogListingPage((await searchParams).page);
  return {
    alternates: {
      canonical: blogListingCanonical(
        loadStorefrontConfig().publicOrigin,
        '/blog/category/' + slug,
        page,
      ),
    },
    title: 'مطالب دسته ' + decodeURIComponent(slug) + ' | دارومارکت',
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
  const page = blogListingPage(query.page);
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
