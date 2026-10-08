import pg from 'pg';
import { Kysely, PostgresDialect } from 'kysely';

const required = ['DARO_DB_URL', 'DARO_TAPIN_AUTHORIZATION', 'DARO_TAPIN_SHOP_ID'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  process.stderr.write('Missing environment configuration: ' + missing.join(', ') + '\n');
  process.exitCode = 2;
} else {
  const url = new URL(process.env.DARO_DB_URL);
  if (
    !['localhost', '127.0.0.1', 'host.docker.internal'].includes(url.hostname) &&
    process.env.DARO_ALLOW_REMOTE_TAPIN_GEO_SYNC !== 'true'
  ) {
    throw new Error('Remote database sync requires explicit DARO_ALLOW_REMOTE_TAPIN_GEO_SYNC=true');
  }
  const { syncTapinGeography } = await import('../dist/modules/shipping/tapin-geo-sync.js');
  const { TapinClient } = await import('../dist/modules/shipping/tapin.js');
  const pool = new pg.Pool({ connectionString: process.env.DARO_DB_URL, max: 2 });
  const db = new Kysely({ dialect: new PostgresDialect({ pool }) });
  try {
    const client = new TapinClient({
      baseUrl:
        (process.env.DARO_TAPIN_BASE_URL ?? 'https://api.tapin.ir').replace(/\/$/, '') +
        '/api/v2/public/',
      publicBaseUrl:
        (process.env.DARO_TAPIN_PUBLIC_BASE_URL ?? 'https://public.api.tapin.ir').replace(
          /\/$/,
          '',
        ) + '/api/v1/public/',
      authorization: process.env.DARO_TAPIN_AUTHORIZATION,
      shopId: process.env.DARO_TAPIN_SHOP_ID,
      timeoutMs: 8000,
    });
    const result = await db.transaction().execute((tx) => syncTapinGeography(tx, client));
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await db.destroy();
  }
}
