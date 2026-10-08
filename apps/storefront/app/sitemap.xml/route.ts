import { serverCommerceClient } from '../../src/commerce/server';
import { CommerceError } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../src/config/server';
import { sitemapIndexXml } from '../../src/seo/sitemap';

export const dynamic = 'force-dynamic';

function unavailable() {
  return new Response('Service Unavailable\n', {
    status: 503,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'retry-after': '60',
    },
  });
}

export async function GET() {
  const config = loadStorefrontConfig();
  try {
    const client = await serverCommerceClient();
    const [summary, articles] = await Promise.all([
      client.call('storefront.seo.sitemap.summary'),
      client.call('storefront.content.sitemap'),
    ]);
    return new Response(
      sitemapIndexXml(config.publicOrigin, { ...summary.counts, article: articles.items.length }),
      {
        headers: {
          'content-type': 'application/xml; charset=utf-8',
          'cache-control': 'no-store',
        },
      },
    );
  } catch (error) {
    if (error instanceof CommerceError) return unavailable();
    throw error;
  }
}
