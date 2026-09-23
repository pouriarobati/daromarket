import { loadStorefrontConfig } from '../../src/config/server';

export const dynamic = 'force-dynamic';

export function GET() {
  const { publicOrigin } = loadStorefrontConfig();
  return new Response(null, {
    status: 308,
    headers: {
      location: publicOrigin + '/sitemap.xml',
      'cache-control': 'no-store',
    },
  });
}
