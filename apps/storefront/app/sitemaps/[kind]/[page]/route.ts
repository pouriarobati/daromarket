import { serverCommerceClient } from '../../../../src/commerce/server';
import { CommerceError } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../../../src/config/server';
import {
  isSitemapKind,
  SITEMAP_PARTITION_SIZE,
  sitemapUrlSetXml,
} from '../../../../src/seo/sitemap';

export const dynamic = 'force-dynamic';

interface Context {
  params: Promise<{ kind: string; page: string }>;
}

function notFound() {
  return new Response('Not Found\n', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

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

export async function GET(_request: Request, context: Context) {
  const params = await context.params;
  if (!isSitemapKind(params.kind) || !/^[1-9][0-9]{0,5}$/.test(params.page)) return notFound();
  const page = Number(params.page);
  if (!Number.isSafeInteger(page) || page > 100000) return notFound();

  const config = loadStorefrontConfig();
  try {
    const client = await serverCommerceClient();
    const paths =
      params.kind === 'article'
        ? (await client.call('storefront.content.sitemap')).items
            .slice((page - 1) * SITEMAP_PARTITION_SIZE, page * SITEMAP_PARTITION_SIZE)
            .map((item) => item.path)
        : (
            await client.request('storefront.seo.sitemap.routes', {
              query: { kind: params.kind, page, pageSize: SITEMAP_PARTITION_SIZE },
            })
          ).body.items.map((item) => item.path);
    return new Response(
      sitemapUrlSetXml(config.publicOrigin, paths),
      {
        headers: {
          'content-type': 'application/xml; charset=utf-8',
          'cache-control': 'no-store',
        },
      },
    );
  } catch (error) {
    if (error instanceof CommerceError) {
      if (error.status === 400 || error.status === 404) return notFound();
      return unavailable();
    }
    throw error;
  }
}
