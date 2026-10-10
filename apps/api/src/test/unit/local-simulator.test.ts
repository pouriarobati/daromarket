import test from 'node:test';
import assert from 'node:assert/strict';
import { localPaymentEnabled, simulationEvents } from '../../modules/payment/local-simulator.js';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';

const baseConfig = {
  environment: 'development',
  host: '127.0.0.1',
  database: { url: 'postgresql://runtime:password@127.0.0.1:5432/daromarket' },
} as BackendConfig;
const security = { publicOrigin: 'http://localhost:3000' } as SecurityConfig;
const flags = { DARO_LOCAL_PAYMENT_SIMULATOR: 'true', DARO_SMS_OUTBOUND_ENABLED: 'false' };
test('production, staging-host and nonlocal database can never enable mock routes', () => {
  assert.equal(localPaymentEnabled(baseConfig, security, flags), true);
  assert.equal(
    localPaymentEnabled({ ...baseConfig, environment: 'production' }, security, flags),
    false,
  );
  assert.equal(localPaymentEnabled({ ...baseConfig, environment: 'test' }, security, flags), false);
  assert.equal(localPaymentEnabled({ ...baseConfig, host: '0.0.0.0' }, security, flags), false);
  assert.equal(
    localPaymentEnabled(
      {
        ...baseConfig,
        database: { ...baseConfig.database, url: 'postgresql://x:y@db.example:5432/daromarket' },
      },
      security,
      flags,
    ),
    false,
  );
  assert.equal(
    localPaymentEnabled(
      {
        ...baseConfig,
        database: {
          ...baseConfig.database,
          url: 'postgresql://x:y@127.0.0.1:5432/daromarket_staging',
        },
      },
      security,
      flags,
    ),
    false,
  );
  assert.equal(
    localPaymentEnabled(baseConfig, { ...security, publicOrigin: 'https://daromarket.com' }, flags),
    false,
  );
  assert.equal(
    localPaymentEnabled(baseConfig, security, { ...flags, DARO_SMS_OUTBOUND_ENABLED: 'true' }),
    false,
  );
  assert.equal(
    localPaymentEnabled(baseConfig, security, { ...flags, DARO_LOCAL_PAYMENT_SIMULATOR: 'false' }),
    false,
  );
});
test('callback replay uses stable provider event IDs and no new money movement', () => {
  const id = '98a719f5-881d-46bf-8f68-8a12e02387b2';
  const duplicate = simulationEvents('duplicate_callback', id);
  assert.equal(duplicate.length, 2);
  assert.equal(duplicate[0]?.externalEventId, duplicate[1]?.externalEventId);
  assert.equal(duplicate[0]?.outcome, 'captured');
  assert.deepEqual(simulationEvents('timeout', id), []);
  assert.deepEqual(simulationEvents('amount_mismatch', id), []);
  assert.equal(simulationEvents('cancelled', id)[0]?.failureCode, 'customer_cancelled');
  assert.deepEqual(
    simulationEvents('late_success', id).map((x) => x.outcome),
    ['failed', 'captured'],
  );
});
