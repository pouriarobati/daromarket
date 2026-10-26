import type { Metadata } from 'next';
import { BlogListing } from '../../src/content/BlogListing';
import { blogListingCanonical, blogListingPage } from '../../src/content/listing-pagination-seo';
import { serverCommerceClient } from '../../src/commerce/server';
import { loadStorefrontConfig } from '../../src/config/server';
import { StorefrontShell } from '../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}): Promise<Metadata> {
  const page = blogListingPage((await searchParams).page);
  return {
    title: 'خواندنی‌های دارومارکت',
    description:
      'مجله سلامت و سبک زندگی دارومارکت؛ راهنماهای کاربردی درباره مکمل‌ها، سلامت و مراقبت شخصی.',

    alternates: {
      canonical: blogListingCanonical(loadStorefrontConfig().publicOrigin, '/blog', page),
    },
  };
}

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = blogListingPage(params.page);
  const data = await (
    await serverCommerceClient()
  ).call('storefront.content.article.list', {
    query: { page, pageSize: 12 },
  });
  const config = loadStorefrontConfig();
  const robots = config.indexable;
  return (
    <StorefrontShell currentPath="/blog">
      <div data-indexable={robots ? 'true' : 'false'}>
        <BlogListing page={data} />
      </div>
    </StorefrontShell>
  );
}
