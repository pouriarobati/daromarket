// Explicit, additive local backfill: new immutable wide profiles only. No taxonomy,
// banner content, old bytes, manifests, providers or production data are replaced.
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { localEnvironment, assertRuntime } from '../foundation/process.mjs';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { createStorage } from '../../apps/api/dist/foundation/storage.js';
const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const sharp = require('sharp');
const { GetObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
assertRuntime();
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const ids = args.filter((arg) => arg !== '--apply');
if (!ids.length || ids.length > 20 || ids.some((id) => !/^[0-9a-f-]{36}$/.test(id)))
  throw new Error('Pass 1–20 explicit banner asset UUIDs, optionally --apply');
const backend = loadBackendConfig(await localEnvironment('api'));
const dbUrl = new URL(backend.database.url);
if (
  backend.environment !== 'development' ||
  dbUrl.pathname !== '/daromarket' ||
  !['localhost', '127.0.0.1'].includes(dbUrl.hostname) ||
  !['localhost', '127.0.0.1'].includes(new URL(backend.storage.endpoint).hostname)
)
  throw new Error('Only the loopback Daromarket development database/storage is allowed');
const database = createDatabase(backend.database, () => {});
const storage = createStorage(backend.storage);
const receipt = [];
try {
  for (const id of ids) {
    const connection = await database.pool.connect();
    try {
      await connection.query(apply ? 'begin' : 'begin read only');
      const row = (
        await connection.query(
          `select a.id,a.source_key,a.source_version,a.manifest_version,a.width_px
        from media_asset a where a.id=$1 and a.state='ready'
        and exists(select 1 from merchandising_banner b where b.media_asset_id=a.id and b.status='active')
        and exists(select 1 from media_derivative d where d.asset_id=a.id and d.manifest_version=a.manifest_version and d.profile_code like 'home-wide-%')
        ${apply ? 'for update' : ''}`,
          [id],
        )
      ).rows[0];
      if (!row)
        throw new Error('Asset must be a ready active banner with an existing wide manifest');
      const widths = [
        ...new Set([1920, 2560].map((width) => Math.min(width, row.width_px))),
      ].filter((width) => width > 1280);
      const existing = new Set(
        (
          await connection.query(
            'select profile_code from media_derivative where asset_id=$1 and manifest_version=$2',
            [id, row.manifest_version],
          )
        ).rows.map((r) => r.profile_code),
      );
      const missing = widths
        .flatMap((width) =>
          ['webp', 'jpeg'].map((format) => ({
            width,
            format,
            profile: `home-wide-${format}-${width}`,
          })),
        )
        .filter((item) => !existing.has(item.profile));
      if (!apply || !missing.length) {
        receipt.push({ id, apply, profiles: missing.map((item) => item.profile) });
        await connection.query('rollback');
        continue;
      }
      const source = await storage.client.send(
        new GetObjectCommand({ Bucket: backend.storage.bucket, Key: row.source_key }),
      );
      const bytes = Buffer.from(await source.Body.transformToByteArray());
      if (
        bytes.length > 10485760 ||
        createHash('sha256').update(bytes).digest('hex') !== row.source_version
      )
        throw new Error('Source size/hash mismatch');
      for (const { width, format, profile } of missing) {
        const result = await sharp(bytes, {
          limitInputPixels: 40000000,
          failOn: 'warning',
          animated: false,
        })
          .rotate()
          .resize({ width, withoutEnlargement: true })
          .toFormat(format, { quality: 89 })
          .timeout({ seconds: 10 })
          .toBuffer({ resolveWithObject: true });
        const digest = createHash('sha256').update(result.data).digest('hex');
        const key = `derivatives/${id}/${row.source_version}/home-banner-hd-v1/${digest}/${profile}`;
        // Content-addressed new keys make a retry after SQL rollback safe; old
        // immutable URLs are never overwritten. Metadata insertion is atomic.
        await storage.client.send(
          new PutObjectCommand({
            Bucket: backend.storage.bucket,
            Key: key,
            Body: result.data,
            ContentType: 'image/' + format,
          }),
        );
        await connection.query(
          `insert into media_derivative(id,asset_id,manifest_version,profile_code,object_key,object_version,sha256,width_px,height_px,size_bytes,mime_type)
          values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            randomUUID(),
            id,
            row.manifest_version,
            profile,
            key,
            digest,
            Buffer.from(digest, 'hex'),
            result.info.width,
            result.info.height,
            result.data.length,
            'image/' + format,
          ],
        );
        receipt.push({
          id,
          profile,
          width: result.info.width,
          height: result.info.height,
          bytes: result.data.length,
        });
      }
      await connection.query('commit');
    } catch (error) {
      await connection.query('rollback');
      throw error;
    } finally {
      connection.release();
    }
  }
  console.log(JSON.stringify({ apply, receipt }, null, 2));
} finally {
  storage.close();
  await database.close();
}
