import { randomUUID, createHash } from 'node:crypto';
import { sql } from 'kysely';
import {
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import sharp from 'sharp';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';
import { createStorage } from '../../foundation/storage.js';
import { appendEvent, audit, value, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import {
  serviceActor,
  writeTransaction,
  type Actor,
  type Database,
  type TransactionContext,
} from '../../foundation/transaction.js';

export const mediaProfile = 'product-image-v2';
const productCanvas = { r: 247, g: 248, b: 247, alpha: 1 } as const;
const productDerivativeWidths = [320, 640, 960, 1280] as const;
const maximumBytes = 10485760;
export function detectImage(bytes: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' {
  if (bytes.length > maximumBytes || bytes.length < 12) throw new DomainError('ValidationError');
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    if (!bytes.subarray(-12).equals(Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130])))
      throw new DomainError('ValidationError');
    return 'image/png';
  }
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    if (bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new DomainError('ValidationError');
    return 'image/jpeg';
  }
  if (
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP' &&
    bytes.readUInt32LE(4) + 8 === bytes.length
  )
    return 'image/webp';
  throw new DomainError('ValidationError');
}
export async function mediaView(
  tx: TransactionContext,
  id: string,
  origin: string,
  alt = '',
): Promise<Schemas['MediaView']> {
  const asset = requiredRow(
    (
      await sql<{
        manifest_version: string;
      }>`select manifest_version from media_asset where id=${id} and state='ready'`.execute(tx)
    ).rows[0],
  );
  const rows = (
    await sql<{
      profile_code: string;
      width_px: number;
      height_px: number;
      mime_type: 'image/webp' | 'image/png' | 'image/jpeg';
    }>`select profile_code,width_px,height_px,mime_type from media_derivative where asset_id=${id} and manifest_version=${asset.manifest_version} order by width_px,profile_code`.execute(
      tx,
    )
  ).rows;
  if (!rows.length) throw new DomainError('MediaNotReady');
  return {
    assetId: id,
    manifestVersion: asset.manifest_version,
    alt,
    derivatives: rows.map((r) => ({
      profile: r.profile_code,
      url: origin + '/api/v1/media/' + id + '/' + asset.manifest_version + '/' + r.profile_code,
      width: r.width_px,
      height: r.height_px,
      mimeType: r.mime_type,
    })),
  };
}
export async function mediaViews(
  tx: TransactionContext,
  ids: string[],
  origin: string,
): Promise<Map<string, Schemas['MediaView']>> {
  const rows = ids.length
    ? (
        await sql<{
          id: string;
          manifest_version: string;
          profile_code: string;
          width_px: number;
          height_px: number;
          mime_type: 'image/webp' | 'image/png' | 'image/jpeg';
        }>`select a.id,a.manifest_version,d.profile_code,d.width_px,d.height_px,d.mime_type
    from media_asset a join media_derivative d on d.asset_id=a.id and d.manifest_version=a.manifest_version where a.id in (${sql.join(ids)}) and a.state='ready' order by a.id,d.width_px,d.profile_code`.execute(
          tx,
        )
      ).rows
    : [];
  const result = new Map<string, Schemas['MediaView']>();
  for (const r of rows) {
    let view = result.get(r.id);
    if (!view) {
      view = { assetId: r.id, manifestVersion: r.manifest_version, alt: '', derivatives: [] };
      result.set(r.id, view);
    }
    view.derivatives.push({
      profile: r.profile_code,
      url: origin + '/api/v1/media/' + r.id + '/' + r.manifest_version + '/' + r.profile_code,
      width: r.width_px,
      height: r.height_px,
      mimeType: r.mime_type,
    });
  }
  return result;
}
export async function getMedia(
  tx: TransactionContext,
  id: string,
  origin: string,
): Promise<Schemas['MediaAdmin']> {
  const row = await value<Omit<Schemas['MediaAdmin'], 'manifest'>>(
    tx,
    sql`select jsonb_build_object('id',id,'version',version::text,'state',state,'mimeType',mime_type,'sizeBytes',size_bytes,'width',width_px,'height',height_px,'failureCode',failure_code) as value from media_asset where id=${id}`,
  );
  return { ...row, manifest: row.state === 'ready' ? await mediaView(tx, id, origin) : null };
}
export async function requireReady(tx: TransactionContext, id: string): Promise<void> {
  const row = requiredRow(
    (
      await sql<{
        state: string;
        manifest_version: string | null;
      }>`select state,manifest_version from media_asset where id=${id} for update`.execute(tx)
    ).rows[0],
  );
  if (row.state !== 'ready' || !row.manifest_version)
    throw new DomainError('MediaNotReady', { assetId: id, state: row.state });
}
export async function authorizeUpload(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['UploadAuthorize'],
): Promise<Schemas['UploadAuthorization']> {
  const id = randomUUID(),
    intent = randomUUID();
  await sql`insert into media_asset(id,state,source_key,created_by,updated_by) values(${id},'upload_pending',${'quarantine/' + id + '/source'},${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  const row = (
    await sql<{
      expires_at: Date;
    }>`insert into media_upload_intent(id,asset_id,owner_principal_id,expected_size,expected_type,expires_at)
    values(${intent},${id},${actor.principalId},${input.sizeBytes},${input.contentType},now()+interval '15 minutes') returning expires_at`.execute(
      tx,
    )
  ).rows[0]!;
  await audit(tx, actor, 'media.upload.authorize', 'MediaAsset', id, ['upload_intent']);
  return {
    assetId: id,
    uploadIntentId: intent,
    uploadUrl: '/api/v1/admin/media/' + id + '/source',
    requiredHeaders: { 'Content-Type': input.contentType },
    expiresAt: row.expires_at.toISOString(),
  };
}
interface Source {
  id: string;
  source_key: string;
  source_version: string | null;
  source_sha256: Buffer | null;
  state: string;
  version: string;
  expected_size: string;
  expected_type: string;
  intent_id: string;
  owner_principal_id: string;
  expires_at: Date;
}
async function source(tx: TransactionContext, id: string): Promise<Source> {
  return requiredRow(
    (
      await sql<Source>`select a.id,a.source_key,a.source_version,a.source_sha256,a.state,a.version,i.expected_size,i.expected_type,i.id as intent_id,i.owner_principal_id,i.expires_at
    from media_asset a join media_upload_intent i on i.asset_id=a.id where a.id=${id}`.execute(tx)
    ).rows[0],
  );
}
export function mediaApplication(
  db: Database,
  config: BackendConfig['storage'],
  security: SecurityConfig,
) {
  const storage = createStorage(config);
  async function getBytes(key: string): Promise<Buffer> {
    const response = await storage.client.send(
      new GetObjectCommand({ Bucket: config.bucket, Key: key }),
    );
    if (!response.Body || !response.ContentLength || response.ContentLength > maximumBytes)
      throw new DomainError('ValidationError');
    const bytes = Buffer.from(await response.Body.transformToByteArray());
    if (bytes.length > maximumBytes) throw new DomainError('ValidationError');
    return bytes;
  }
  async function putImmutable(key: string, bytes: Buffer, type: string): Promise<string> {
    const digest = createHash('sha256').update(bytes).digest('hex');
    try {
      await storage.client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: bytes,
          ContentType: type,
          IfNoneMatch: '*',
        }),
      );
    } catch (error) {
      if (
        !error ||
        typeof error !== 'object' ||
        !('name' in error) ||
        error.name !== 'PreconditionFailed'
      )
        throw error;
      const previous = await getBytes(key);
      if (!previous.equals(bytes)) throw new DomainError('Conflict');
    }
    return digest;
  }
  return {
    close: () => storage.close(),
    upload: async (
      actor: Actor,
      id: string,
      bytes: Buffer,
      type: string,
    ): Promise<Schemas['UploadReceipt']> => {
      const lease = randomUUID();
      const row = await writeTransaction(db, async (tx) => {
        await lockAsset(tx, id);
        const row = await source(tx, id);
        if (row.owner_principal_id !== actor.principalId) throw new DomainError('PermissionDenied');
        if (row.state !== 'upload_pending' || row.expires_at < new Date())
          throw new DomainError('InvalidStateTransition');
        if (
          Number(row.expected_size) !== bytes.length ||
          row.expected_type !== type ||
          detectImage(bytes) !== type
        )
          throw new DomainError('ValidationError');
        const acquired =
          await sql`update media_upload_intent set write_lease_token=${lease},write_leased_until=now()+interval '60 seconds' where id=${row.intent_id} and (write_leased_until is null or write_leased_until<=now()) returning id`.execute(
            tx,
          );
        if (!acquired.rows.length) throw new DomainError('RequestInProgress');
        return row;
      });
      try {
        const digest = await putImmutable(row.source_key, bytes, type);
        return { sourceVersion: digest, sha256: digest };
      } finally {
        await sql`update media_upload_intent set write_lease_token=null,write_leased_until=null where id=${row.intent_id} and write_lease_token=${lease}`.execute(
          db,
        );
      }
    },
    finalize: async (
      actor: Actor,
      id: string,
      input: Schemas['UploadFinalize'],
      commit?: (
        work: (tx: TransactionContext) => Promise<Schemas['Pending']>,
      ) => Promise<Schemas['Pending']>,
    ): Promise<Schemas['Pending']> => {
      const before = await writeTransaction(db, (tx) => source(tx, id));
      if (
        before.owner_principal_id !== actor.principalId ||
        before.intent_id !== input.uploadIntentId
      )
        throw new DomainError('PermissionDenied');
      const bytes = await getBytes(before.source_key);
      const digest = createHash('sha256').update(bytes).digest('hex');
      if (
        digest !== input.sha256 ||
        digest !== input.sourceVersion ||
        bytes.length !== Number(before.expected_size) ||
        detectImage(bytes) !== before.expected_type
      )
        throw new DomainError('ValidationError');
      return (commit ?? ((work) => writeTransaction(db, work)))(async (tx) => {
        requiredRow(
          (
            await sql<{ id: string }>`select id from media_asset where id=${id} for update`.execute(
              tx,
            )
          ).rows[0],
        );
        const row = await source(tx, id);
        if (row.state === 'upload_pending') {
          if (row.expires_at < new Date()) throw new DomainError('InvalidStateTransition');
          const version = (BigInt(row.version) + 1n).toString();
          await sql`update media_asset set state='quarantined',source_version=${digest},source_sha256=${Buffer.from(digest, 'hex')},mime_type=${row.expected_type},size_bytes=${bytes.length},version=${version},updated_at=now(),updated_by=${actor.principalId} where id=${id}`.execute(
            tx,
          );
          await sql`update media_upload_intent set finalized_at=now() where id=${row.intent_id}`.execute(
            tx,
          );
          await sql`insert into media_processing_attempt(id,asset_id,source_version,profile_version,state,attempts) values(${randomUUID()},${id},${digest},${mediaProfile},'pending',0)`.execute(
            tx,
          );
          await appendEvent(tx, actor, 'media.processing.requested.v1', 'MediaAsset', id, version, {
            assetId: id,
            assetVersion: version,
            pinnedSourceVersion: digest,
            profileVersion: mediaProfile,
          });
          await audit(tx, actor, 'media.finalize', 'MediaAsset', id, ['pinned_source', 'state']);
        } else if (
          !['quarantined', 'processing', 'ready'].includes(row.state) ||
          row.source_version !== digest
        )
          throw new DomainError('InvalidStateTransition');
        return {
          operationId: actor.operationId,
          resourceId: id,
          state: 'quarantined',
          statusUrl: '/api/v1/admin/media/' + id,
        };
      });
    },
    processImage: async (id: string, sourceVersion: string, leaseToken: string) => {
      const row = await writeTransaction(db, async (tx) => {
        const row = await source(tx, id);
        if (
          row.source_version !== sourceVersion ||
          !['quarantined', 'processing', 'failed'].includes(row.state)
        )
          throw new DomainError('InvalidStateTransition');
        await sql`update media_asset set state='processing',failure_code=null where id=${id} and state in ('quarantined','processing','failed')`.execute(
          tx,
        );
        await sql`update media_processing_attempt set state='leased',lease_token=${leaseToken},leased_until=now()+interval '60 seconds',attempts=attempts+1 where asset_id=${id} and source_version=${sourceVersion}`.execute(
          tx,
        );
        return row;
      });
      const bytes = await getBytes(row.source_key);
      if (
        createHash('sha256').update(bytes).digest('hex') !== sourceVersion ||
        detectImage(bytes) !== row.expected_type
      )
        throw new DomainError('ValidationError');
      const image = sharp(bytes, {
        limitInputPixels: 40000000,
        failOn: 'warning',
        animated: false,
      });
      const meta = await image.metadata().catch(() => {
        throw new DomainError('ValidationError');
      });
      if (
        !meta.width ||
        !meta.height ||
        meta.width > 10000 ||
        meta.height > 10000 ||
        (meta.pages ?? 1) > 1 ||
        meta.width * meta.height > 40000000
      )
        throw new DomainError('ValidationError');
      const trimmed = await sharp(bytes, {
        limitInputPixels: 40000000,
        failOn: 'warning',
        animated: false,
      })
        .rotate()
        .trim({ threshold: 14 })
        .ensureAlpha()
        .png()
        .timeout({ seconds: 10 })
        .toBuffer({ resolveWithObject: true })
        .catch(() => {
          throw new DomainError('ValidationError');
        });
      if (!trimmed.info.width || !trimmed.info.height) throw new DomainError('ValidationError');

      const visualAspect = trimmed.info.width / trimmed.info.height;
      const occupancy = visualAspect <= 0.55 ? 0.78 : visualAspect >= 1.45 ? 0.8 : 0.76;
      const outputs: Array<{
        profile: string;
        key: string;
        version: string;
        bytes: number;
        width: number;
        height: number;
        mime: string;
      }> = [];

      for (const width of productDerivativeWidths) {
        const inner = Math.max(1, Math.round(width * occupancy));
        const remaining = width - inner;
        const leading = Math.floor(remaining / 2);
        const trailing = remaining - leading;
        for (const format of [
          'webp',
          row.expected_type === 'image/jpeg' ? 'jpeg' : 'png',
        ] as const) {
          const result = await sharp(trimmed.data, {
            limitInputPixels: 40000000,
            failOn: 'warning',
            animated: false,
          })
            .resize({
              width: inner,
              height: inner,
              fit: 'contain',
              background: { ...productCanvas, alpha: 0 },
            })
            .extend({
              top: leading,
              bottom: trailing,
              left: leading,
              right: trailing,
              background: productCanvas,
            })
            .flatten({ background: productCanvas })
            .toFormat(format)
            .timeout({ seconds: 10 })
            .toBuffer({ resolveWithObject: true })
            .catch(() => {
              throw new DomainError('ValidationError');
            });
          const profile = format + '-' + width;
          const key =
            'derivatives/' + id + '/' + sourceVersion + '/' + mediaProfile + '/' + profile;
          await sql`insert into media_staged_object(object_key,asset_id,source_version) values(${key},${id},${sourceVersion}) on conflict(object_key) do nothing`.execute(
            db,
          );
          const version = await putImmutable(key, result.data, 'image/' + format);
          outputs.push({
            profile,
            key,
            version,
            bytes: result.data.length,
            width: result.info.width,
            height: result.info.height,
            mime: 'image/' + format,
          });
        }
      }
      return { width: meta.width, height: meta.height, outputs };
    },
    reprocessReady: async (actor: Actor, id: string) => {
      const current = await writeTransaction(db, async (tx) =>
        requiredRow(
          (
            await sql<{
              source_key: string;
              source_version: string;
              expected_type: string;
              manifest_version: string;
              version: string;
            }>`select a.source_key,a.source_version,i.expected_type,a.manifest_version,a.version
              from media_asset a
              join media_upload_intent i on i.asset_id=a.id
              where a.id=${id} and a.state='ready' and a.source_version is not null
                and a.manifest_version is not null
              for update of a`.execute(tx)
          ).rows[0],
        ),
      );
      const bytes = await getBytes(current.source_key);
      if (
        createHash('sha256').update(bytes).digest('hex') !== current.source_version ||
        detectImage(bytes) !== current.expected_type
      )
        throw new DomainError('ValidationError');

      const image = sharp(bytes, {
        limitInputPixels: 40000000,
        failOn: 'warning',
        animated: false,
      });
      const meta = await image.metadata().catch(() => {
        throw new DomainError('ValidationError');
      });
      if (
        !meta.width ||
        !meta.height ||
        meta.width > 10000 ||
        meta.height > 10000 ||
        (meta.pages ?? 1) > 1 ||
        meta.width * meta.height > 40000000
      )
        throw new DomainError('ValidationError');

      const trimmed = await sharp(bytes, {
        limitInputPixels: 40000000,
        failOn: 'warning',
        animated: false,
      })
        .rotate()
        .trim({ threshold: 14 })
        .ensureAlpha()
        .png()
        .timeout({ seconds: 10 })
        .toBuffer({ resolveWithObject: true })
        .catch(() => {
          throw new DomainError('ValidationError');
        });
      const visualAspect = trimmed.info.width / trimmed.info.height;
      const occupancy = visualAspect <= 0.55 ? 0.78 : visualAspect >= 1.45 ? 0.8 : 0.76;
      const outputs: Array<{
        profile: string;
        key: string;
        version: string;
        bytes: number;
        width: number;
        height: number;
        mime: string;
      }> = [];
      for (const width of productDerivativeWidths) {
        const inner = Math.max(1, Math.round(width * occupancy));
        const remaining = width - inner;
        const leading = Math.floor(remaining / 2);
        const trailing = remaining - leading;
        for (const format of [
          'webp',
          current.expected_type === 'image/jpeg' ? 'jpeg' : 'png',
        ] as const) {
          const result = await sharp(trimmed.data, {
            limitInputPixels: 40000000,
            failOn: 'warning',
            animated: false,
          })
            .resize({
              width: inner,
              height: inner,
              fit: 'contain',
              background: { ...productCanvas, alpha: 0 },
            })
            .extend({
              top: leading,
              bottom: trailing,
              left: leading,
              right: trailing,
              background: productCanvas,
            })
            .flatten({ background: productCanvas })
            .toFormat(format)
            .timeout({ seconds: 10 })
            .toBuffer({ resolveWithObject: true })
            .catch(() => {
              throw new DomainError('ValidationError');
            });
          const profile = format + '-' + width;
          const key =
            'derivatives/' + id + '/' + current.source_version + '/' + mediaProfile + '/' + profile;
          await sql`insert into media_staged_object(object_key,asset_id,source_version)
            values(${key},${id},${current.source_version})
            on conflict(object_key) do nothing`.execute(db);
          const version = await putImmutable(key, result.data, 'image/' + format);
          outputs.push({
            profile,
            key,
            version,
            bytes: result.data.length,
            width: result.info.width,
            height: result.info.height,
            mime: 'image/' + format,
          });
        }
      }

      return writeTransaction(db, async (tx) => {
        const locked = requiredRow(
          (
            await sql<{ source_version: string; manifest_version: string; version: string }>`
              select source_version,manifest_version,version
              from media_asset where id=${id} and state='ready' for update
            `.execute(tx)
          ).rows[0],
        );
        if (locked.source_version !== current.source_version)
          throw new DomainError('InvalidStateTransition');
        const manifest = (BigInt(locked.manifest_version) + 1n).toString();
        for (const output of outputs)
          await sql`insert into media_derivative(id,asset_id,manifest_version,profile_code,object_key,object_version,sha256,width_px,height_px,size_bytes,mime_type)
            values(${randomUUID()},${id},${manifest},${output.profile},${output.key},${output.version},${Buffer.from(output.version, 'hex')},${output.width},${output.height},${output.bytes},${output.mime})`.execute(
            tx,
          );
        const version = (BigInt(locked.version) + 1n).toString();
        await sql`update media_asset
          set manifest_version=${manifest},width_px=${meta.width},height_px=${meta.height},
            version=${version},updated_at=now(),updated_by=${actor.principalId},
            updated_by_service_code=${actor.serviceCode}
          where id=${id}`.execute(tx);
        await audit(tx, actor, 'media.reprocess', 'MediaAsset', id, ['manifest_version']);
        await appendEvent(tx, actor, 'media.processed.v1', 'MediaAsset', id, version, {
          assetId: id,
          assetVersion: version,
          manifestVersion: manifest,
        });
        return { assetId: id, manifestVersion: manifest };
      });
    },
    install: async (
      tx: TransactionContext,
      actor: Actor,
      id: string,
      sourceVersion: string,
      leaseToken: string,
      result: {
        width: number;
        height: number;
        outputs: Array<{
          profile: string;
          key: string;
          version: string;
          bytes: number;
          width: number;
          height: number;
          mime: string;
        }>;
      },
    ) => {
      const current = requiredRow(
        (
          await sql<{
            state: string;
            source_version: string;
            version: string;
          }>`select state,source_version,version from media_asset where id=${id} for update`.execute(
            tx,
          )
        ).rows[0],
      );
      if (current.state !== 'processing' || current.source_version !== sourceVersion)
        throw new DomainError('InvalidStateTransition');
      const attempt = (
        await sql<{
          id: string;
        }>`select id from media_processing_attempt where asset_id=${id} and source_version=${sourceVersion} and lease_token=${leaseToken} and leased_until>now() for update`.execute(
          tx,
        )
      ).rows[0];
      if (!attempt) throw new DomainError('Conflict');
      const manifest = '1';
      for (const output of result.outputs)
        await sql`insert into media_derivative(id,asset_id,manifest_version,profile_code,object_key,object_version,sha256,width_px,height_px,size_bytes,mime_type)
        values(${randomUUID()},${id},${manifest},${output.profile},${output.key},${output.version},${Buffer.from(output.version, 'hex')},${output.width},${output.height},${output.bytes},${output.mime})`.execute(
          tx,
        );
      const version = (BigInt(current.version) + 1n).toString();
      await sql`update media_asset set state='ready',manifest_version=${manifest},width_px=${result.width},height_px=${result.height},version=${version},updated_at=now(),updated_by=null,updated_by_service_code='media.processor' where id=${id}`.execute(
        tx,
      );
      await sql`update media_processing_attempt set state='succeeded',lease_token=null,leased_until=null,updated_at=now() where id=${attempt.id}`.execute(
        tx,
      );
      await appendEvent(tx, actor, 'media.processed.v1', 'MediaAsset', id, version, {
        assetId: id,
        assetVersion: version,
        manifestVersion: manifest,
      });
    },
    derivative: async (id: string, manifest: string, profile: string) => {
      const row = await writeTransaction(db, async (tx) =>
        requiredRow(
          (
            await sql<{
              object_key: string;
              mime_type: string;
            }>`select d.object_key,d.mime_type from media_derivative d join media_asset a on a.id=d.asset_id
        where d.asset_id=${id} and d.manifest_version=${manifest} and d.profile_code=${profile} and a.state='ready' and a.manifest_version=d.manifest_version`.execute(
              tx,
            )
          ).rows[0],
        ),
      );
      return { bytes: await getBytes(row.object_key), mimeType: row.mime_type };
    },
    cleanup: async (id: string, claim: string) => {
      const keys = await writeTransaction(db, async (tx) => {
        requiredRow(
          (
            await sql<{
              id: string;
            }>`select id from media_asset where id=${id} and state='retiring' and retire_claim=${claim}`.execute(
              tx,
            )
          ).rows[0],
        );
        return (
          await sql<{
            key: string;
          }>`select source_key as key from media_asset where id=${id} union select object_key as key from media_derivative where asset_id=${id} union select object_key as key from media_staged_object where asset_id=${id}`.execute(
            tx,
          )
        ).rows;
      });
      for (const item of keys) {
        await storage.client.send(
          new DeleteObjectCommand({ Bucket: config.bucket, Key: item.key }),
        );
        try {
          await storage.client.send(
            new HeadObjectCommand({ Bucket: config.bucket, Key: item.key }),
          );
          throw new DomainError('Conflict');
        } catch (error) {
          if (
            !error ||
            typeof error !== 'object' ||
            !('name' in error) ||
            !['NotFound', 'NoSuchKey'].includes(String(error.name))
          )
            throw error;
        }
      }
    },
    security,
  };
}
export async function retireMedia(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['Pending']> {
  const row = requiredRow(
    (
      await sql<{
        state: string;
        version: string;
        manifest_version: string | null;
      }>`select state,version,manifest_version from media_asset where id=${id} for update`.execute(
        tx,
      )
    ).rows[0],
  );
  requireVersion(row.version, expected);
  if (!['ready', 'failed', 'upload_pending'].includes(row.state))
    throw new DomainError('InvalidStateTransition');
  const busy =
    await sql`select id from media_upload_intent where asset_id=${id} and write_leased_until>now() union all select id from media_processing_attempt where asset_id=${id} and leased_until>now()`.execute(
      tx,
    );
  if (busy.rows.length) throw new DomainError('RequestInProgress');
  const holds = (
    await sql<{
      n: string;
    }>`select count(*)::text as n from media_retention_hold where asset_id=${id}`.execute(tx)
  ).rows[0]!;
  if (holds.n !== '0') throw new DomainError('Conflict', { reasonCode: 'ActiveReferences' });
  const claim = randomUUID(),
    version = (BigInt(row.version) + 1n).toString();
  await sql`update media_asset set state='retiring',retire_claim=${claim},version=${version},updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode} where id=${id}`.execute(
    tx,
  );
  await sql`insert into media_cleanup_intent(id,asset_id,retirement_claim,manifest_version,state) values(${randomUUID()},${id},${claim},${row.manifest_version},'pending')`.execute(
    tx,
  );
  await audit(tx, actor, 'media.retire', 'MediaAsset', id, ['state'], reason);
  await appendEvent(tx, actor, 'media.cleanup.requested.v1', 'MediaAsset', id, version, {
    assetId: id,
    assetVersion: version,
    retirementClaim: claim,
  });
  return {
    operationId: actor.operationId,
    resourceId: id,
    state: 'retiring',
    statusUrl: '/api/v1/admin/media/' + id,
  };
}
export async function lockAsset(tx: TransactionContext, id: string): Promise<void> {
  requiredRow(
    (await sql<{ id: string }>`select id from media_asset where id=${id} for update`.execute(tx))
      .rows[0],
  );
}
export async function renewMediaLease(
  tx: TransactionContext,
  assetId: string,
  token: string,
): Promise<void> {
  await sql`update media_processing_attempt set leased_until=now()+interval '60 seconds' where asset_id=${assetId} and lease_token=${token} and leased_until>now()`.execute(
    tx,
  );
}
export async function sweepExpiredUploads(db: Database): Promise<void> {
  await writeTransaction(db, async (tx) => {
    const rows = (
      await sql<{
        id: string;
        version: string;
      }>`select a.id,a.version from media_asset a join media_upload_intent i on i.asset_id=a.id
      where a.state='upload_pending' and i.expires_at<now()-interval '60 seconds' and (i.write_leased_until is null or i.write_leased_until<=now()) order by i.expires_at,a.id for update of a skip locked limit 20`.execute(
        tx,
      )
    ).rows;
    for (const row of rows)
      await retireMedia(
        tx,
        serviceActor('media.orphan-sweeper'),
        row.id,
        row.version,
        'Expired unfinalized upload',
      );
  });
}
export async function mediaFailed(tx: TransactionContext, id: string, code: string): Promise<void> {
  const rows = await sql<{
    version: string;
  }>`update media_asset set state='failed',failure_code=${code},version=version+1,updated_at=now(),updated_by=null,updated_by_service_code='media.processor'
    where id=${id} and state in ('processing','quarantined') returning version`.execute(tx);
  if (rows.rows[0])
    await appendEvent(
      tx,
      serviceActor('media.processor'),
      'media.failed.v1',
      'MediaAsset',
      id,
      rows.rows[0].version,
      { assetId: id, assetVersion: rows.rows[0].version, safeFailureCode: code },
    );
}
