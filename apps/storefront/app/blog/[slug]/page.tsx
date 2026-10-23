import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { CommerceError } from '@daromarket/api-client';
import { ArticlePage } from '../../../src/content/ArticlePage';
import { BlogArticleClient } from '../../../src/content/BlogArticleClient';
import { decodeBlogSlugParam } from '../../../src/content/blogSlug';
import { serverCommerceClient } from '../../../src/commerce/server';
import { loadStorefrontConfig } from '../../../src/config/server';
import { StorefrontShell } from '../../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

function socialImageUrl(image: Awaited<ReturnType<typeof load>>['ogImage']) {
  if (!image) return undefined;
  return image.derivatives.at(-1)?.url ?? image.derivatives[0]?.url;
}

async function load(slug: string) {
  try {
    return await (
      await serverCommerceClient()
    ).call('storefront.content.article.get', { params: { slug: decodeBlogSlugParam(slug) } });
  } catch (error) {
    if (error instanceof URIError) notFound();
    if (error instanceof CommerceError && error.status === 404) notFound();
    throw error;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (loadStorefrontConfig().renderMode === 'client')
    return { title: 'خواندنی‌های دارومارکت', robots: { index: false, follow: false } };
  const detail = await load(slug);
  const config = loadStorefrontConfig();
  const canonical = detail.canonicalUrl ?? config.publicOrigin + detail.article.path;
  return {
    title: detail.seoTitle,
    description: detail.seoDescription,
    alternates: { canonical },
    robots: { index: config.indexable && detail.robotsIndex, follow: detail.robotsFollow },
    twitter: {
      card: socialImageUrl(detail.ogImage) ? 'summary_large_image' : 'summary',
      title: detail.ogTitle,
      description: detail.ogDescription,
      images: socialImageUrl(detail.ogImage) ? [socialImageUrl(detail.ogImage)!] : undefined,
    },
    openGraph: {
      type: 'article',
      locale: 'fa_IR',
      siteName: 'دارومارکت',
      title: detail.ogTitle,
      description: detail.ogDescription,
      url: canonical,
      publishedTime: detail.article.publishedAt,
      modifiedTime: detail.article.updatedAt,
      images: socialImageUrl(detail.ogImage)
        ? [{ url: socialImageUrl(detail.ogImage)!, alt: detail.ogImage?.alt }]
        : undefined,
    },
  };
}

export default async function ArticleRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (loadStorefrontConfig().renderMode === 'client')
    return (
      <StorefrontShell currentPath={'/blog/' + slug}>
        <BlogArticleClient slug={slug} />
      </StorefrontShell>
    );
  const detail = await load(slug);
  if (detail.redirectPath) permanentRedirect(detail.redirectPath);
  const config = loadStorefrontConfig();
  const canonical = detail.canonicalUrl ?? config.publicOrigin + detail.article.path;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': detail.legacyHtml ? 'BlogPosting' : 'Article',
    headline: detail.article.title,
    description: detail.seoDescription,
    mainEntityOfPage: canonical,
    datePublished: detail.article.publishedAt,
    dateModified: detail.article.updatedAt,
    author: detail.author
      ? { '@type': 'Person', name: detail.author.name }
      : { '@type': 'Organization', name: 'دارومارکت' },
    reviewedBy: detail.reviewer ? { '@type': 'Person', name: detail.reviewer.name } : undefined,
    image: socialImageUrl(detail.ogImage),
    publisher: { '@type': 'Organization', name: 'دارومارکت', url: config.publicOrigin },
  };
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'دارومارکت', item: config.publicOrigin + '/' },
      { '@type': 'ListItem', position: 2, name: 'خواندنی‌ها', item: config.publicOrigin + '/blog' },
      { '@type': 'ListItem', position: 3, name: detail.article.title, item: canonical },
    ],
  };
  return (
    <StorefrontShell currentPath={detail.article.path}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, '\\u003c') }}
      />
      <ArticlePage detail={detail} />
    </StorefrontShell>
  );
}
