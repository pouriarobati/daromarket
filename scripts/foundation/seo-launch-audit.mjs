import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_BODY = 4_000_000;
const MAX_SITEMAPS = 24;
const MAX_PAGES = 18;
const MAX_IMPORTANT_PATHS = 12;
const MAX_REDIRECTS = 12;
const TIMEOUT_MS = 8_000;

function issue(issues, severity, code, url, detail) {
  issues.push({ severity, code, url, detail });
}

export function auditTarget(value, mode) {
  if (!['preview', 'production'].includes(mode)) throw new Error('Invalid --mode');
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/')
    throw new Error('Origin must not have path, credentials, query or fragment');
  if (mode === 'production') {
    if (url.protocol !== 'https:') throw new Error('Production requires HTTPS');
  } else if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Preview mode must use loopback');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid protocol');
  return url.origin;
}

function publicPath(value) {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.length > 400 ||
    /[\\?#\x00-\x1f]/.test(value) ||
    new URL(value, 'https://audit.invalid').pathname !== value
  )
    throw new Error('Audit manifest paths must be normalized public pathnames without queries');
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    throw new Error('Audit manifest path contains invalid URL encoding');
  }
  if (
    /%(?:2f|5c|00)/i.test(value) ||
    /[\\\x00-\x1f]/.test(decoded) ||
    /^\/(?:api|admin|_next)(?:\/|$)/i.test(decoded)
  )
    throw new Error('Audit manifest cannot inspect private or internal paths');
  return value;
}

export function validateAuditManifest(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Audit manifest must be an object');
  if (input.schemaVersion !== undefined && input.schemaVersion !== 1)
    throw new Error('Unsupported audit manifest schemaVersion');
  const importantPaths = input.importantPaths ?? [];
  const redirects = input.redirects ?? [];
  if (
    !Array.isArray(importantPaths) ||
    importantPaths.length > MAX_IMPORTANT_PATHS ||
    !Array.isArray(redirects) ||
    redirects.length > MAX_REDIRECTS
  )
    throw new Error('Audit manifest exceeds bounded path or redirect limits');
  const paths = importantPaths.map(publicPath);
  if (new Set(paths).size !== paths.length) throw new Error('Duplicate importantPaths');
  const rules = redirects.map((rule) => {
    if (!rule || typeof rule !== 'object' || Array.isArray(rule))
      throw new Error('Invalid redirect rule');
    const from = publicPath(rule.from);
    const to = publicPath(rule.to);
    if (from === to || ![301, 308].includes(rule.status))
      throw new Error('Redirect rules require distinct paths and permanent HTTP status');
    return { from, to, status: rule.status };
  });
  if (new Set(rules.map((rule) => rule.from)).size !== rules.length)
    throw new Error('Duplicate redirect sources');
  return { schemaVersion: 1, importantPaths: paths, redirects: rules };
}

