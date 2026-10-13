import pg from 'pg';

const url = new URL(process.env.DARO_DB_URL ?? 'postgres://invalid/');
if (
  process.env.DARO_ENV !== 'development' ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
)
  throw new Error('WordPress inline media audit requires a loopback development database');

const client = new pg.Client({ connectionString: process.env.DARO_DB_URL });
await client.connect();
try {
  const [{ rows: articles }, { rows: derivatives }] = await Promise.all([
    client.query(
      'select wordpress_id, public_content_html from content_article_wordpress_legacy order by wordpress_id',
    ),
    client.query(
      'select a.id, d.manifest_version, d.profile_code ' +
        'from media_asset a join media_derivative d on d.asset_id=a.id ' +
        'and d.manifest_version=a.manifest_version ' +
        "where a.created_by_service_code='wordpress-blog-migration' and a.state='ready'",
    ),
  ]);
  const active = new Set(
    derivatives.map((d) => [d.id, d.manifest_version, d.profile_code].join('/')),
  );
  const failures = [];
  const used = new Set();
  let checked = 0;
  for (const article of articles) {
    for (const match of article.public_content_html.matchAll(/<img\b[^>]*>/gi)) {
      checked++;
      const url = match[0].match(/\bsrc=["']([^"']+)["']/i)?.[1];
      const parsed = url?.match(
        /^\/__daromarket_blog_asset__\/([a-f0-9-]{36})\/(1)\/((?:jpeg|png|webp)-[0-9]{1,5})$/,
      );
      if (!parsed) {
        failures.push({ wordpressId: article.wordpress_id, code: 'MalformedImageUrl', url });
        continue;
      }
      const ref = [parsed[1], parsed[2], parsed[3]].join('/');
      used.add(ref);
      if (!active.has(ref))
        failures.push({ wordpressId: article.wordpress_id, code: 'MissingReadyDerivative', ref });
    }
  }
  const report = {
    articles: articles.length,
    totalImageTags: checked,
    uniqueReferencedDerivatives: used.size,
    availableReadyDerivatives: active.size,
    failures: failures.slice(0, 30),
    passed: articles.length === 358 && checked >= 771 && failures.length === 0,
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exitCode = 2;
} finally {
  await client.end();
}
