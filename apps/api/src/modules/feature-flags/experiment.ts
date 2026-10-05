import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError, requireVersion, requiredRow } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';

type ExperimentRow = {
  id: string;
  flag_id: string;
  flag_key: string;
  flag_version: string;
  current_flag_version: string;
  current_flag_enabled: boolean;
  current_rollout_bps: number;
  version: string;
  status: Schemas['FeatureFlagExperimentStatus'];
  hypothesis: string;
  primary_outcome: Schemas['FeatureFlagExperimentOutcome'];
  attribution_hours: number;
  activated_at: Date | null;
  closed_at: Date | null;
  created_at: Date;
};

function percent(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 10000) / 100;
}

function safeCount(value: string | number | bigint | null | undefined): number {
  const result = Number(value ?? 0);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Unsafe experiment count');
  return result;
}

function view(row: ExperimentRow): Schemas['FeatureFlagExperimentView'] {
  return {
    id: row.id,
    flagId: row.flag_id,
    flagKey: row.flag_key,
    flagVersion: row.flag_version,
    version: row.version,
    status: row.status,
    hypothesis: row.hypothesis,
    primaryOutcome: row.primary_outcome,
    attributionHours: row.attribution_hours,
    activatedAt: row.activated_at?.toISOString() ?? null,
    closedAt: row.closed_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  };
}

async function latest(tx: TransactionContext, flagId: string): Promise<ExperimentRow | null> {
  return (
    (
      await sql<ExperimentRow>`
      select e.id,e.flag_id,f.flag_key,e.flag_version::text,
        f.version::text current_flag_version,f.enabled current_flag_enabled,
        f.rollout_bps current_rollout_bps,e.version::text,e.status,e.hypothesis,
        e.primary_outcome,e.attribution_hours,e.activated_at,e.closed_at,e.created_at
      from feature_flag_experiment_contract e
      join feature_flag f on f.id=e.flag_id
      where e.flag_id=${flagId}
      order by e.created_at desc,e.id desc
      limit 1
    `.execute(tx)
    ).rows[0] ?? null
  );
}

async function requiredExperiment(tx: TransactionContext, flagId: string): Promise<ExperimentRow> {
  const row = await latest(tx, flagId);
  if (!row) throw new DomainError('ResourceNotFound');
  return row;
}

export async function experimentState(
  tx: TransactionContext,
  flagId: string,
): Promise<Schemas['FeatureFlagExperimentState']> {
  const row = await latest(tx, flagId);
  return { experiment: row ? view(row) : null };
}

