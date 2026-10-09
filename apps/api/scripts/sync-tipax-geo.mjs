import pg from 'pg';
import { TapinClient } from '../dist/modules/shipping/tapin.js';

const normalize = (text) =>
  text
    .normalize('NFKC')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[\u200c\u200f\u202a-\u202e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
if (
  !process.env.DARO_TAPIN_AUTHORIZATION ||
  !process.env.DARO_TAPIN_SHOP_ID ||
  !process.env.DARO_DB_URL
)
  throw new Error('Missing Tapin credentials or local database URL');
const url = new URL(process.env.DARO_DB_URL);
if (
  !['localhost', '127.0.0.1'].includes(url.hostname) &&
  process.env.DARO_ALLOW_REMOTE_TIPAX_GEO_SYNC !== 'true'
)
  throw new Error('Refusing remote DB sync without explicit authorization');
const client = new TapinClient({
  baseUrl: process.env.DARO_TAPIN_BASE_URL ?? 'https://api.tapin.ir/api/v2/public/',
  v4BaseUrl: process.env.DARO_TAPIN_V4_BASE_URL ?? 'https://api.tapin.ir/api/v4/',
  publicBaseUrl:
    process.env.DARO_TAPIN_PUBLIC_BASE_URL ?? 'https://public.api.tapin.ir/api/v1/public/',
  authorization: process.env.DARO_TAPIN_AUTHORIZATION,
  shopId: process.env.DARO_TAPIN_SHOP_ID,
  timeoutMs: 12000,
});
const source = (await client.getTipaxCities()).filter((city) => city.available);
if (!source.length) throw new Error('Provider reports zero covered cities; refusing replacement');
const db = new pg.Client({ connectionString: process.env.DARO_DB_URL });
await db.connect();
try {
  await db.query('BEGIN');
  await db.query('select pg_advisory_xact_lock(742918237)');
  const local = (
    await db.query(`
  select c.id::text,p.name_fa province,c.name_fa city
  from geo_city c join geo_province p on p.id=c.province_id
  where c.is_active and p.is_active
 `)
  ).rows;
  const localByKey = new Map(),
    sourceByKey = new Map();
  for (const c of local) {
    const key = normalize(c.province) + '|' + normalize(c.city);
    localByKey.set(key, [...(localByKey.get(key) ?? []), c]);
  }
  for (const c of source) {
    const key = normalize(c.provinceTitle) + '|' + normalize(c.title);
    sourceByKey.set(key, [...(sourceByKey.get(key) ?? []), c]);
  }
  const matches = [];
  let unresolved = 0,
    ambiguous = 0;
  for (const [key, refs] of localByKey) {
    const candidates = sourceByKey.get(key) ?? [];
    if (refs.length !== 1 || candidates.length > 1) {
      ambiguous += refs.length;
      continue;
    }
    if (!candidates.length) {
      unresolved++;
      continue;
    }
    matches.push({ local: refs[0], provider: candidates[0] });
  }
  if (!matches.length) throw new Error('No unique geographic matches');
  for (const { local, provider } of matches) {
    await db.query(
      `insert into tipax_geo_city_map(city_id,provider_province_pk,provider_city_pk)
     values($1,$2,$3)
     on conflict(city_id) do update set
      provider_province_pk=excluded.provider_province_pk,provider_city_pk=excluded.provider_city_pk,
      synced_at=now()`,
      [local.id, provider.provincePk, provider.pk],
    );
  }
  const ids = matches.map((m) => m.local.id);
  await db.query('delete from tipax_geo_city_map where not (city_id::text=any($1::text[]))', [ids]);
  await db.query('COMMIT');
  console.log(
    JSON.stringify({
      providerCovered: source.length,
      mapped: matches.length,
      unresolved,
      ambiguous,
    }),
  );
} catch (e) {
  await db.query('ROLLBACK').catch(() => {});
  throw e;
} finally {
  await db.end();
}
