import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditTarget,
  runSeoAudit,
  markdownSummary,
  validateAuditManifest,
} from './seo-launch-audit.mjs';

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

test('manifest is bounded to normalized public routes and approved permanent redirects', () => {
  const valid = validateAuditManifest({
    schemaVersion: 1,
    importantPaths: ['/category/health/'],
    redirects: [{ from: '/old-health/', to: '/category/health/', status: 301 }],
  });
  assert.equal(valid.redirects.length, 1);
  assert.throws(() => validateAuditManifest({ importantPaths: ['//other.test/private'] }), /paths/);
  assert.throws(
    () => validateAuditManifest({ importantPaths: ['/api/v1/admin/users'] }),
    /internal/,
  );
  assert.throws(
    () => validateAuditManifest({ importantPaths: ['/%61pi/v1/admin/users'] }),
    /internal/,
  );
  assert.throws(
    () => validateAuditManifest({ importantPaths: ['/product/%2fprivate'] }),
    /internal/,
  );
  assert.throws(
    () => validateAuditManifest({ importantPaths: ['/category/../admin/'] }),
    /normalized/,
  );
  assert.throws(
    () => validateAuditManifest({ redirects: [{ from: '/old/', to: '/new/', status: 302 }] }),
    /permanent/,
  );
  assert.throws(() => validateAuditManifest({ importantPaths: Array(13).fill('/a/') }), /bounded/);
});

test('missing important pages and broken sitemap URLs are critical HTTP failures', async () => {
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    manifest: { importantPaths: ['/category/missing/'] },
    fetchImpl: fixture({
      '/product/example/': () => new Response('not found', { status: 404 }),
    }),
  });
  assert.equal(result.summary.status, 'FAIL');
  assert.ok(
    result.issues.some(
      (entry) =>
        entry.code === 'HTTP_STATUS' &&
        entry.url.includes('/category/missing/') &&
        entry.severity === 'critical',
    ),
  );
  assert.ok(
    result.issues.some(
      (entry) =>
        entry.code === 'HTTP_STATUS' &&
        entry.url.includes('/product/example/') &&
        entry.severity === 'critical',
    ),
  );
});

test('expected redirect is verified with exact permanent status and a live final destination', async () => {
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    manifest: {
      importantPaths: ['/category/health/'],
      redirects: [{ from: '/legacy-health/', to: '/category/health/', status: 301 }],
    },
    fetchImpl: fixture({
      '/category/health/': html('/category/health/'),
      '/legacy-health/': () =>
        new Response('', {
          status: 301,
          headers: { location: '/category/health/' },
        }),
    }),
  });
  assert.equal(result.summary.status, 'PASS');
  assert.equal(result.checked.expectedRedirects.length, 1);
  assert.equal(result.checked.expectedRedirects[0].destinationOk, true);
  assert.equal(result.summary.importantPathsConfigured, 1);
});

test('redirect status, wrong destination and off-origin hops fail closed without remote fetching', async () => {
  const requests = [];
  const manifest = {
    redirects: [
      { from: '/wrong-status/', to: '/product/example/', status: 301 },
      { from: '/wrong-target/', to: '/product/example/', status: 308 },
      { from: '/off-origin/', to: '/product/example/', status: 301 },
    ],
  };
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    manifest,
    fetchImpl: async (url, options) => {
      requests.push(url);
      return fixture({
        '/wrong-status/': () =>
          new Response('', { status: 302, headers: { location: '/product/example/' } }),
        '/wrong-target/': () => new Response('', { status: 308, headers: { location: '/blog/' } }),
        '/off-origin/': () =>
          new Response('', { status: 301, headers: { location: 'https://attacker.test/secret' } }),
      })(url, options);
    },
  });
  assert.equal(result.summary.status, 'FAIL');
  for (const code of [
    'REDIRECT_STATUS_MISMATCH',
    'REDIRECT_TARGET_MISMATCH',
    'REDIRECT_TARGET_OFF_ORIGIN',
  ])
    assert.ok(
      result.issues.some((entry) => entry.code === code),
      code,
    );
  assert.ok(requests.every((url) => new URL(url).origin === ORIGIN));
});

test('canonical mismatch and missing Product JSON-LD type are reported separately', async () => {
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    fetchImpl: fixture({
      '/product/example/': html(
        '/different/',
        '<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList"}</script>',
      ),
    }),
  });
  assert.equal(result.summary.status, 'FAIL');
  assert.ok(result.issues.some((entry) => entry.code === 'CANONICAL_NOT_SELF'));
  assert.ok(result.issues.some((entry) => entry.code === 'PRODUCT_STRUCTURED_DATA_MISSING'));
});

test('configured important paths are sampled before optional sitemap pages', async () => {
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    maxPages: 3,
    manifest: { importantPaths: ['/category/health/'] },
    fetchImpl: fixture({ '/category/health/': html('/category/health/') }),
  });
  assert.equal(result.summary.status, 'PASS');
  assert.ok(result.checked.pages.some((page) => page.url.endsWith('/category/health/')));
  assert.equal(
    result.checked.pages.some((page) => page.url.endsWith('/product/example/')),
    false,
  );
});

test('article sitemap samples report missing Article or BlogPosting structured type', async () => {
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    fetchImpl: fixture({
      '/sitemap.xml':
        '<sitemapindex><sitemap><loc>' +
        ORIGIN +
        '/sitemaps/article/1/</loc></sitemap></sitemapindex>',
      '/sitemaps/article/1/':
        '<urlset><url><loc>' + ORIGIN + '/blog/article-example/</loc></url></urlset>',
      '/blog/article-example/': html(
        '/blog/article-example/',
        '<script type="application/ld+json">{"@type":"WebPage"}</script>',
      ),
    }),
  });
  assert.equal(result.summary.status, 'PASS');
  assert.ok(result.issues.some((entry) => entry.code === 'ARTICLE_STRUCTURED_DATA_MISSING'));
});

test('robots sitemap origin mismatch and repeated sitemap entries are diagnosed', async () => {
  const result = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    fetchImpl: fixture({
      '/robots.txt': 'User-agent: *\nAllow: /\nSitemap: https://other.test/sitemap.xml\n',
      '/sitemaps/product/1/':
        '<urlset><url><loc>' +
        ORIGIN +
        '/product/example/</loc></url><url><loc>' +
        ORIGIN +
        '/product/example/</loc></url></urlset>',
    }),
  });
  assert.equal(result.summary.status, 'FAIL');
  assert.ok(result.issues.some((entry) => entry.code === 'ROBOTS_SITEMAP_MISMATCH'));
  assert.ok(result.issues.some((entry) => entry.code === 'DUPLICATE_SITEMAP_URL'));
});

test('relative sitemap index and URL entries are rejected as invalid XML location contracts', async () => {
  const indexResult = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    fetchImpl: fixture({
      '/sitemap.xml':
        '<sitemapindex><sitemap><loc>/sitemaps/product/1/</loc></sitemap></sitemapindex>',
    }),
  });
  assert.ok(indexResult.issues.some((entry) => entry.code === 'SITEMAP_RELATIVE_LOCATION'));

  const urlResult = await runSeoAudit({
    origin: ORIGIN,
    mode: 'production',
    fetchImpl: fixture({
      '/sitemaps/product/1/': '<urlset><url><loc>/product/example/</loc></url></urlset>',
    }),
  });
  assert.ok(urlResult.issues.some((entry) => entry.code === 'SITEMAP_RELATIVE_URL'));
  assert.equal(urlResult.summary.status, 'FAIL');
});
