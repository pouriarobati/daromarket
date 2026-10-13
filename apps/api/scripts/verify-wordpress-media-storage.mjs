import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { S3Client, HeadObjectCommand } from '@aws-sdk/client-s3';

const dbUrl = new URL(process.env.DARO_DB_URL ?? 'postgres://invalid/');
const objectUrl = new URL(process.env.DARO_S3_ENDPOINT ?? 'http://invalid/');
const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
if (
  process.env.DARO_ENV !== 'development' ||
  !loopback.has(dbUrl.hostname) ||
  !loopback.has(objectUrl.hostname) ||
  objectUrl.protocol !== 'http:'
)
  throw Error('Safety: only development DB and local S3 object storage are permitted');
const db = new pg.Client({ connectionString: process.env.DARO_DB_URL });
const s3 = new S3Client({
  region: process.env.DARO_S3_REGION,
  endpoint: process.env.DARO_S3_ENDPOINT,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.DARO_S3_ACCESS_KEY,
    secretAccessKey: process.env.DARO_S3_SECRET_KEY,
  },
});
const bucket = process.env.DARO_S3_BUCKET;
if (!bucket) throw Error('Missing local bucket');
const results = {
  checkedAt: new Date().toISOString(),
  localDbHost: dbUrl.hostname,
  localS3Host: objectUrl.hostname,
  assets: 0,
  checks: 0,
  missing: [],
  sizeMismatch: [],
  sourceChecks: 0,
  derivativeChecks: 0,
};
try {
  await db.connect();
  const { rows } = await db.query(`
   select a.id,a.source_key,a.size_bytes source_size,d.object_key,d.size_bytes derivative_size
   from media_asset a
   join media_derivative d on d.asset_id=a.id and d.manifest_version=a.manifest_version
   where a.created_by_service_code='wordpress-blog-migration'
 `);
  results.assets = rows.length;
  if (results.assets !== 3681)
    throw Error('Expected 3681 WordPress media assets, found ' + results.assets);
  const items = rows.flatMap((row) => [
    { kind: 'source', id: row.id, key: row.source_key, expected: Number(row.source_size) },
    { kind: 'derivative', id: row.id, key: row.object_key, expected: Number(row.derivative_size) },
  ]);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const item = items[cursor++];
      try {
        const response = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: item.key }));
        if (Number(response.ContentLength) !== item.expected)
          results.sizeMismatch.push({
            id: item.id,
            kind: item.kind,
            expected: item.expected,
            actual: Number(response.ContentLength),
          });
        if (item.kind === 'source') results.sourceChecks++;
        else results.derivativeChecks++;
      } catch (error) {
        results.missing.push({ id: item.id, kind: item.kind, error: error.name || String(error) });
      }
      results.checks++;
      if (results.checks % 1000 === 0)
        console.log('Verified local objects: ' + results.checks + '/' + items.length);
    }
  }
  await Promise.all(Array.from({ length: 16 }, worker));
  results.ok =
    results.checks === 7362 && results.missing.length === 0 && results.sizeMismatch.length === 0;
  const output = path.resolve(
    '.local/migration/wordpress-blog/2026-10-11/storage-head-verification.json',
  );
  await fs.writeFile(output, JSON.stringify(results, null, 2) + '\n');
  console.log(
    JSON.stringify(
      {
        ...results,
        missing: results.missing.slice(0, 12),
        sizeMismatch: results.sizeMismatch.slice(0, 12),
        report: output,
      },
      null,
      2,
    ),
  );
  if (!results.ok) process.exitCode = 2;
} finally {
  await db.end();
  s3.destroy();
}
