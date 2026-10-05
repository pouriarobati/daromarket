import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction, serviceActor, writeTransaction } from '../../foundation/transaction.js';
import {
  evaluateFlags,
  getFlag,
  operationalKillSwitchActive,
  setOperationalKillSwitch,
} from '../../modules/feature-flags/application.js';

await test(
  'operational kill switch is global, audited through its dedicated command and emits no experiment exposure',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const actor = serviceActor('kill-switch-test');
    const key = 'ops.kill.storefront.search_autocomplete' as const;

    const seeded = (
      await sql<{ id: string }>`select id from feature_flag where flag_key=${key}`.execute(
        database.db,
      )
    ).rows[0];
    assert.ok(seeded);

    let current = await readTransaction(database.db, (tx) => getFlag(tx, seeded.id));
    if (current.enabled) {
      current = await writeTransaction(database.db, (tx) =>
        setOperationalKillSwitch(tx, actor, key, current.version, {
          active: false,
          reason: 'Normalize integration precondition',
        }),
      );
    }

    t.after(async () => {
      const latest = await readTransaction(database.db, (tx) => getFlag(tx, seeded.id));
      if (latest.enabled)
        await writeTransaction(database.db, (tx) =>
          setOperationalKillSwitch(tx, actor, key, latest.version, {
            active: false,
            reason: 'Restore integration default',
          }),
        );
      await database.close();
    });

    const exposuresBefore = (
      await sql<{ count: number }>`
        select count(*)::int count from feature_flag_exposure where flag_id=${seeded.id}
      `.execute(database.db)
    ).rows[0]!.count;

    current = await writeTransaction(database.db, (tx) =>
      setOperationalKillSwitch(tx, actor, key, current.version, {
        active: true,
        reason: 'Exercise emergency disable path',
      }),
    );
    assert.equal(current.enabled, true);
    assert.equal(
      await readTransaction(database.db, (tx) => operationalKillSwitchActive(tx, key)),
      true,
    );

    const subject = {
      sessionId: randomUUID(),
      anonymousId: randomUUID(),
      customerId: null,
    };
    const evaluation = await writeTransaction(database.db, (tx) =>
      evaluateFlags(tx, 'test', Buffer.alloc(32, 23), subject, {
        keys: key,
        path: '/search',
        surface: 'search',
      }),
    );
    assert.equal(evaluation.flags[0]?.value, true);

    const exposuresAfter = (
      await sql<{ count: number }>`
        select count(*)::int count from feature_flag_exposure where flag_id=${seeded.id}
      `.execute(database.db)
    ).rows[0]!.count;
    assert.equal(exposuresAfter, exposuresBefore);

    current = await writeTransaction(database.db, (tx) =>
      setOperationalKillSwitch(tx, actor, key, current.version, {
        active: false,
        reason: 'Restore normal capability',
      }),
    );
    assert.equal(current.enabled, false);
    assert.equal(
      await readTransaction(database.db, (tx) => operationalKillSwitchActive(tx, key)),
      false,
    );
  },
);
