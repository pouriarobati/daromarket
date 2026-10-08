import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import type { Schemas } from '../../foundation/records.js';
import type { TransactionContext } from '../../foundation/transaction.js';

function geoId(value: string): string {
  if (!/^[1-9][0-9]{0,18}$/.test(value)) throw new DomainError('ValidationError');
  return value;
}

export async function listProvinces(tx: TransactionContext): Promise<Schemas['GeoProvincePage']> {
  const rows = (
    await sql<{ id: string; name_fa: string }>`
      select p.id::text,p.name_fa
      from geo_province p
      where p.is_active and exists (
        select 1 from geo_city c
        join geo_county co on co.id=c.county_id and co.province_id=c.province_id
        join shipping_zone_location l on l.province=p.name_fa and (l.city is null or l.city=c.name_fa)
        join shipping_zone z on z.id=l.zone_id and z.status='active'
        join shipping_rate r on r.zone_id=z.id and r.status='active'
        join shipping_method m on m.id=r.method_id and m.status='active'
        where c.province_id=p.id and c.is_active and co.is_active
          and (r.valid_from is null or r.valid_from<=now())
          and (r.valid_to is null or r.valid_to>now())
          and (m.pricing_mode='static' or
            (m.pricing_mode='provider'
              and exists (select 1 from shipping_method_tapin_config tc where tc.method_id=m.id)
              and exists (select 1 from tapin_geo_province_map pm where pm.province_id=p.id)
              and exists (select 1 from tapin_geo_city_map cm where cm.city_id=c.id)))
      )
      order by p.sort_order,p.id
    `.execute(tx)
  ).rows;
  return { items: rows.map((row) => ({ id: row.id, name: row.name_fa })) };
}

export async function listCities(
  tx: TransactionContext,
  provinceId: string,
): Promise<Schemas['GeoCityPage']> {
  const province = geoId(provinceId);
  const exists = (
    await sql<{ id: string }>`
      select id::text id from geo_province where id=${province} and is_active
    `.execute(tx)
  ).rows[0];
  if (!exists) throw new DomainError('ResourceNotFound');
  const rows = (
    await sql<{ id: string; province_id: string; name_fa: string; county_name: string }>`
      select c.id::text,c.province_id::text,c.name_fa,co.name_fa county_name
      from geo_city c
      join geo_county co on co.id=c.county_id and co.province_id=c.province_id
      where c.province_id=${province} and c.is_active and co.is_active
        and exists (
          select 1 from shipping_zone_location l
          join shipping_zone z on z.id=l.zone_id and z.status='active'
          join shipping_rate r on r.zone_id=z.id and r.status='active'
          join shipping_method m on m.id=r.method_id and m.status='active'
          where l.province=(select name_fa from geo_province where id=c.province_id)
            and (l.city is null or l.city=c.name_fa)
            and (r.valid_from is null or r.valid_from<=now())
            and (r.valid_to is null or r.valid_to>now())
            and (
              m.pricing_mode='static'
              or (m.pricing_mode='provider'
                and exists (select 1 from shipping_method_tapin_config tc where tc.method_id=m.id)
                and exists (select 1 from tapin_geo_province_map pm where pm.province_id=c.province_id)
                and exists (select 1 from tapin_geo_city_map cm where cm.city_id=c.id))
            )
        )
      order by c.sort_order,c.id
    `.execute(tx)
  ).rows;
  return {
    items: rows.map((row) => ({
      id: row.id,
      provinceId: row.province_id,
      name: row.name_fa,
      countyName: row.county_name,
    })),
  };
}

export async function resolveLocation(
  tx: TransactionContext,
  provinceId: string,
  cityId: string,
): Promise<{ provinceId: string; cityId: string; provinceName: string; cityName: string }> {
  const province = geoId(provinceId);
  const city = geoId(cityId);
  const row = (
    await sql<{ province_id: string; city_id: string; province_name: string; city_name: string }>`
      select p.id::text province_id,c.id::text city_id,p.name_fa province_name,c.name_fa city_name
      from geo_city c
      join geo_province p on p.id=c.province_id
      where p.id=${province} and c.id=${city} and p.is_active and c.is_active
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ValidationError');
  const available = await listCities(tx, province);
  if (!available.items.some((item) => item.id === city))
    throw new DomainError('ValidationError');
  return {
    provinceId: row.province_id,
    cityId: row.city_id,
    provinceName: row.province_name,
    cityName: row.city_name,
  };
}
