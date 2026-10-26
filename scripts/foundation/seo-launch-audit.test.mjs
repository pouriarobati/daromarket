import test from 'node:test';
import assert from 'node:assert/strict';
import { auditTarget, runSeoAudit, markdownSummary } from './seo-launch-audit.mjs';

const ORIGIN = 'https://example.test';
const sitemapIndex =
  '<sitemapindex><sitemap><loc>' + ORIGIN + '/sitemaps/product/1/</loc></sitemap></sitemapindex>';
const sitemap = '<urlset><url><loc>' + ORIGIN + '/product/example/</loc></url></urlset>';
const html = (href, extras = '') =>
  '<!doctype html><html lang="fa"><head><title>Daromarket</title><link rel="canonical" href="' +
  ORIGIN +
  href +
  '"></head><body>' +
  extras +
  '</body></html>';
const documents = {
  '/robots.txt': 'User-agent: *\nAllow: /\nSitemap: ' + ORIGIN + '/sitemap.xml\n',
  '/sitemap.xml': sitemapIndex,
  '/sitemaps/product/1/': sitemap,
  '/': html('/'),
  '/blog/': html('/blog/', '<a href="/blog/?page=2" rel="next">more</a>'),
  '/product/example/': html('/product/example/'),
};

function fixture(overrides = {}) {
  const resources = { ...documents, ...overrides };
  return async (url, options) => {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    const parsed = new URL(url);
    const path = parsed.pathname;
    if (path === '/blog/' && parsed.searchParams.get('page') === '2')
      return new Response(html('/blog/?page=2'));

    if (!(path in resources)) return new Response('missing', { status: 404 });
    const value = resources[path];
    if (typeof value === 'function') return value();
    return new Response(value, { status: 200 });
  };
}

test('origin policy prevents unintended remote crawl or credential leakage', () => {
  assert.equal(auditTarget('http://localhost:3000', 'preview'), 'http://localhost:3000');
  assert.equal(auditTarget(ORIGIN, 'production'), ORIGIN);
  assert.throws(() => auditTarget('https://daromarket.com', 'preview'), /loopback/);
  assert.throws(() => auditTarget('http://daromarket.com', 'production'), /HTTPS/);
  assert.throws(() => auditTarget('https://user:secret@example.test', 'production'), /credentials/);
  assert.throws(() => auditTarget('https://example.test/private', 'production'), /path/);
});

test('audit reports healthy public SSR/sitemap and returns explicit summary', async () => {
  const result = await runSeoAudit({ origin: ORIGIN, mode: 'production', fetchImpl: fixture() });
  assert.equal(result.summary.status, 'PASS');
  assert.equal(result.summary.critical, 0);
  assert.equal(result.checked.sitemapPartitions.length, 1);
  assert.equal(result.checked.pages.length, 4);
  assert.match(markdownSummary(result), /no Search Console|does not measure rankings/);
});

test('audit detects blocked indexing and a broken sitemap without destructive operations', async () => {
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    fetchImpl: fixture({
      '/robots.txt': 'User-agent: *\nDisallow: /\n',
      '/sitemaps/product/1/': () => new Response('error', { status: 503 }),
    }),
  });
  assert.equal(result.summary.status, 'FAIL');
  assert.ok(result.issues.some((item) => item.code === 'ROBOTS_DISALLOW_ALL'));
  assert.ok(
    result.issues.some((item) => item.code === 'HTTP_STATUS' && item.detail.includes('503')),
  );
});

test('audit rejects third-party sitemap entries and does not fetch their URLs', async () => {
  const requests = [];
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    fetchImpl: async (url, options) => {
      requests.push(url);
      return fixture({
        '/sitemap.xml':
          '<sitemapindex><sitemap><loc>https://attacker.test/private</loc></sitemap></sitemapindex>',
      })(url, options);
    },
  });
  assert.equal(result.summary.status, 'FAIL');
  assert.ok(result.issues.some((item) => item.code === 'SITEMAP_INVALID_LOCATION'));
  assert.ok(requests.every((url) => new URL(url).origin === ORIGIN));
});

test('local preview deliberately disallowed by robots is not a production error', async () => {
  const local = 'http://localhost:3000';
  const result = await runSeoAudit({
    origin: local,
    mode: 'preview',
    maxPages: 2,
    fetchImpl: async (url) => {
      const path = new URL(url).pathname;
      if (path === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n');
      if (path === '/sitemap.xml')
        return new Response(
          '<sitemapindex><sitemap><loc>' +
            local +
            '/sitemaps/product/1/</loc></sitemap></sitemapindex>',
        );
      if (path === '/sitemaps/product/1/')
        return new Response(
          '<urlset><url><loc>' + local + '/product/example/</loc></url></urlset>',
        );
      return new Response('<html><head><title>Preview</title></head></html>');
    },
  });
  assert.equal(result.summary.critical, 0);
  assert.equal(result.summary.status, 'PASS');
});

test('malformed product JSON-LD is identified without executing scripts', async () => {
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    fetchImpl: fixture({
      '/product/example/': html(
        '/product/example/',
        '<script type="application/ld+json">{broken</script>',
      ),
    }),
  });
  assert.equal(result.summary.critical, 0);
  assert.ok(result.issues.some((entry) => entry.code === 'JSONLD_SYNTAX_INVALID'));
});
