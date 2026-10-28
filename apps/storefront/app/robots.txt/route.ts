import { loadStorefrontConfig } from '../../src/config/server';
import { robotsText } from '../../src/seo/sitemap';

export const dynamic = 'force-dynamic';

export function GET() {
  const { publicOrigin, indexable } = loadStorefrontConfig();
  // Google must crawl public preview pages to see their noindex response headers.
  return new Response(indexable ? robotsText(publicOrigin) : 'User-agent: *\nAllow: /\n', {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