function structuredTypes(value, types, depth = 0) {
  if (depth > 6 || !value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) structuredTypes(item, types, depth + 1);
    return;
  }
  const declared = value['@type'];
  for (const type of Array.isArray(declared) ? declared : [declared]) {
    if (typeof type === 'string') types.add(type.split(/[\/#]/).pop());
  }
  for (const key of ['@graph', 'mainEntity', 'itemListElement'])
    if (key in value) structuredTypes(value[key], types, depth + 1);
}

function xmlLocs(xml) {
  return [...xml.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((item) =>
    item[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim(),
  );
}

function textContent(html, name) {
  return (
    html
      .match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)<\\/' + name + '>', 'i'))?.[1]
      ?.trim() ?? ''
  );
}

function attr(node, name) {
  return (
    node.match(
      new RegExp('(?:^|\\s)' + name + '\\s*=\\s*["\\x27]([^"\\x27]*)["\\x27]', 'i'),
    )?.[1] ?? ''
  );
}

function meta(html, name) {
  const nodes = html.match(/<meta\b[^>]*>/gi) ?? [];
  return nodes
    .filter((node) => attr(node, 'name').toLowerCase() === name.toLowerCase())
    .map((node) => attr(node, 'content'))
    .join(',');
}

function canonical(html) {
  const links = html.match(/<link\b[^>]*>/gi) ?? [];
  return links.find((node) => attr(node, 'rel').toLowerCase().split(/\s+/).includes('canonical'));
}

function isNoindex(html, headers) {
  return /(?:^|[,;\s])noindex(?:$|[,;\s])/i.test(
    meta(html, 'robots') + ',' + (headers?.get?.('x-robots-tag') ?? ''),
  );
}

function safePath(origin, value) {
  const target = new URL(value, origin);
  if (
    target.origin !== origin ||
    !['http:', 'https:'].includes(target.protocol) ||
    target.username ||
    target.password ||
    target.hash
  )
    return null;
  return target.href;
}

function urlForReport(url) {
  const result = new URL(url);
  result.search =
    result.searchParams.has('page') && result.searchParams.size === 1
      ? '?page=' + result.searchParams.get('page')
      : '';
  return result.href;
}

export async function runSeoAudit({
  origin,
  mode,
  maxPages = MAX_PAGES,
  maxSitemaps = MAX_SITEMAPS,
  fetchImpl = fetch,
  now = () => new Date(),
  manifest = {},
} = {}) {
  const base = auditTarget(origin, mode);
  const policy = validateAuditManifest(manifest);
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 100)
    throw new Error('Invalid maxPages');
  if (!Number.isInteger(maxSitemaps) || maxSitemaps < 1 || maxSitemaps > 100)
    throw new Error('Invalid maxSitemaps');
  if (new Set(['/', '/blog/', ...policy.importantPaths]).size > maxPages)
    throw new Error('maxPages cannot exclude configured important paths');
  const started = Date.now(),
    issues = [],
    pages = [],
    checkedSitemaps = [];
  const report = {
    schemaVersion: 1,
    mode,
    origin: base,
    startedAt: now().toISOString(),
    durationMs: 0,
    scope: 'Public read-only HTTP sampling; no Search Console, GA4, ranking or crawl budget data',
    checked: {
      robots: false,
      sitemapIndex: false,
      sitemapPartitions: checkedSitemaps,
      pages,
      expectedRedirects: [],
    },
    coverage: {
      importantPathsConfigured: policy.importantPaths.length,
      redirectRulesConfigured: policy.redirects.length,
      samplingOnly: true,
    },
    issues,
    summary: null,
  };

  async function request(url, label, allowRedirect = false) {
    if (!safePath(base, url)) {
      issue(issues, 'critical', 'OFF_ORIGIN_URL', base, label + ' references another origin');
      return null;
    }
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'manual',
        headers: { accept: 'text/html, application/xml, text/xml, text/plain' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status >= 300 && response.status < 400) {
        if (allowRedirect) return { status: response.status, headers: response.headers };
        issue(
          issues,
          'critical',
          'UNEXPECTED_REDIRECT',
          urlForReport(url),
          'HTTP ' + response.status,
        );
        return null;
      }
      if (response.status !== 200) {
        issue(
          issues,
          'critical',
          'HTTP_STATUS',
          urlForReport(url),
          'HTTP ' + response.status + ' (' + label + ')',
        );
        return null;
      }
      const length = Number(response.headers.get('content-length'));
      if (Number.isFinite(length) && length > MAX_BODY) {
        issue(issues, 'warning', 'OVERSIZED_RESPONSE', urlForReport(url), label);
        return null;
      }
      const body = await response.text();
      if (body.length > MAX_BODY) {
        issue(issues, 'warning', 'OVERSIZED_RESPONSE', urlForReport(url), label);
        return null;
      }
      return { body, status: response.status, headers: response.headers };
    } catch (error) {
      issue(
        issues,
        'critical',
        'REQUEST_FAILED',
        urlForReport(url),
        label + ': ' + (error?.name === 'TimeoutError' ? 'timeout' : 'network or transport error'),
      );
      return null;
    }
  }

  const robots = await request(base + '/robots.txt', 'robots');
  if (robots) {
    report.checked.robots = true;
    if (!/(?:^|\n)\s*user-agent:\s*\*/i.test(robots.body))
      issue(
        issues,
        'warning',
        'ROBOTS_MISSING_USER_AGENT',
        base + '/robots.txt',
        'No global user-agent rule',
      );
    const blocked = /(?:^|\n)\s*disallow:\s*\/\s*(?:\r?\n|$)/i.test(robots.body);
    if (mode === 'production' && blocked)
      issue(
        issues,
        'critical',
        'ROBOTS_DISALLOW_ALL',
        base + '/robots.txt',
        'Production blocks the whole site',
      );
    if (mode === 'preview' && !blocked)
      issue(
        issues,
        'warning',
        'PREVIEW_CRAWLABLE',
        base + '/robots.txt',
        'Preview is not disallowed',
      );
    if (mode === 'production') {
      const sitemapDirectives = [...robots.body.matchAll(/^\s*sitemap:\s*(\S+)\s*$/gim)].map(
        (match) => match[1],
      );
      if (sitemapDirectives.length === 0)
        issue(issues, 'warning', 'ROBOTS_NO_SITEMAP', base + '/robots.txt', 'No sitemap directive');
      else if (!sitemapDirectives.includes(base + '/sitemap.xml'))
        issue(
          issues,
          'critical',
          'ROBOTS_SITEMAP_MISMATCH',
          base + '/robots.txt',
          'No sitemap directive points to the canonical sitemap index on this origin',
        );
    }
  }
  const index = await request(base + '/sitemap.xml', 'sitemap index');
  const pageCandidates = [];
  const articleCandidates = new Set();
  if (index) {
    report.checked.sitemapIndex = true;
    const locs = xmlLocs(index.body);
    if (!index.body.includes('<sitemapindex') || locs.length === 0)
      issue(
        issues,
        'critical',
        'INVALID_SITEMAP_INDEX',
        base + '/sitemap.xml',
        'Expected a non-empty sitemap index',
      );
    if (locs.length > maxSitemaps)
      issue(
        issues,
        'warning',
        'SITEMAP_SAMPLE_LIMIT',
        base + '/sitemap.xml',
        locs.length + ' partitions, inspected at most ' + maxSitemaps,
      );
    const seen = new Set();
    for (const loc of locs.slice(0, maxSitemaps)) {
      if (!/^https?:\/\//i.test(loc)) {
        issue(
          issues,
          'critical',
          'SITEMAP_RELATIVE_LOCATION',
          base + '/sitemap.xml',
          'Sitemap location must be absolute',
        );
        continue;
      }
      const normalized = safePath(base, loc);
      if (!normalized || seen.has(normalized)) {
        issue(
          issues,
          'critical',
          'SITEMAP_INVALID_LOCATION',
          base + '/sitemap.xml',
          'Duplicate or off-origin location',
        );
        continue;
      }
      seen.add(normalized);
      const partition = await request(normalized, 'sitemap partition');
      if (!partition) continue;
      checkedSitemaps.push(urlForReport(normalized));
      if (!partition.body.includes('<urlset')) {
        issue(issues, 'critical', 'INVALID_URLSET', normalized, 'No XML urlset');
        continue;
      }
      const urls = xmlLocs(partition.body);
      if (!urls.length)
        issue(issues, 'warning', 'EMPTY_URLSET', normalized, 'Partition contains no URLs');
      if (new Set(urls).size !== urls.length)
        issue(issues, 'warning', 'DUPLICATE_SITEMAP_URL', normalized, 'Repeated URL entries');
      if (urls.length > 50_000)
        issue(issues, 'critical', 'SITEMAP_TOO_MANY_URLS', normalized, 'More than 50,000 entries');
      const relativeCount = urls.filter((url) => !/^https?:\/\//i.test(url)).length;
      if (relativeCount > 0)
        issue(
          issues,
          'critical',
          'SITEMAP_RELATIVE_URL',
          normalized,
          relativeCount + ' sitemap URLs are not absolute',
        );
      // At least one URL per type/partition and a second candidate for coverage.
      const sampled = urls.filter((url) => /^https?:\/\//i.test(url)).slice(0, 2);
      pageCandidates.push(...sampled);
      if (new URL(normalized).pathname.startsWith('/sitemaps/article/'))
        for (const url of sampled) articleCandidates.add(url);
    }
  }

  const uniquePages = [
    ...new Set([
      base + '/',
      base + '/blog/',
      ...policy.importantPaths.map((path) => base + path),
      ...pageCandidates,
    ]),
  ];
  for (let index = 0; index < Math.min(uniquePages.length, maxPages); index++) {
    const candidate = uniquePages[index];
    const target = safePath(base, candidate);
    if (!target) {
      issue(
        issues,
        'critical',
        'OFF_ORIGIN_PAGE',
        base + '/sitemap.xml',
        'Sitemap page leaves audited origin',
      );
      continue;
    }
    const result = await request(target, 'HTML page');
    if (!result) continue;
    const { body, headers } = result;
    const record = {
      url: urlForReport(target),
      title: Boolean(textContent(body, 'title')),
      canonical: null,
      noindex: isNoindex(body, headers),
    };
    pages.push(record);
    if (!/<html\b/i.test(body))
      issue(issues, 'critical', 'NOT_HTML', record.url, 'Response does not look like SSR HTML');
    if (!record.title) issue(issues, 'warning', 'TITLE_MISSING', record.url, 'No document title');
    if (mode === 'production' && !meta(body, 'description'))
      issue(issues, 'warning', 'DESCRIPTION_MISSING', record.url, 'No meta description');
    const jsonLd = [...body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(
      (match) => attr(match[1], 'type').toLowerCase() === 'application/ld+json',
    );
    record.jsonLdBlocks = jsonLd.length;
    const types = new Set();
    for (const block of jsonLd) {
      try {
        structuredTypes(JSON.parse(block[2]), types);
      } catch {
        issue(issues, 'warning', 'JSONLD_SYNTAX_INVALID', record.url, 'JSON-LD is not valid JSON');
      }
    }
    record.structuredDataTypes = [...types].sort();
    if (
      mode === 'production' &&
      new URL(target).pathname.startsWith('/product/') &&
      !types.has('Product')
    )
      issue(
        issues,
        'warning',
        'PRODUCT_STRUCTURED_DATA_MISSING',
        record.url,
        'No JSON-LD Product type found (syntax and type check only)',
      );
    if (
      mode === 'production' &&
      articleCandidates.has(target) &&
      !types.has('Article') &&
      !types.has('BlogPosting')
    )
      issue(
        issues,
        'warning',
        'ARTICLE_STRUCTURED_DATA_MISSING',
        record.url,
        'No JSON-LD Article or BlogPosting type found',
      );

    if (mode === 'production' && record.noindex)
      issue(
        issues,
        'critical',
        'UNEXPECTED_NOINDEX',
        record.url,
        'Indexed landing sampled as noindex',
      );
    if (mode === 'preview' && !record.noindex)
      issue(
        issues,
        'warning',
        'PREVIEW_PAGE_INDEXABLE',
        record.url,
        'Check preview robots and header controls',
      );
    // Verify the real SSR page behind the crawlable HTML pagination link.
    if (new URL(target).pathname === '/blog/' && !new URL(target).search) {
      const next = (body.match(/<a\b[^>]*>/gi) ?? []).find((node) =>
        attr(node, 'rel').toLowerCase().split(/\s+/).includes('next'),
      );
      const nextHref = next && attr(next, 'href');
      if (nextHref) {
        const nextUrl = safePath(base, nextHref);
        if (nextUrl && !uniquePages.includes(nextUrl)) uniquePages.push(nextUrl);
      }
    }
    const link = canonical(body);
    const href = link && attr(link, 'href');
    if (href) {
      try {
        const absolute = new URL(href, target);
        record.canonical = urlForReport(absolute.href);
        if (mode === 'production' && absolute.origin !== base)
          issue(
            issues,
            'critical',
            'CANONICAL_WRONG_ORIGIN',
            record.url,
            'Canonical points to another host',
          );
        const requested = new URL(target);
        if (mode === 'production' && absolute.href !== requested.href)
          issue(
            issues,
            'critical',
            requested.searchParams.has('page')
              ? 'PAGINATED_CANONICAL_NOT_SELF'
              : 'CANONICAL_NOT_SELF',
            record.url,
            'Indexable sampled URL must have a self-referential canonical',
          );
      } catch {
        issue(issues, 'critical', 'INVALID_CANONICAL', record.url, 'Unparseable canonical URL');
      }
    } else if (mode === 'production')
      issue(issues, 'warning', 'CANONICAL_MISSING', record.url, 'No canonical in HTML');
  }

  if (mode === 'production' && policy.redirects.length === 0)
    issue(
      issues,
      'warning',
      'REDIRECT_SAMPLE_NOT_CONFIGURED',
      base,
      'Add approved legacy-to-new path pairs to the audit manifest before cutover',
    );
  for (const rule of policy.redirects) {
    const source = base + rule.from;
    const record = {
      from: source,
      expectedStatus: rule.status,
      expectedTarget: base + rule.to,
      actualStatus: null,
      actualTarget: null,
      destinationOk: false,
    };
    report.checked.expectedRedirects.push(record);
    const result = await request(source, 'expected permanent redirect', true);
    if (!result) continue;
    record.actualStatus = result.status;
    if (result.status !== rule.status) {
      issue(
        issues,
        'critical',
        'REDIRECT_STATUS_MISMATCH',
        source,
        'Expected HTTP ' + rule.status + ', got ' + result.status,
      );
      continue;
    }
    const location = result.headers.get('location');
    if (!location) {
      issue(issues, 'critical', 'REDIRECT_LOCATION_MISSING', source, 'No Location header');
      continue;
    }
    let target;
    try {
      target = safePath(base, new URL(location, source).href);
    } catch {
      target = null;
    }
    if (!target) {
      issue(issues, 'critical', 'REDIRECT_TARGET_OFF_ORIGIN', source, 'Unsafe redirect target');
      continue;
    }
    record.actualTarget = urlForReport(target);
    if (target !== base + rule.to) {
      issue(
        issues,
        'critical',
        'REDIRECT_TARGET_MISMATCH',
        source,
        'Destination does not match approved cutover mapping',
      );
      continue;
    }
    record.destinationOk = Boolean(await request(target, 'redirect final destination'));
  }

  report.durationMs = Date.now() - started;
  report.summary = {
    critical: issues.filter((item) => item.severity === 'critical').length,
    warnings: issues.filter((item) => item.severity === 'warning').length,
    sitemapPartitions: checkedSitemaps.length,
    sampledPages: pages.length,
    importantPathsConfigured: policy.importantPaths.length,
    redirectsChecked: report.checked.expectedRedirects.length,
    status: issues.some((item) => item.severity === 'critical') ? 'FAIL' : 'PASS',
  };
  return report;
}

export function markdownSummary(report) {
  const rows = [
    '## SEO technical audit — ' + report.summary.status,
    '',
    '| Field | Value |',
    '|---|---|',
    '| Mode | ' + report.mode + ' |',
    '| Origin | ' + report.origin + ' |',
    '| Critical issues | ' + report.summary.critical + ' |',
    '| Warnings | ' + report.summary.warnings + ' |',
    '| Sitemap partitions sampled | ' + report.summary.sitemapPartitions + ' |',
    '| SSR pages sampled | ' + report.summary.sampledPages + ' |',
    '| Important paths configured | ' + report.summary.importantPathsConfigured + ' |',
    '| Expected redirects checked | ' + report.summary.redirectsChecked + ' |',
    '',
    'This audit does not measure rankings, traffic, clicks, impressions or Google indexing.',
  ];
  for (const item of report.issues.slice(0, 20))
    rows.push(
      '- **' +
        item.severity.toUpperCase() +
        ' ' +
        item.code +
        '** ' +
        item.url +
        ' — ' +
        item.detail,
    );
  return rows.join('\n') + '\n';
}

function option(name, fallback) {
  const index = process.argv.indexOf('--' + name);
  return index < 0 ? fallback : process.argv[index + 1];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const origin = option('origin', process.env.DARO_SEO_AUDIT_ORIGIN);
    const mode = option('mode', 'preview');
    const output = option('output', '.local/seo-audit/latest.json');
    const manifestPath = option('manifest', null);
    if (!origin) throw new Error('--origin or DARO_SEO_AUDIT_ORIGIN is required');
    const manifest = manifestPath ? JSON.parse(await readFile(resolve(manifestPath), 'utf8')) : {};
    const result = await runSeoAudit({ origin, mode, manifest });
    const dest = resolve(output);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, JSON.stringify(result, null, 2) + '\n', { mode: 0o600 });
    const summary = markdownSummary(result);
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY)
      await writeFile(process.env.GITHUB_STEP_SUMMARY, summary, { flag: 'a' });
    if (result.summary.critical > 0) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'SEO audit failed');
    process.exitCode = 2;
  }
}
