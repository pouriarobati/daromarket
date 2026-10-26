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
    title: 'مطالب مرتبط با ' + decodeURIComponent(slug) + ' | دارومارکت',
    robots: { index: false, follow: true },
    alternates: {
      canonical: blogListingCanonical(
        loadStorefrontConfig().publicOrigin,
        '/blog/tag/' + slug,
        page,
      ),
    },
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
  const page = blogListingPage(query.page);
  const data = await (
    await serverCommerceClient()
  ).call('storefront.content.article.list', { query: { page, pageSize: 12, tag: slug } });
  return (
    <StorefrontShell currentPath={'/blog/tag/' + slug}>
      <BlogListing
        page={data}
        heading={'مطالب مرتبط با «' + decodeURIComponent(slug) + '»'}
        basePath={'/blog/tag/' + slug}
        tag={slug}
      />
    </StorefrontShell>
  );
}