export async function createExperiment(
  tx: TransactionContext,
  actor: Actor,
  flagId: string,
  expected: string | undefined,
  input: Schemas['FeatureFlagExperimentCreate'],
): Promise<Schemas['FeatureFlagExperimentView']> {
  const hypothesis = input.hypothesis.trim();
  if (!hypothesis || hypothesis.length > 1000)
    throw new DomainError('ValidationError', { reasonCode: 'ExperimentHypothesisInvalid' });
  if (
    !Number.isInteger(input.attributionHours) ||
    input.attributionHours < 1 ||
    input.attributionHours > 720
  )
    throw new DomainError('ValidationError', { reasonCode: 'ExperimentAttributionInvalid' });

  const flag = requiredRow(
    (
      await sql<{ version: string; enabled: boolean; rollout_bps: number }>`
        select version::text,enabled,rollout_bps
        from feature_flag where id=${flagId} for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(flag.version, expected);
  if (!flag.enabled || flag.rollout_bps <= 0 || flag.rollout_bps >= 10_000)
    throw new DomainError('Conflict', { reasonCode: 'ExperimentRolloutInvalid' });

  const id = randomUUID();
  const inserted = await sql<{ id: string }>`
    insert into feature_flag_experiment_contract(
      id,flag_id,flag_version,hypothesis,primary_outcome,attribution_hours,
      created_by,created_by_service_code,updated_by,updated_by_service_code
    ) values(
      ${id},${flagId},${flag.version}::bigint,${hypothesis},${input.primaryOutcome},
      ${input.attributionHours},${actor.principalId},${actor.serviceCode},
      ${actor.principalId},${actor.serviceCode}
    )
    on conflict(flag_id,flag_version) do nothing
    returning id
  `.execute(tx);
  if (!inserted.rows[0])
    throw new DomainError('Conflict', { reasonCode: 'ExperimentVersionExists' });
  await audit(
    tx,
    actor,
    'feature_flag.experiment.create',
    'FeatureFlag',
    flagId,
    ['experiment'],
    hypothesis,
  );
  return view(await requiredExperiment(tx, flagId));
}

export async function activateExperiment(
  tx: TransactionContext,
  actor: Actor,
  flagId: string,
  expected: string | undefined,
): Promise<Schemas['FeatureFlagExperimentView']> {
  const row = await requiredExperiment(tx, flagId);
  requireVersion(row.version, expected);
  if (row.status !== 'draft')
    throw new DomainError('InvalidStateTransition', { reasonCode: 'ExperimentNotDraft' });
  if (
    row.flag_version !== row.current_flag_version ||
    !row.current_flag_enabled ||
    row.current_rollout_bps <= 0 ||
    row.current_rollout_bps >= 10_000
  )
    throw new DomainError('Conflict', { reasonCode: 'ExperimentAssignmentInvalid' });

  await sql`
    update feature_flag_experiment_contract
    set status='active',activated_at=now(),version=version+1,
      updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode}
    where id=${row.id}
  `.execute(tx);
  await audit(
    tx,
    actor,
    'feature_flag.experiment.activate',
    'FeatureFlag',
    flagId,
    ['experiment'],
    row.hypothesis,
  );
  return view(await requiredExperiment(tx, flagId));
}

export async function closeExperiment(
  tx: TransactionContext,
  actor: Actor,
  flagId: string,
  expected: string | undefined,
): Promise<Schemas['FeatureFlagExperimentView']> {
  const row = await requiredExperiment(tx, flagId);
  requireVersion(row.version, expected);
  if (row.status !== 'active')
    throw new DomainError('InvalidStateTransition', { reasonCode: 'ExperimentNotActive' });

  await sql`
    update feature_flag_experiment_contract
    set status='closed',closed_at=now(),version=version+1,
      updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode}
    where id=${row.id}
  `.execute(tx);
  await audit(
    tx,
    actor,
    'feature_flag.experiment.close',
    'FeatureFlag',
    flagId,
    ['experiment'],
    row.hypothesis,
  );
  return view(await requiredExperiment(tx, flagId));
}

export async function experimentReport(
  tx: TransactionContext,
  flagId: string,
): Promise<Schemas['FeatureFlagExperimentReport']> {
  const row = await requiredExperiment(tx, flagId);
  const contract = view(row);
  if (row.status === 'draft' || !row.activated_at) {
    return {
      contract,
      reportable: false,
      reason: 'contract_not_active',
      eligibleSessions: 0,
      variantConflictSessions: 0,
      control: { exposures: 0, outcomes: 0, conversionRatePct: 0 },
      treatment: { exposures: 0, outcomes: 0, conversionRatePct: 0 },
      relativeUpliftPct: null,
    };
  }

  const result = requiredRow(
    (
      await sql<{
        eligible_sessions: string;
        conflict_sessions: string;
        control_exposures: string;
        treatment_exposures: string;
        control_outcomes: string;
        treatment_outcomes: string;
      }>`
        with exposure_window as (
          select session_id,variant,occurred_at
          from feature_flag_exposure
          where flag_id=${row.flag_id}
            and flag_version=${row.flag_version}::bigint
            and evaluation_reason='rollout'
            and occurred_at>=${row.activated_at}
            and (${row.closed_at}::timestamptz is null or occurred_at<${row.closed_at})
        ),
        session_assignment as (
          select session_id,
            min(occurred_at) first_exposure_at,
            min(variant) variant,
            count(distinct variant) variant_count
          from exposure_window
          group by session_id
        ),
        valid_assignment as (
          select session_id,variant,first_exposure_at
          from session_assignment
          where variant_count=1
        ),
        outcome as (
          select v.session_id,v.variant,
            case
              when ${row.primary_outcome}='add_to_cart' then exists(
                select 1 from storefront_analytics_event a
                where a.session_id=v.session_id and a.event_type='add_to_cart'
                  and a.occurred_at>=v.first_exposure_at
                  and a.occurred_at<v.first_exposure_at+make_interval(hours=>${row.attribution_hours})
              )
              when ${row.primary_outcome}='checkout_start' then exists(
                select 1 from storefront_analytics_event a
                where a.session_id=v.session_id and a.event_type='checkout_start'
                  and a.occurred_at>=v.first_exposure_at
                  and a.occurred_at<v.first_exposure_at+make_interval(hours=>${row.attribution_hours})
              )
              when ${row.primary_outcome}='order_created' then exists(
                select 1 from storefront_analytics_event a
                where a.session_id=v.session_id and a.event_type='checkout_step'
                  and a.properties->>'step'='order_created'
                  and a.occurred_at>=v.first_exposure_at
                  and a.occurred_at<v.first_exposure_at+make_interval(hours=>${row.attribution_hours})
              )
              else exists(
                select 1
                from storefront_analytics_event a
                join commerce_order o on o.id=a.resource_id
                where a.session_id=v.session_id and a.event_type='checkout_step'
                  and a.properties->>'step'='order_created'
                  and a.occurred_at>=v.first_exposure_at
                  and a.occurred_at<v.first_exposure_at+make_interval(hours=>${row.attribution_hours})
                  and o.payment_status='paid'
              )
            end converted
          from valid_assignment v
        )
        select
          (select count(*) from session_assignment)::text eligible_sessions,
          (select count(*) from session_assignment where variant_count>1)::text conflict_sessions,
          count(*) filter(where variant='control')::text control_exposures,
          count(*) filter(where variant='treatment')::text treatment_exposures,
          count(*) filter(where variant='control' and converted)::text control_outcomes,
          count(*) filter(where variant='treatment' and converted)::text treatment_outcomes
        from outcome
      `.execute(tx)
    ).rows[0],
  );

  const controlExposures = safeCount(result.control_exposures);
  const treatmentExposures = safeCount(result.treatment_exposures);
  const controlOutcomes = safeCount(result.control_outcomes);
  const treatmentOutcomes = safeCount(result.treatment_outcomes);
  const controlRate = percent(controlOutcomes, controlExposures);
  const treatmentRate = percent(treatmentOutcomes, treatmentExposures);
  const assignmentCurrent =
    row.status === 'closed' || row.flag_version === row.current_flag_version;
  const denominatorValid = controlExposures > 0 && treatmentExposures > 0;
  const reportable = assignmentCurrent && denominatorValid;
  const reason: Schemas['FeatureFlagExperimentReport']['reason'] = !assignmentCurrent
    ? 'assignment_version_changed'
    : !denominatorValid
      ? 'missing_denominator'
      : 'ok';

  return {
    contract,
    reportable,
    reason,
    eligibleSessions: safeCount(result.eligible_sessions),
    variantConflictSessions: safeCount(result.conflict_sessions),
    control: {
      exposures: controlExposures,
      outcomes: controlOutcomes,
      conversionRatePct: controlRate,
    },
    treatment: {
      exposures: treatmentExposures,
      outcomes: treatmentOutcomes,
      conversionRatePct: treatmentRate,
    },
    relativeUpliftPct:
      reportable && controlRate > 0
        ? Math.round(((treatmentRate - controlRate) / controlRate) * 10000) / 100
        : null,
  };
}
