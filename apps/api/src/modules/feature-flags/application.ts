import { createHmac, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { Environment } from '../../config/environment.js';
import { DomainError, requireVersion, requiredRow } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FLAG_KEY = /^[a-z][a-z0-9._-]{2,63}$/;
const SURFACE = /^[a-z][a-z0-9._-]{0,63}$/;
const FEATURE_SESSION_COOKIE = 'daro_ff_session';
const FEATURE_ANONYMOUS_COOKIE = 'daro_ff_anon';
const SECURE_FEATURE_SESSION_COOKIE = '__Host-daromarket_ff_session';
const SECURE_FEATURE_ANONYMOUS_COOKIE = '__Host-daromarket_ff_anon';
const ANONYMOUS_TTL_SECONDS = 180 * 24 * 60 * 60;

export const OPERATIONAL_KILL_SWITCHES = [
  'ops.kill.storefront.recommendations',
  'ops.kill.storefront.search_autocomplete',
  'ops.kill.storefront.cart_quantity_controls',
] as const;
export type OperationalKillSwitchKey = (typeof OPERATIONAL_KILL_SWITCHES)[number];

function isOperationalKillSwitch(key: string): key is OperationalKillSwitchKey {
  return (OPERATIONAL_KILL_SWITCHES as readonly string[]).includes(key);
}

type FeatureFlagRow = {
  id: string;
  flag_key: string;
  version: string;
  enabled: boolean;
  description: string | null;
  owner: string;
  reason: string;
  rollout_bps: number;
  environments: Environment[];
  route_prefixes: string[];
  surfaces: string[];
  auth_states: ('anonymous' | 'authenticated')[];
  target_customer_ids: string[];
  deny_customer_ids: string[];
  target_session_ids: string[];
  deny_session_ids: string[];
  target_anonymous_ids: string[];
  deny_anonymous_ids: string[];
  starts_at: Date | null;
  ends_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

type WritableFlag = Omit<Schemas['FeatureFlagCreate'], 'key'>;

export type FeatureSubject = {
  sessionId: string;
  anonymousId: string;
  customerId: string | null;
};

export type FeatureSubjectState = FeatureSubject & {
  cookies: string[];
};

function cookieNames(publicOrigin: string) {
  const secure = new URL(publicOrigin).protocol === 'https:';
  return {
    secure,
    session: secure ? SECURE_FEATURE_SESSION_COOKIE : FEATURE_SESSION_COOKIE,
    anonymous: secure ? SECURE_FEATURE_ANONYMOUS_COOKIE : FEATURE_ANONYMOUS_COOKIE,
  };
}

function cookieValue(cookie: string, name: string): string | null {
  const values: string[] = [];
  for (const part of cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key !== name) continue;
    try {
      values.push(decodeURIComponent(rest.join('=')));
    } catch {
      return null;
    }
  }
  return values.length === 1 && UUID.test(values[0]!) ? values[0]! : null;
}

function subjectCookie(name: string, value: string, secure: boolean, persistent: boolean): string {
  return (
    name +
    '=' +
    encodeURIComponent(value) +
    '; Path=/; HttpOnly; SameSite=Lax' +
    (persistent ? '; Max-Age=' + ANONYMOUS_TTL_SECONDS : '') +
    (secure ? '; Secure' : '')
  );
}

export function ensureFeatureSubject(cookie: string, publicOrigin: string): FeatureSubjectState {
  const names = cookieNames(publicOrigin);
  const currentSession = cookieValue(cookie, names.session);
  const currentAnonymous = cookieValue(cookie, names.anonymous);
  const sessionId = currentSession ?? randomUUID();
  const anonymousId = currentAnonymous ?? randomUUID();
  const cookies: string[] = [];
  if (!currentSession) cookies.push(subjectCookie(names.session, sessionId, names.secure, false));
  if (!currentAnonymous)
    cookies.push(subjectCookie(names.anonymous, anonymousId, names.secure, true));
  return { sessionId, anonymousId, customerId: null, cookies };
}

function unique<T extends string>(values: readonly T[], limit: number): T[] {
  const normalized = [...new Set(values)];
  if (normalized.length !== values.length || normalized.length > limit)
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagTargetInvalid' });
  return normalized.sort();
}

function instant(value: string | null): Date | null {
  if (value === null) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()))
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagWindowInvalid' });
  return parsed;
}

