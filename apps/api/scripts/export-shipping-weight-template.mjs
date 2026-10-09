import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import pg from 'pg';

if (!process.env.DARO_DB_URL) throw new Error('Missing DARO_DB_URL');
const filename = resolve(process.argv[2] ?? '.local/shipping-weight-template.csv');
const escape = (v) =>
  '"' +
  String(v ?? '')
    .replaceAll('"', '""')
    .replace(/[\r\n]+/g, ' ') +
  '"';
const client = new pg.Client({ connectionString: process.env.DARO_DB_URL });
try {
  await client.connect();
  const rows = (
    await client.query(`
 select s.id::text sku_id,s.code sku_code,p.title product_title,
   '' verified_weight_g,'' evidence_source
 from sku s join product p on p.id=s.product_id
 where s.status='enabled' and s.weight_g is null
 order by p.title,s.code
 `)
  ).rows;
  const headers = ['sku_id', 'sku_code', 'product_title', 'verified_weight_g', 'evidence_source'];
  const content =
    '\uFEFF' +
    headers.map(escape).join(',') +
    '\r\n' +
    rows.map((r) => headers.map((h) => escape(r[h])).join(',')).join('\r\n') +
    '\r\n';
  await mkdir(dirname(filename), { recursive: true });
  await writeFile(filename, content, 'utf8');
  console.log(JSON.stringify({ missingWeights: rows.length, output: filename }));
} finally {
  await client.end().catch(() => {});
}
