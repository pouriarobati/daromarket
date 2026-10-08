import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import type { TapinClient } from './tapin.js';

function normalize(value: string): string {
  return value
    .normalize('NFKC')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[\u200c\u200f\u202a-\u202e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Additive sync: never delete Iranian reference entities or guess ambiguous city matches. */
export async function syncTapinGeography(tx: TransactionContext, tapin: TapinClient) {
  const tree = await tapin.getLocationTree();
  const provinces = (
    await sql<{ id: string; name_fa: string }>`
    select id::text,name_fa from geo_province where is_active`.execute(tx)
  ).rows;
  const cities = (
    await sql<{ id: string; province_id: string; name_fa: string }>`
    select id::text,province_id::text,name_fa from geo_city where is_active`.execute(tx)
  ).rows;
  let mappedProvinces = 0,
    mappedCities = 0;
  const unresolved: string[] = [];
  for (const province of provinces) {
    const matches = tree.filter((item) => normalize(item.title) === normalize(province.name_fa));
    if (matches.length !== 1) {
      unresolved.push('province:' + province.id);
      continue;
    }
    const source = matches[0]!;
    await sql`insert into tapin_geo_province_map(province_id,tapin_province_code)
      values(${province.id}::bigint,${source.code})
      on conflict(province_id) do update set
      tapin_province_code=excluded.tapin_province_code,synced_at=now()`.execute(tx);
    mappedProvinces++;
    for (const city of cities.filter((item) => item.province_id === province.id)) {
      const candidate = source.cities.filter(
        (item) => normalize(item.title) === normalize(city.name_fa),
      );
      if (candidate.length !== 1) {
        unresolved.push('city:' + city.id);
        continue;
      }
      await sql`insert into tapin_geo_city_map(city_id,province_id,tapin_city_code)
        values(${city.id}::bigint,${province.id}::bigint,${candidate[0]!.code})
        on conflict(city_id) do update set
        province_id=excluded.province_id,tapin_city_code=excluded.tapin_city_code,synced_at=now()`.execute(
        tx,
      );
      mappedCities++;
    }
  }
  return { mappedProvinces, mappedCities, unresolved };
}
