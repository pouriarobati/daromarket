// Runtime SEO smoke on an isolated mock API and ephemeral localhost ports.
// This is not a live Production, provider or database test.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawnCommand, assertRuntime, root } from './process.mjs';
import { waitReady, closeChildren } from './applications.mjs';

assertRuntime();
const evaluatedAt = '2026-10-28T00:00:00.000Z';
const articlePath = '/blog/fixture-article/';
let unavailable = false;
const api = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  const path = url.pathname;
  let status = 200;
  let body;
  if (path.endsWith('/health/ready')) body = { status: 'ok' };
  else if (path.endsWith('/seo/sitemap/summary')) {
    status = unavailable ? 503 : 200;
    body = { counts: { product: 1, category: 1, brand: 1 }, evaluatedAt };
  } else if (path.endsWith('/content/sitemap')) {
    status = unavailable ? 503 : 200;
    body = { items: [{ path: articlePath, updatedAt: evaluatedAt }] };
  } else if (path.endsWith('/seo/sitemap/routes')) {
    const routes = { product: '/product/', category: '/category/', brand: '/brand/' };
    const kind = url.searchParams.get('kind');
    const page = Number(url.searchParams.get('page'));
    if (unavailable) status = 503;
    else if (!kind || !(kind in routes) || page !== 1) status = 404;
    else {
      body = {
        kind,
        items: [{ path: routes[kind] }],
        pageInfo: { page: 1, pageSize: 10000, total: 1, pageCount: 1 },
        evaluatedAt,
      };
    }
  } else status = 404;
  response.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(status >= 400 ? { code: 'ServiceUnavailable' } : body));
});
api.listen(0, '127.0.0.1');
await once(api, 'listening');

async function freePort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}
const port = await freePort();
let internalPort = await freePort();
while (internalPort === port) internalPort = await freePort();
const origin = 'http://127.0.0.1:' + port;
const inherited = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^(DARO_|VITE_|NEXT_PUBLIC_)/.test(name)),
);
const child = spawnCommand(process.execPath, ['scripts/foundation/serve-storefront.mjs'], {
  cwd: root,
  env: {
    ...inherited,
    NODE_ENV: 'production',
    DARO_ENV: 'test',
    PORT: String(port),
    HOSTNAME: '127.0.0.1',
    DARO_STOREFRONT_INTERNAL_PORT: String(internalPort),
    DARO_API_ORIGIN: 'http://127.0.0.1:' + api.address().port,
    DARO_PUBLIC_ORIGIN: origin,
  },
  stdio: 'inherit',
});
try {
  await waitReady(origin + '/robots.txt', [child]);
  const robots = await fetch(origin + '/robots.txt');
  assert.equal(robots.status, 200);
  assert.equal(await robots.text(), 'User-agent: *\nAllow: /\n');
  assert.match(robots.headers.get('x-robots-tag') ?? '', /\bnoindex\b/);
  assert.equal(robots.headers.get('cache-control'), 'no-store');

  const redirect = await fetch(origin + '/sitemap_index.xml', { redirect: 'manual' });
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), origin + '/sitemap.xml');

  const index = await fetch(origin + '/sitemap.xml');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('x-robots-tag') ?? '', /\bnoindex\b/);
  const xml = await index.text();
  for (const kind of ['product', 'category', 'brand', 'article'])
    assert.ok(xml.includes(origin + '/sitemaps/' + kind + '/1/'), kind);

  const article = await fetch(origin + '/sitemaps/article/1/');
  assert.equal(article.status, 200);
  assert.ok((await article.text()).includes(origin + articlePath));
  assert.match(article.headers.get('x-robots-tag') ?? '', /\bnoindex\b/);

  unavailable = true;
  const outage = await fetch(origin + '/sitemap.xml');
  assert.equal(outage.status, 503);
  assert.equal(outage.headers.get('cache-control'), 'no-store');
  assert.ok(Number(outage.headers.get('retry-after')) > 0);
  console.log('PASS preview robots/noindex, sitemap index, article membership, and API outage');
} finally {
  await closeChildren([child]);
  await new Promise((resolve, reject) => {
    api.close((error) => (error ? reject(error) : resolve()));
  });
}