function normalizePathPrefix(value: string): string {
  const path = value.trim();
  if (
    !path.startsWith('/') ||
    path.length > 200 ||
    path.includes('?') ||
    path.includes('#') ||
    /\s/.test(path)
  )
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagRouteInvalid' });
  if (path === '/') return path;
  return path.endsWith('/') ? path : path + '/';
}

function normalizedWrite(input: WritableFlag) {
  const owner = input.owner.trim();
  const reason = input.reason.trim();
  const description = input.description?.trim() || null;
  if (!owner || owner.length > 100 || !reason || reason.length > 1000)
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagMetadataInvalid' });
  if (description && description.length > 500)
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagMetadataInvalid' });
  if (!Number.isInteger(input.rolloutBps) || input.rolloutBps < 0 || input.rolloutBps > 10_000)
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagRolloutInvalid' });

  const environments = unique(input.environments, 3);
  if (
    !environments.length ||
    environments.some((value) => !['development', 'test', 'production'].includes(value))
  )
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagEnvironmentInvalid' });

  const authStates = unique(input.authStates, 2);
  if (
    !authStates.length ||
    authStates.some((value) => !['anonymous', 'authenticated'].includes(value))
  )
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagAuthStateInvalid' });

  const routePrefixes = unique(input.routePrefixes.map(normalizePathPrefix), 50);
  const surfaces = unique(
    input.surfaces.map((value) => value.trim()),
    50,
  );
  if (surfaces.some((value) => !SURFACE.test(value)))
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagSurfaceInvalid' });

  const targetCustomerIds = unique(input.targetCustomerIds, 500);
  const denyCustomerIds = unique(input.denyCustomerIds, 500);
  const targetSessionIds = unique(input.targetSessionIds, 500);
  const denySessionIds = unique(input.denySessionIds, 500);
  const targetAnonymousIds = unique(input.targetAnonymousIds, 500);
  const denyAnonymousIds = unique(input.denyAnonymousIds, 500);
  for (const id of [
    ...targetCustomerIds,
    ...denyCustomerIds,
    ...targetSessionIds,
    ...denySessionIds,
    ...targetAnonymousIds,
    ...denyAnonymousIds,
  ])
    if (!UUID.test(id))
      throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagTargetInvalid' });

  const startsAt = instant(input.startsAt);
  const endsAt = instant(input.endsAt);
  if (startsAt && endsAt && startsAt >= endsAt)
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagWindowInvalid' });

  return {
    enabled: input.enabled,
    description,
    owner,
    reason,
    rolloutBps: input.rolloutBps,
    environments,
    routePrefixes,
    surfaces,
    authStates,
    targetCustomerIds,
    denyCustomerIds,
    targetSessionIds,
    denySessionIds,
    targetAnonymousIds,
    denyAnonymousIds,
    startsAt,
    endsAt,
  };
}

