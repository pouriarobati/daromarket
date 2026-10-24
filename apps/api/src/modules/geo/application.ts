import { deliveryCities } from './delivery-cities.js';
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
      select id::text,name_fa
      from geo_province
      where is_active
      order by sort_order,id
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
    await sql<{
      id: string;
      province_id: string;
      name_fa: string;
      county_name: string;
      county_id: string;
      district_id: string;
    }>`
      select c.id::text,c.province_id::text,c.county_id::text,c.district_id::text,c.name_fa,co.name_fa county_name
      from geo_city c
      join geo_county co on co.id=c.county_id and co.province_id=c.province_id
      where c.province_id=${province} and c.is_active and co.is_active
      order by c.sort_order,c.id
    `.execute(tx)
  ).rows;
  return {
    items: deliveryCities(rows).map((row) => ({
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
  return {
    provinceId: row.province_id,
    cityId: row.city_id,
    provinceName: row.province_name,
    cityName: row.city_name,
  };
}
