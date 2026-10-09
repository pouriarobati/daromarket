import { randomUUID } from 'node:crypto';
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

await test('Iran reference data is preserved independently of delivery coverage', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const database = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  try {
    const counts = (
      await sql<{ provinces: string; counties: string; cities: string }>`
      select (select count(*)::text from geo_province) provinces,
        (select count(*)::text from geo_county) counties,
        (select count(*)::text from geo_city) cities
    `.execute(database.db)
    ).rows[0]!;
    assert.deepEqual(counts, { provinces: '31', counties: '484', cities: '1481' });

    const provinces = await readTransaction(database.db, (tx) => listProvinces(tx));
    const cities = await readTransaction(database.db, (tx) => listCities(tx, '123'));
    assert.ok(provinces.items.length <= 31);
    assert.equal(
      provinces.items.some((province) => province.id === '123'),
      cities.items.length > 0,
    );
    assert.ok(cities.items.every((city) => city.provinceId === '123'));

    // An uncovered destination must not be accepted as a delivery address.
    if (!cities.items.some((city) => city.id === '1230001001576')) {
      await assert.rejects(
        readTransaction(database.db, (tx) => resolveLocation(tx, '123', '1230001001576')),
        (error: unknown) => error instanceof DomainError && error.code === 'ValidationError',
      );
    }
  } finally {
    await database.close();
  }
});

await test('active zone/rate enables checkout locations; rollback preserves test database', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const database = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  try {
    const zoneId = randomUUID();
    const methodId = randomUUID();
    const rateId = randomUUID();
    await assert.rejects(
      database.db.transaction().execute(async (tx) => {
        await sql`insert into shipping_zone(id,name,status)
          values(${zoneId},${'test-geo-' + zoneId},'active')`.execute(tx);
        await sql`insert into shipping_zone_location(id,zone_id,province,city)
          values(${randomUUID()},${zoneId},'تهران',null)`.execute(tx);
        await sql`insert into shipping_method(id,code,name,status,pricing_mode)
          values(${methodId},${'geo_' + methodId.replaceAll('-', '')},'تست ارسال','active','static')`.execute(
          tx,
        );
        await sql`insert into shipping_rate(id,zone_id,method_id,amount_irr,status)
          values(${rateId},${zoneId},${methodId},0,'active')`.execute(tx);

        const provinces = await listProvinces(tx);
        assert.deepEqual(
          provinces.items.find((p) => p.id === '123'),
          { id: '123', name: 'تهران' },
        );
        const cities = await listCities(tx, '123');
        assert.ok(cities.items.some((c) => c.id === '1230001001576' && c.name === 'تهران'));
        assert.deepEqual(await resolveLocation(tx, '123', '1230001001576'), {
          provinceId: '123',
          cityId: '1230001001576',
          provinceName: 'تهران',
          cityName: 'تهران',
        });
        await assert.rejects(
          resolveLocation(tx, '123', '1000001001101'),
          (error: unknown) => error instanceof DomainError && error.code === 'ValidationError',
        );
        throw new Error('RollbackGeoFixture');
      }),
      /RollbackGeoFixture/,
    );
  } finally {
    await database.close();
  }
});

await test('geo HTTP routes enforce path validation and coverage-aware responses', async () => {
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
    assert.equal(provinces.statusCode, 200, provinces.body);
    const provinceItems = provinces.json<{ items: Array<{ id: string }> }>().items;
    assert.ok(provinceItems.length <= 31);

    const cities = await service.app.inject({
      method: 'GET',
      url: '/api/v1/storefront/geo/provinces/123/cities',
    });
    assert.equal(cities.statusCode, 200, cities.body);
    const cityItems = cities.json<{ items: Array<{ id: string; provinceId: string }> }>().items;
    assert.equal(
      provinceItems.some((province) => province.id === '123'),
      cityItems.length > 0,
    );
    assert.ok(cityItems.every((city) => city.provinceId === '123'));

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
