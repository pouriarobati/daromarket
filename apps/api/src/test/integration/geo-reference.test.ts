import test from 'node:test';
import assert from 'node:assert/strict';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { DomainError } from '../../foundation/domain-error.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction } from '../../foundation/transaction.js';
import { listCities, listProvinces, resolveLocation } from '../../modules/geo/application.js';

await test('Iran geo reference data is complete and province/city ownership is enforced', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const database = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  try {
    const counts = (
      await sql<{ provinces: string; counties: string; cities: string }>`
        select
          (select count(*)::text from geo_province) provinces,
          (select count(*)::text from geo_county) counties,
          (select count(*)::text from geo_city) cities
      `.execute(database.db)
    ).rows[0]!;
    assert.deepEqual(counts, { provinces: '31', counties: '484', cities: '1481' });

    const provinces = await readTransaction(database.db, (tx) => listProvinces(tx));
    assert.equal(provinces.items.length, 31);
    assert.deepEqual(
      provinces.items.find((province) => province.id === '123'),
      { id: '123', name: 'تهران' },
    );

    const cities = await readTransaction(database.db, (tx) => listCities(tx, '123'));
    assert.ok(
      cities.items.some(
        (city) => city.id === '1230001001576' && city.provinceId === '123' && city.name === 'تهران',
      ),
    );

    assert.deepEqual(
      await readTransaction(database.db, (tx) => resolveLocation(tx, '123', '1230001001576')),
      {
        provinceId: '123',
        cityId: '1230001001576',
        provinceName: 'تهران',
        cityName: 'تهران',
      },
    );

    await assert.rejects(
      readTransaction(database.db, (tx) => resolveLocation(tx, '123', '1000001001101')),
      (error: unknown) => error instanceof DomainError && error.code === 'ValidationError',
    );
  } finally {
    await database.close();
  }
});