function view(row: FeatureFlagRow): Schemas['FeatureFlagAdminView'] {
  return {
    id: row.id,
    key: row.flag_key,
    version: row.version,
    enabled: row.enabled,
    description: row.description,
    owner: row.owner,
    reason: row.reason,
    rolloutBps: row.rollout_bps,
    environments: row.environments,
    routePrefixes: row.route_prefixes,
    surfaces: row.surfaces,
    authStates: row.auth_states,
    targetCustomerIds: row.target_customer_ids,
    denyCustomerIds: row.deny_customer_ids,
    targetSessionIds: row.target_session_ids,
    denySessionIds: row.deny_session_ids,
    targetAnonymousIds: row.target_anonymous_ids,
    denyAnonymousIds: row.deny_anonymous_ids,
    startsAt: row.starts_at?.toISOString() ?? null,
    endsAt: row.ends_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const selectFlag = sql<FeatureFlagRow>`
  select id,flag_key,version::text,enabled,description,owner,reason,rollout_bps,
    environments,route_prefixes,surfaces,auth_states,
    target_customer_ids,deny_customer_ids,target_session_ids,deny_session_ids,
    target_anonymous_ids,deny_anonymous_ids,starts_at,ends_at,created_at,updated_at
  from feature_flag
`;

export async function getFlag(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['FeatureFlagAdminView']> {
  const row = requiredRow(
    (await sql<FeatureFlagRow>`${selectFlag} where id=${id}`.execute(tx)).rows[0],
  );
  return view(row);
}

export async function listFlags(tx: TransactionContext): Promise<Schemas['FeatureFlagAdminList']> {
  const rows = (
    await sql<FeatureFlagRow>`${selectFlag} order by flag_key asc limit 500`.execute(tx)
  ).rows;
  return { items: rows.map(view) };
}

export async function createFlag(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['FeatureFlagCreate'],
): Promise<Schemas['FeatureFlagAdminView']> {
  const key = input.key.trim();
  if (!FLAG_KEY.test(key))
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagKeyInvalid' });
  if (isOperationalKillSwitch(key))
    throw new DomainError('Conflict', { reasonCode: 'OperationalKillSwitchReserved' });
  const value = normalizedWrite(input);
  const id = randomUUID();
  const inserted = await sql<{ id: string }>`
    insert into feature_flag(
      id,flag_key,enabled,description,owner,reason,rollout_bps,environments,route_prefixes,
      surfaces,auth_states,target_customer_ids,deny_customer_ids,target_session_ids,
      deny_session_ids,target_anonymous_ids,deny_anonymous_ids,starts_at,ends_at,
      created_by,created_by_service_code,updated_by,updated_by_service_code
    ) values(
      ${id},${key},${value.enabled},${value.description},${value.owner},${value.reason},
      ${value.rolloutBps},${value.environments}::text[],${value.routePrefixes}::text[],
      ${value.surfaces}::text[],${value.authStates}::text[],
      ${value.targetCustomerIds}::uuid[],${value.denyCustomerIds}::uuid[],
      ${value.targetSessionIds}::uuid[],${value.denySessionIds}::uuid[],
      ${value.targetAnonymousIds}::uuid[],${value.denyAnonymousIds}::uuid[],
      ${value.startsAt},${value.endsAt},
      ${actor.principalId},${actor.serviceCode},${actor.principalId},${actor.serviceCode}
    )
    on conflict(flag_key) do nothing
    returning id
  `.execute(tx);
  if (!inserted.rows[0]) throw new DomainError('Conflict', { reasonCode: 'FeatureFlagKeyExists' });
  await audit(tx, actor, 'feature_flag.create', 'FeatureFlag', id, ['configuration'], value.reason);
  return getFlag(tx, id);
}

export async function updateFlag(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['FeatureFlagUpdate'],
): Promise<Schemas['FeatureFlagAdminView']> {
  const current = requiredRow(
    (
      await sql<{ version: string; flag_key: string }>`
        select version::text,flag_key from feature_flag where id=${id} for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (isOperationalKillSwitch(current.flag_key))
    throw new DomainError('Conflict', { reasonCode: 'OperationalKillSwitchManagedSeparately' });
  const value = normalizedWrite(input);
  await sql`
    update feature_flag set
      enabled=${value.enabled},description=${value.description},owner=${value.owner},
      reason=${value.reason},rollout_bps=${value.rolloutBps},
      environments=${value.environments}::text[],route_prefixes=${value.routePrefixes}::text[],
      surfaces=${value.surfaces}::text[],auth_states=${value.authStates}::text[],
      target_customer_ids=${value.targetCustomerIds}::uuid[],
      deny_customer_ids=${value.denyCustomerIds}::uuid[],
      target_session_ids=${value.targetSessionIds}::uuid[],
      deny_session_ids=${value.denySessionIds}::uuid[],
      target_anonymous_ids=${value.targetAnonymousIds}::uuid[],
      deny_anonymous_ids=${value.denyAnonymousIds}::uuid[],
      starts_at=${value.startsAt},ends_at=${value.endsAt},
      version=version+1,updated_at=now(),updated_by=${actor.principalId},
      updated_by_service_code=${actor.serviceCode}
    where id=${id}
  `.execute(tx);
  await audit(tx, actor, 'feature_flag.update', 'FeatureFlag', id, ['configuration'], value.reason);
  return getFlag(tx, id);
}

export async function operationalKillSwitchActive(
  tx: TransactionContext,
  key: OperationalKillSwitchKey,
): Promise<boolean> {
  const row = (
    await sql<{ enabled: boolean }>`
      select enabled from feature_flag where flag_key=${key}
    `.execute(tx)
  ).rows[0];
  return row?.enabled ?? false;
}

export async function setOperationalKillSwitch(
  tx: TransactionContext,
  actor: Actor,
  key: string,
  expected: string | undefined,
  input: Schemas['OperationalKillSwitchWrite'],
): Promise<Schemas['FeatureFlagAdminView']> {
  if (!isOperationalKillSwitch(key))
    throw new DomainError('ValidationError', { reasonCode: 'OperationalKillSwitchInvalid' });
  const reason = input.reason.trim();
  if (!reason || reason.length > 1000)
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagMetadataInvalid' });
  const current = requiredRow(
    (
      await sql<{ id: string; version: string }>`
        select id,version::text from feature_flag where flag_key=${key} for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  await sql`
    update feature_flag set
      enabled=${input.active},reason=${reason},version=version+1,updated_at=now(),
      updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode}
    where id=${current.id}
  `.execute(tx);
  await audit(
    tx,
    actor,
    input.active ? 'feature_flag.kill_switch.activate' : 'feature_flag.kill_switch.deactivate',
    'FeatureFlag',
    current.id,
    ['enabled'],
    reason,
  );
  return getFlag(tx, current.id);
}

function pathMatches(path: string, prefixes: readonly string[]): boolean {
  if (!prefixes.length) return true;
  const normalized = path === '/' || path.endsWith('/') ? path : path + '/';
  return prefixes.some((prefix) => prefix === '/' || normalized.startsWith(prefix));
}

function bucket(
  securityKey: Buffer,
  flagKey: string,
  _version: string,
  kind: 'customer' | 'anonymous',
  subject: string,
): number {
  // Rollout cohort must survive configuration version bumps. Retain the original
  // version-1 bucket for backward-compatible assignments on initial flags.
  const digest = createHmac('sha256', securityKey)
    .update('feature-flag-bucket-v1\0' + flagKey + '\0' + '1' + '\0' + kind + '\0' + subject)
    .digest();
  return digest.readUInt32BE(0) % 10_000;
}

function deterministicEventId(key: Buffer, value: string): string {
  const bytes = Buffer.from(
    createHmac('sha256', key)
      .update('feature-flag-exposure-v1\0' + value)
      .digest()
      .subarray(0, 16),
  );
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return (
    hex.slice(0, 8) +
    '-' +
    hex.slice(8, 12) +
    '-' +
    hex.slice(12, 16) +
    '-' +
    hex.slice(16, 20) +
    '-' +
    hex.slice(20)
  );
}

type Evaluation = {
  value: boolean;
  reason: Schemas['FeatureFlagEvaluation']['reason'];
  expose: boolean;
  subjectKind: 'customer' | 'anonymous';
  subjectId: string;
};

function evaluateOne(
  row: FeatureFlagRow,
  environment: Environment,
  securityKey: Buffer,
  subject: FeatureSubject,
  path: string,
  surface: string,
  now: Date,
): Evaluation {
  const authenticated = Boolean(subject.customerId);
  const subjectKind = authenticated ? 'customer' : 'anonymous';
  const subjectId = subject.customerId ?? subject.anonymousId;
  if (!row.enabled)
    return { value: false, reason: 'disabled', expose: false, subjectKind, subjectId };
  if (!row.environments.includes(environment))
    return { value: false, reason: 'environment', expose: false, subjectKind, subjectId };
  if (row.starts_at && now < row.starts_at)
    return { value: false, reason: 'window', expose: false, subjectKind, subjectId };
  if (row.ends_at && now >= row.ends_at)
    return { value: false, reason: 'window', expose: false, subjectKind, subjectId };
  if (!pathMatches(path, row.route_prefixes))
    return { value: false, reason: 'route', expose: false, subjectKind, subjectId };
  if (row.surfaces.length && !row.surfaces.includes(surface))
    return { value: false, reason: 'surface', expose: false, subjectKind, subjectId };
  const authState = authenticated ? 'authenticated' : 'anonymous';
  if (!row.auth_states.includes(authState))
    return { value: false, reason: 'auth_state', expose: false, subjectKind, subjectId };

  if (
    row.deny_session_ids.includes(subject.sessionId) ||
    (authenticated && row.deny_customer_ids.includes(subject.customerId!)) ||
    (!authenticated && row.deny_anonymous_ids.includes(subject.anonymousId))
  )
    return { value: false, reason: 'deny', expose: false, subjectKind, subjectId };

  if (authenticated && row.target_customer_ids.includes(subject.customerId!))
    return { value: true, reason: 'customer_target', expose: true, subjectKind, subjectId };
  if (row.target_session_ids.includes(subject.sessionId))
    return { value: true, reason: 'session_target', expose: true, subjectKind, subjectId };
  if (!authenticated && row.target_anonymous_ids.includes(subject.anonymousId))
    return { value: true, reason: 'anonymous_target', expose: true, subjectKind, subjectId };

  const value =
    bucket(securityKey, row.flag_key, row.version, subjectKind, subjectId) < row.rollout_bps;
  return {
    value,
    reason: 'rollout',
    expose: row.rollout_bps > 0,
    subjectKind,
    subjectId,
  };
}

function overrideMap(value: unknown, environment: Environment): Map<string, boolean> {
  if (value === undefined) return new Map();
  if (environment === 'production')
    throw new DomainError('PermissionDenied', { reasonCode: 'FeatureFlagOverrideForbidden' });
  if (typeof value !== 'string' || value.length > 2048)
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagOverrideInvalid' });
  const result = new Map<string, boolean>();
  for (const item of value.split(',')) {
    const [key, raw, ...rest] = item.split('=');
    if (rest.length || !key || !FLAG_KEY.test(key) || !['true', 'false'].includes(raw ?? ''))
      throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagOverrideInvalid' });
    if (result.has(key))
      throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagOverrideInvalid' });
    result.set(key, raw === 'true');
  }
  return result;
}

async function recordExposure(
  tx: TransactionContext,
  securityKey: Buffer,
  row: FeatureFlagRow,
  subject: FeatureSubject,
  evaluation: Evaluation,
  path: string,
  surface: string,
): Promise<void> {
  const eventId = deterministicEventId(
    securityKey,
    [
      row.id,
      row.version,
      subject.sessionId,
      surface,
      path,
      evaluation.subjectKind,
      evaluation.subjectId,
    ].join('|'),
  );
  await sql`
    insert into feature_flag_exposure(
      id,flag_id,flag_version,variant,session_id,path,surface,subject_kind,evaluation_reason
    ) values(
      ${eventId},${row.id},${row.version}::bigint,
      ${evaluation.value ? 'treatment' : 'control'},${subject.sessionId},${path},${surface},
      ${evaluation.subjectKind},${evaluation.reason}
    )
    on conflict(id) do nothing
  `.execute(tx);
}

export async function evaluateFlags(
  tx: TransactionContext,
  environment: Environment,
  securityKey: Buffer,
  subject: FeatureSubject,
  query: Record<string, unknown>,
): Promise<Schemas['FeatureFlagEvaluationResponse']> {
  const keysRaw = query['keys'];
  const pathRaw = query['path'];
  const surfaceRaw = query['surface'];
  if (
    typeof keysRaw !== 'string' ||
    typeof pathRaw !== 'string' ||
    typeof surfaceRaw !== 'string' ||
    !pathRaw.startsWith('/') ||
    pathRaw.length > 1000 ||
    pathRaw.includes('?') ||
    pathRaw.includes('#') ||
    !SURFACE.test(surfaceRaw)
  )
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagEvaluationInvalid' });
  const keys = [...new Set(keysRaw.split(',').map((key) => key.trim()))];
  if (!keys.length || keys.length > 50 || keys.some((key) => !FLAG_KEY.test(key)))
    throw new DomainError('ValidationError', { reasonCode: 'FeatureFlagKeyInvalid' });

  const overrides = overrideMap(query['override'], environment);
  const rows = (
    await sql<FeatureFlagRow>`
      ${selectFlag}
      where flag_key in (${sql.join(keys)})
    `.execute(tx)
  ).rows;
  const byKey = new Map(rows.map((row) => [row.flag_key, row]));
  const now = new Date();
  const flags: Schemas['FeatureFlagEvaluation'][] = [];

  for (const key of keys) {
    const override = overrides.get(key);
    const row = byKey.get(key);
    if (override !== undefined) {
      flags.push({ key, value: override, version: row?.version ?? null, reason: 'override' });
      continue;
    }
    if (!row) {
      flags.push({ key, value: false, version: null, reason: 'missing' });
      continue;
    }
    const evaluation = evaluateOne(
      row,
      environment,
      securityKey,
      subject,
      pathRaw,
      surfaceRaw,
      now,
    );
    flags.push({ key, value: evaluation.value, version: row.version, reason: evaluation.reason });
    if (evaluation.expose && !isOperationalKillSwitch(row.flag_key))
      await recordExposure(tx, securityKey, row, subject, evaluation, pathRaw, surfaceRaw);
  }
  return { flags, measurementSessionId: subject.sessionId };
}

export function deterministicRolloutBucket(
  securityKey: Buffer,
  flagKey: string,
  version: string,
  kind: 'customer' | 'anonymous',
  subject: string,
): number {
  return bucket(securityKey, flagKey, version, kind, subject);
}
