import test from 'node:test';
import assert from 'node:assert/strict';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createDatabase } from '../../foundation/database.js';
import { DomainError } from '../../foundation/domain-error.js';
import { createLogger } from '../../foundation/logging.js';
import { initializeTelemetry } from '../../foundation/telemetry.js';
import { readTransaction } from '../../foundation/transaction.js';
import { createHttpApp } from '../../http/app.js';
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

    assert.equal(cities.items.filter((city) => /اسلام/.test(city.name)).length, 1);
    assert.equal(cities.items.filter((city) => /شهریار/.test(city.name)).length, 1);
    // Legacy saved addresses remain valid; only the selector projection changes.
    assert.equal(
      (await readTransaction(database.db, (tx) => resolveLocation(tx, '123', '12300010002289')))
        .cityName,
      'اسلام‌شهر1',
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

await test('geo HTTP routes validate path parameters from the OpenAPI contract', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const security = loadSecurityConfig();
  const telemetry = initializeTelemetry(config, 'api');
  const service = await createHttpApp({ ...config, trustedProxies: ['127.0.0.1/32'] }, telemetry, {
    security,
    logger: createLogger(config, 'api', () => {}),
  });
  try {
    const provinces = await service.app.inject({
      method: 'GET',
      url: '/api/v1/storefront/geo/provinces',
    });
    assert.equal(provinces.statusCode, 200);
    assert.equal(provinces.json<{ items: unknown[] }>().items.length, 31);

    const cities = await service.app.inject({
      method: 'GET',
      url: '/api/v1/storefront/geo/provinces/123/cities',
    });
    assert.equal(cities.statusCode, 200, cities.body);
    assert.equal(
      cities
        .json<{ items: Array<{ id: string; name: string }> }>()
        .items.some((city) => city.id === '1230001001576' && city.name === 'تهران'),
      true,
    );

    const invalidProvince = await service.app.inject({
      method: 'GET',
      url: '/api/v1/storefront/geo/provinces/not-a-number/cities',
    });
    assert.equal(invalidProvince.statusCode, 400);

    const missingProduct = await service.app.inject({
      method: 'GET',
      url: '/api/v1/storefront/products/00000000-0000-4000-8000-000000000001',
    });
    assert.notEqual(
      missingProduct.statusCode,
      400,
      'existing UUID path contracts must not regress to validation errors',
    );
  } finally {
    await service.close();
    await telemetry.shutdown();
  }
});
