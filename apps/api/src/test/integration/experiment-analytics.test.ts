import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { serviceActor, writeTransaction, readTransaction } from '../../foundation/transaction.js';
import {
  createFlag,
  updateFlag,
  evaluateFlags,
  deterministicRolloutBucket,
} from '../../modules/feature-flags/application.js';
import {
  activateExperiment,
  closeExperiment,
  createExperiment,
  experimentReport,
} from '../../modules/feature-flags/experiment.js';
import { recordStorefrontEvents } from '../../modules/analytics/application.js';

await test(
  'experiment analytics uses rollout exposure denominator, frozen assignment version and post-exposure outcomes',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const actor = serviceActor('experiment-analytics-test');
    const securityKey = Buffer.alloc(32, 17);
    const suffix = randomUUID().slice(0, 8);
    const key = 'experiment.analytics.' + suffix;
    const sessionIds: string[] = [];

    let flag = await writeTransaction(database.db, (tx) =>
      createFlag(tx, actor, {
        key,
        enabled: true,
        description: 'integration experiment',
        owner: 'analytics-test',
        reason: 'verify experiment denominator and attribution',
        rolloutBps: 5000,
        environments: ['test'],
        routePrefixes: ['/'],
        surfaces: ['home'],
        authStates: ['anonymous'],
        targetCustomerIds: [],
        denyCustomerIds: [],
        targetSessionIds: [],
        denySessionIds: [],
        targetAnonymousIds: [],
        denyAnonymousIds: [],
        startsAt: null,
        endsAt: null,
      }),
    );

    t.after(async () => {
      await sql`delete from storefront_analytics_event where session_id = any(${sessionIds}::uuid[])`.execute(
        database.db,
      );
      await sql`delete from feature_flag_exposure where flag_id=${flag.id}`.execute(database.db);
      await sql`delete from feature_flag_experiment_contract where flag_id=${flag.id}`.execute(
        database.db,
      );
      await sql`delete from feature_flag where id=${flag.id}`.execute(database.db);
      await database.close();
    });

    let experiment = await writeTransaction(database.db, (tx) =>
      createExperiment(tx, actor, flag.id, flag.version, {
        hypothesis: 'Treatment increases add-to-cart conversion.',
        primaryOutcome: 'add_to_cart',
        attributionHours: 24,
      }),
    );
    const draftReport = await readTransaction(database.db, (tx) => experimentReport(tx, flag.id));
    assert.equal(draftReport.reportable, false);
    assert.equal(draftReport.reason, 'contract_not_active');

    experiment = await writeTransaction(database.db, (tx) =>
      activateExperiment(tx, actor, flag.id, experiment.version),
    );
    assert.equal(experiment.status, 'active');

    const anonymousByVariant: Record<'control' | 'treatment', string[]> = {
      control: [],
      treatment: [],
    };
    for (let index = 0; index < 1000; index++) {
      const anonymousId = randomUUID();
      const bucket = deterministicRolloutBucket(
        securityKey,
        key,
        flag.version,
        'anonymous',
        anonymousId,
      );
      anonymousByVariant[bucket < 5000 ? 'treatment' : 'control'].push(anonymousId);
      if (anonymousByVariant.control.length >= 2 && anonymousByVariant.treatment.length >= 2) break;
    }
    assert.equal(anonymousByVariant.control.length >= 2, true);
    assert.equal(anonymousByVariant.treatment.length >= 2, true);

    const assignments: Array<{ variant: 'control' | 'treatment'; sessionId: string }> = [];
    for (const variant of ['control', 'treatment'] as const) {
      for (const anonymousId of anonymousByVariant[variant].slice(0, 2)) {
        const sessionId = randomUUID();
        sessionIds.push(sessionId);
        assignments.push({ variant, sessionId });
        const evaluated = await writeTransaction(database.db, (tx) =>
          evaluateFlags(
            tx,
            'test',
            securityKey,
            { sessionId, anonymousId, customerId: null },
            { keys: key, path: '/', surface: 'home' },
          ),
        );
        assert.equal(evaluated.measurementSessionId, sessionId);
        assert.equal(evaluated.flags[0]?.value, variant === 'treatment');
      }
    }

    const latestExposure = (
      await sql<{ occurred_at: Date | null }>`select max(occurred_at) occurred_at
        from feature_flag_exposure where flag_id=${flag.id}`.execute(database.db)
    ).rows[0]?.occurred_at;
    assert.ok(latestExposure instanceof Date);
    const outcomeOccurredAt = new Date(latestExposure.getTime() + 1000).toISOString();

    const converting = [
      assignments.find((item) => item.variant === 'control')!,
      ...assignments.filter((item) => item.variant === 'treatment'),
    ];
    await writeTransaction(database.db, (tx) =>
      recordStorefrontEvents(tx, {
        events: converting.map((item) => ({
          eventId: randomUUID(),
          sessionId: item.sessionId,
          eventType: 'add_to_cart' as const,
          resourceId: null,
          dedupeKey: null,
          path: '/product/example/',
          properties: { quantity: 1 },
          occurredAt: outcomeOccurredAt,
        })),
      }),
    );

    const report = await readTransaction(database.db, (tx) => experimentReport(tx, flag.id));
    assert.equal(report.reportable, true);
    assert.equal(report.reason, 'ok');
    assert.equal(report.variantConflictSessions, 0);
    assert.equal(report.control.exposures, 2);
    assert.equal(report.treatment.exposures, 2);
    assert.equal(report.control.outcomes, 1);
    assert.equal(report.treatment.outcomes, 2);
    assert.equal(report.control.conversionRatePct, 50);
    assert.equal(report.treatment.conversionRatePct, 100);
    assert.equal(report.relativeUpliftPct, 100);

    flag = await writeTransaction(database.db, (tx) =>
      updateFlag(tx, actor, flag.id, flag.version, {
        enabled: true,
        description: flag.description,
        owner: flag.owner,
        reason: 'intentional version change during test',
        rolloutBps: flag.rolloutBps,
        environments: flag.environments,
        routePrefixes: flag.routePrefixes,
        surfaces: flag.surfaces,
        authStates: flag.authStates,
        targetCustomerIds: flag.targetCustomerIds,
        denyCustomerIds: flag.denyCustomerIds,
        targetSessionIds: flag.targetSessionIds,
        denySessionIds: flag.denySessionIds,
        targetAnonymousIds: flag.targetAnonymousIds,
        denyAnonymousIds: flag.denyAnonymousIds,
        startsAt: flag.startsAt,
        endsAt: flag.endsAt,
      }),
    );

    const invalidated = await readTransaction(database.db, (tx) => experimentReport(tx, flag.id));
    assert.equal(invalidated.reportable, false);
    assert.equal(invalidated.reason, 'assignment_version_changed');
    assert.equal(invalidated.relativeUpliftPct, null);

    experiment = await writeTransaction(database.db, (tx) =>
      closeExperiment(tx, actor, flag.id, experiment.version),
    );
    assert.equal(experiment.status, 'closed');
    const historical = await readTransaction(database.db, (tx) => experimentReport(tx, flag.id));
    assert.equal(historical.reportable, true);
    assert.equal(historical.relativeUpliftPct, 100);
  },
);
