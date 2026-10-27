// Isolated executable regression: eight banner aspect ratios through real S3/Sharp/outbox.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { localEnvironment } from '../foundation/process.mjs';
import { loadBackendConfig, assertTestDatabase } from '../../apps/api/dist/config/environment.js';
import { loadSecurityConfig } from '../../apps/api/dist/config/security.js';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { createLogger } from '../../apps/api/dist/foundation/logging.js';
import { provisionReferences } from '../../apps/api/dist/workflows/provision.js';
import { provisionStaff, disableStaff } from '../../apps/api/dist/modules/identity/application.js';
import { totp } from '../../apps/api/dist/modules/identity/crypto.js';
import {
  mediaApplication,
  authorizeUpload,
  getMedia,
  retireMedia,
} from '../../apps/api/dist/modules/media/application.js';
import { createQueueRuntime } from '../../apps/api/dist/foundation/jobs.js';
import { startOutbox } from '../../apps/api/dist/foundation/outbox.js';
import { writeTransaction, readTransaction } from '../../apps/api/dist/foundation/transaction.js';

const requireApi = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const sharp = requireApi('sharp');
const env = await localEnvironment('test');
const config = loadBackendConfig(env);
assertTestDatabase(config.database, config.environment);
const security = loadSecurityConfig(env);
const logger = createLogger(config, 'tooling', () => {});
const database = createDatabase(config.database, logger);
const db = database.db;
const ratios = [
  ['1:1', 800, 800],
  ['4:3', 1200, 900],
  ['16:9', 1280, 720],
  ['2:1', 1200, 600],
  ['21:9', 1680, 720],
  ['3:1', 1500, 500],
  ['4:1', 1600, 400],
  ['5:1', 1500, 300],
];
let boss;
let worker;
let media;
let principal;
let actor;
const created = [];
try {
  await provisionReferences(db, security.publicOrigin);
  const seed = randomBytes(20);
  principal = await provisionStaff(db, security, {
    identifier: 'banner-ratio-qa-' + randomUUID().slice(0, 8),
    displayName: 'Isolated banner media ratio QA',
    password: randomBytes(24).toString('base64url'),
    totpSeed: seed,
    enrollmentCode: totp(seed, BigInt(Math.floor(Date.now() / 30000))),
    roles: [],
    additionalCapabilities: ['media.upload', 'media.manage'],
    grantScope: [],
    reason: 'Isolated media regression',
  });
  actor = {
    principalId: principal,
    serviceCode: null,
    operationId: randomUUID(),
    requestId: randomUUID(),
  };
  media = mediaApplication(db, config.storage, security);
  boss = createQueueRuntime(config.database, logger);
  await boss.start();
  worker = await startOutbox(db, boss, media, logger);

  for (const [ratio, width, height] of [...ratios, ['product-control', 1200, 600]]) {
    const isBanner = ratio !== 'product-control';
    const svg =
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#dfe9ec"/>
      <rect x="0" y="0" width="7%" height="100%" fill="#eb5346"/>
      <rect x="93%" y="0" width="7%" height="100%" fill="#376ee2"/>
      <rect x="0" y="0" width="100%" height="12%" fill="#f5cd41"/>
      <rect x="0" y="88%" width="100%" height="12%" fill="#2faf78"/>
      <text x="50%" y="56%" font-family="Arial" font-size="64" text-anchor="middle" fill="#142a39">${ratio}</text>
    </svg>`);
    const bytes = await sharp(svg).png().toBuffer();
    const intent = await writeTransaction(db, (tx) =>
      authorizeUpload(tx, actor, {
        filename: 'banner-qa-' + ratio.replace(':', '-') + '.png',
        contentType: 'image/png',
        sizeBytes: bytes.length,
        ...(isBanner ? { purpose: 'banner' } : {}),
      }),
    );
    created.push(intent.assetId);
    const receipt = await media.upload(actor, intent.assetId, bytes, 'image/png');
    await media.finalize(actor, intent.assetId, {
      uploadIntentId: intent.uploadIntentId,
      ...receipt,
    });
    let item;
    const deadline = Date.now() + 45000;
    do {
      item = await readTransaction(db, (tx) => getMedia(tx, intent.assetId, security.publicOrigin));
      if (item.state === 'ready' || item.state === 'failed') break;
      await delay(350);
    } while (Date.now() < deadline);
    assert.equal(item?.state, 'ready', 'Media must process successfully for ' + ratio);
    assert.ok(item.manifest, 'Media must have a public manifest');
    const wide = item.manifest.derivatives.filter((x) => x.profile.startsWith('home-wide-'));
    const square = item.manifest.derivatives.filter((x) => !x.profile.startsWith('home-wide-'));
    if (isBanner) {
      assert.ok(wide.length >= 2, ratio + ' needs real wide derivatives');
      assert.equal(square.length, 0, 'Banner does not waste product-only square formats');
      for (const variant of wide) {
        assert.ok(
          Math.abs(variant.width / variant.height - width / height) < 0.015,
          ratio + ' output ratio changed',
        );
        assert.ok(variant.width <= width, ratio + ' output upscaled');
      }
    } else {
      assert.equal(wide.length, 0, 'Product upload should stay on square profile');
      assert.ok(square.length >= 2);
      assert.ok(square.every((x) => x.width === x.height));
    }
    console.log(
      JSON.stringify({
        ratio,
        original: width + 'x' + height,
        variants: item.manifest.derivatives.map((x) => x.profile + ':' + x.width + 'x' + x.height),
        result: 'PASS',
      }),
    );
  }
} finally {
  if (actor && media) {
    for (const id of created) {
      try {
        const item = await readTransaction(db, (tx) => getMedia(tx, id, security.publicOrigin));
        if (['ready', 'failed', 'upload_pending'].includes(item.state))
          await writeTransaction(db, (tx) =>
            retireMedia(tx, actor, id, item.version, 'Isolated ratio QA cleanup'),
          );
      } catch (error) {
        console.warn(
          'QA_CLEANUP_PENDING',
          id.slice(0, 8),
          error instanceof Error ? error.name : 'Error',
        );
      }
    }
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline && created.length) {
      const states = await Promise.all(
        created.map((id) =>
          readTransaction(db, (tx) => getMedia(tx, id, security.publicOrigin))
            .then((item) => item.state)
            .catch(() => 'unknown'),
        ),
      );
      if (states.every((state) => state === 'deleted')) break;
      await delay(500);
    }
    const states = await Promise.all(
      created.map((id) =>
        readTransaction(db, (tx) => getMedia(tx, id, security.publicOrigin))
          .then((item) => item.state)
          .catch(() => 'unknown'),
      ),
    );
    console.log(
      JSON.stringify({
        cleanup: states.every((state) => state === 'deleted') ? 'complete' : states,
      }),
    );
  }
  if (worker) await worker.close();
  if (boss) await boss.stop({ timeout: 3000 });
  if (media) media.close();
  if (principal) await disableStaff(db, principal, 'Isolated ratio QA completed');
  await database.close();
}
