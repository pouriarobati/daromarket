export const SITEMAP_PARTITION_SIZE = 10000;
export const SITEMAP_KINDS = ['product', 'category', 'brand', 'article'] as const;
export type SitemapKind = (typeof SITEMAP_KINDS)[number];

export function isSitemapKind(value: string): value is SitemapKind {
  return (SITEMAP_KINDS as readonly string[]).includes(value);
}

export function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function absolute(publicOrigin: string, path: string): string {
  return publicOrigin + path;
}

export function sitemapIndexXml(publicOrigin: string, counts: Record<SitemapKind, number>): string {
  const locations: string[] = [];
  for (const kind of SITEMAP_KINDS) {
    const partitions = Math.ceil(counts[kind] / SITEMAP_PARTITION_SIZE);
    for (let page = 1; page <= partitions; page += 1)
      locations.push(
        `  <sitemap><loc>${xmlEscape(
          absolute(publicOrigin, `/sitemaps/${kind}/${page}/`),
        )}</loc></sitemap>`,
      );
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...locations,
    '</sitemapindex>',
    '',
  ].join('\n');
}

export function sitemapUrlSetXml(publicOrigin: string, paths: string[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((path) => `  <url><loc>${xmlEscape(absolute(publicOrigin, path))}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
}

export function robotsText(publicOrigin: string): string {
  return ['User-agent: *', 'Allow: /', `Sitemap: ${publicOrigin}/sitemap.xml`, ''].join('\n');
}
