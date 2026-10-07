import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createLogger } from '../../foundation/logging.js';
import { initializeTelemetry } from '../../foundation/telemetry.js';
import { createDatabase } from '../../foundation/database.js';
import { writeTransaction } from '../../foundation/transaction.js';
import {
  authenticateSession,
  createOtpChallenge,
  sessionCookie,
  verifyOtpChallenge,
} from '../../modules/customer-auth/application.js';
import { listSubscriptions } from '../../modules/back-in-stock/application.js';

async function fixture() {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const security = loadSecurityConfig();
  const telemetry = initializeTelemetry(config, 'api');
  const { createHttpApp } = await import('../../http/app.js');
  const service = await createHttpApp(config, telemetry, {
    security,
    logger: createLogger(config, 'api', () => {}),
  });
  return { config, security, telemetry, service };
}

await test(
  'back-in-stock list returns authentication required instead of internal error when signed out',
  { timeout: 20_000 },
  async () => {
    const { telemetry, service } = await fixture();
    try {
      const response = await service.app.inject({
        method: 'GET',
        url: '/api/v1/storefront/back-in-stock',
      });
      assert.equal(response.statusCode, 401, response.body);
      const body = response.json<{ code?: string }>();
      assert.equal(body.code, 'AuthenticationRequired');
    } finally {
      await service.close();
      await telemetry.shutdown();
    }
  },
);

await test(
  'back-in-stock list returns an empty page for a signed-in customer without subscriptions',
  { timeout: 20_000 },
  async () => {
    const { config, security, telemetry, service } = await fixture();
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const mobile = '0914' + String(randomInt(1_000_000, 9_999_999));
    let customerId = '';
    try {
      const issued = await writeTransaction(database.db, (tx) =>
        createOtpChallenge(tx, security.key, mobile),
      );
      const verified = await writeTransaction(database.db, (tx) =>
        verifyOtpChallenge(tx, security.key, issued.view.challengeId, issued.code),
      );
      assert.equal(verified.ok, true);
      if (!verified.ok) throw new Error('OTP verification failed');
      customerId = verified.account.customerId;

      const cookieHeader = sessionCookie(verified.token, security.publicOrigin).split(';', 1)[0]!;
      const authenticated = await writeTransaction(database.db, (tx) =>
        authenticateSession(tx, security.key, cookieHeader, security.publicOrigin),
      );
      assert.equal(authenticated?.customerId, customerId);
      assert.deepEqual(
        await writeTransaction(database.db, (tx) => listSubscriptions(tx, customerId)),
        { items: [] },
      );

      const response = await service.app.inject({
        method: 'GET',
        url: '/api/v1/storefront/back-in-stock',
        headers: { cookie: cookieHeader },
      });
      assert.equal(response.statusCode, 200, response.body);
      assert.deepEqual(response.json(), { items: [] });
    } finally {
      if (customerId)
        await sql`delete from identity_principal where id=${customerId}`.execute(database.db);
      await database.close();
      await service.close();
      await telemetry.shutdown();
    }
  },
);
