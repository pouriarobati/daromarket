import { loadStorefrontConfig } from '../../src/config/server';
import { robotsText } from '../../src/seo/sitemap';

export const dynamic = 'force-dynamic';

export function GET() {
  const { publicOrigin } = loadStorefrontConfig();
  return new Response(robotsText(publicOrigin), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
