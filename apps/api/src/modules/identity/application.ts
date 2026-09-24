import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { SecurityConfig } from '../../config/security.js';
import { DomainError, requiredRow } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import {
  serviceActor,
  writeTransaction,
  type Actor,
  type Database,
  type TransactionContext,
} from '../../foundation/transaction.js';
import {
  decrypt,
  encrypt,
  hash,
  opaque,
  passwordVerifier,
  same,
  verifyPassword,
  verifyTotp,
} from './crypto.js';
import { permissions, roleTemplates } from './permissions.js';

export interface BrowserProof {
  cookie: string;
  csrf: string;
  origin: string;
  network: string;
  requestId: string;
}
export interface StaffContext {
  actor: Actor;
  capabilities: string[];
  sessionId: string;
  principalId: string;
  expiresAt: string;
  proofStrength: 'password' | 'password_totp';
}
const staffCookie = '__Host-daromarket_staff';
const preauthCookie = '__Host-daromarket_staff_preauth';
function token(cookie: string, name: string): string {
  const matches = cookie
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.startsWith(name + '='));
  if (matches.length !== 1) return '';
  const value = matches[0]!.slice(name.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : '';
}
export function cookieHeader(name: 'staff' | 'preauth', value: string, age: number): string {
  return (
    (name === 'staff' ? staffCookie : preauthCookie) +
    '=' +
    value +
    '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' +
    age
  );
}
export function requireBrowserOrigin(proof: BrowserProof, config: SecurityConfig): void {
  if (proof.origin !== config.adminOrigin) throw new DomainError('PermissionDenied');
}
export async function rateLimit(
  db: Database,
  key: Buffer,
  scope: string,
  subject: string,
  maximum: number,
): Promise<void> {
  const result = await sql<{
    attempts: number;
  }>`insert into identity_rate_limit(scope_code,subject_hash,window_start,attempts)
    values(${scope},${hash(key, scope, subject)},clock_timestamp(),1)
    on conflict(scope_code,subject_hash) do update set
      attempts=case when identity_rate_limit.window_start < clock_timestamp()-interval '15 minutes' then 1 else identity_rate_limit.attempts+1 end,
      window_start=case when identity_rate_limit.window_start < clock_timestamp()-interval '15 minutes' then clock_timestamp() else identity_rate_limit.window_start end
    returning attempts`.execute(db);
  if (result.rows[0]!.attempts > maximum)
    throw new DomainError('RateLimited', { retryAfterSeconds: 900 });
}
export async function authorize(
  tx: TransactionContext,
  config: SecurityConfig,
  proof: BrowserProof,
  required: readonly string[],
  unsafe: boolean,
): Promise<StaffContext> {
  requiredRow(
    (
      await sql<{
        id: string;
      }>`select id from authorization_revision where scope_code='staff' for share`.execute(tx)
    ).rows[0],
  );
  const session = (
    await sql<{
      id: string;
      principal_id: string;
      absolute_expires_at: Date;
      csrf_secret_hash: Buffer;
      proof_strength: 'password' | 'password_totp';
    }>`
    select s.id,s.principal_id,s.absolute_expires_at,s.csrf_secret_hash,s.proof_strength from identity_session s
    join identity_principal p on p.id=s.principal_id and p.realm=s.realm
    join admin_user u on u.principal_id=p.id and u.principal_realm='staff'
    where s.token_hash=${hash(config.key, 'session', token(proof.cookie, staffCookie))} and s.realm='staff'
    and s.revoked_at is null and s.absolute_expires_at>now() and s.idle_expires_at>now()
    and p.status='active' and u.status='active' for update of s`.execute(tx)
  ).rows[0];
  if (!session || (config.staffTotpRequired && session.proof_strength !== 'password_totp'))
    throw new DomainError('AuthenticationRequired');
  if (unsafe) {
    requireBrowserOrigin(proof, config);
    if (!same(session.csrf_secret_hash, hash(config.key, 'csrf', proof.csrf)))
      throw new DomainError('PermissionDenied');
  }
  const codes = (
    await sql<{ code: string }>`select distinct p.code from admin_user u
    join admin_user_role ur on ur.admin_user_id=u.id join admin_role r on r.id=ur.role_id and r.status='active'
    join role_permission rp on rp.role_id=r.id join permission p on p.id=rp.permission_id where u.principal_id=${session.principal_id}`.execute(
      tx,
    )
  ).rows
    .map((r) => r.code)
    .filter((c) => permissions.some((p) => p === c));
  if (required.some((code) => !codes.includes(code))) throw new DomainError('PermissionDenied');
  await sql`update identity_session set idle_expires_at=least(absolute_expires_at,now()+interval '20 minutes'),updated_at=now() where id=${session.id}`.execute(
    tx,
  );
  return {
    actor: {
      principalId: session.principal_id,
      serviceCode: null,
      requestId: proof.requestId,
      operationId: randomUUID(),
    },
    capabilities: codes,
    sessionId: session.id,
    principalId: session.principal_id,
    expiresAt: session.absolute_expires_at.toISOString(),
    proofStrength: session.proof_strength,
  };
}
function sessionView(context: StaffContext): Schemas['SessionView'] {
  return {
    principalId: context.principalId,
    realm: 'staff',
    expiresAt: context.expiresAt,
    proofStrength: context.proofStrength,
    capabilities: context.capabilities,
  };
}
export function identityApplication(db: Database, config: SecurityConfig) {
  const dummy = passwordVerifier(opaque());
  async function preauth(tx: TransactionContext, proof: BrowserProof) {
    requireBrowserOrigin(proof, config);
    const row = (
      await sql<{ id: string }>`select id from identity_preauth
      where token_hash=${hash(config.key, 'preauth', token(proof.cookie, preauthCookie))} and realm='staff' and consumed_at is null and expires_at>now()
      and csrf_secret_hash=${hash(config.key, 'csrf', proof.csrf)} for update`.execute(tx)
    ).rows[0];
    if (!row) throw new DomainError('PermissionDenied');
    return row.id;
  }
  return {
    csrf: async (proof: BrowserProof) => {
      await rateLimit(db, config.key, 'csrf.network', proof.network, 120);
      const csrfToken = opaque();
      return writeTransaction(db, async (tx) => {
        if (token(proof.cookie, staffCookie)) {
          try {
            const context = await authorize(tx, config, proof, [], false);
            await sql`update identity_session set csrf_secret_hash=${hash(config.key, 'csrf', csrfToken)} where id=${context.sessionId}`.execute(
              tx,
            );
            return { body: { csrfToken, expiresAt: context.expiresAt }, cookies: [] as string[] };
          } catch (error) {
            if (!(error instanceof DomainError) || error.code !== 'AuthenticationRequired')
              throw error;
          }
        }
        const secret = opaque();
        const id = randomUUID();
        const result = await sql<{
          expires_at: Date;
        }>`insert into identity_preauth(id,realm,token_hash,csrf_secret_hash,expires_at)
          values(${id},'staff',${hash(config.key, 'preauth', secret)},${hash(config.key, 'csrf', csrfToken)},now()+interval '15 minutes') returning expires_at`.execute(
          tx,
        );
        return {
          body: { csrfToken, expiresAt: result.rows[0]!.expires_at.toISOString() },
          cookies: [cookieHeader('preauth', secret, 900)],
        };
      });
    },
    challenge: async (proof: BrowserProof, input: Schemas['StaffLoginRequest']) => {
      requireBrowserOrigin(proof, config);
      const normalized = input.identifier.trim().toLowerCase();
      await rateLimit(db, config.key, 'login.network', proof.network, 40);
      await rateLimit(db, config.key, 'login.subject', normalized, 5);
      const lookup = hash(config.key, 'staff-identifier-v1', normalized);
      const entry = (
        await sql<{
          principal_id: string;
          verifier: Buffer;
          factor_id: string;
        }>`select i.principal_id,c.verifier,f.id as factor_id from identity_identifier i
        join identity_principal p on p.id=i.principal_id and p.status='active'
        join admin_user u on u.principal_id=p.id and u.status='active'
        join identity_credential c on c.principal_id=p.id and c.revoked_at is null
        join identity_mfa_factor f on f.principal_id=p.id and f.enrolled_at is not null and f.revoked_at is null
        where i.realm='staff' and i.normalized_lookup_hash=${lookup}`.execute(db)
      ).rows[0];
      const valid = await verifyPassword(input.password, entry?.verifier ?? (await dummy));
      return writeTransaction(db, async (tx) => {
        const preauthId = await preauth(tx, proof);
        const challengeId = randomUUID();
        const expiresAt = (
          await sql<{ v: Date }>`select now()+interval '5 minutes' as v`.execute(tx)
        ).rows[0]!.v.toISOString();
        if (valid && entry) {
          await sql`insert into identity_challenge(id,principal_id,realm,purpose,preauth_id,mfa_factor_id,subject_lookup_hash,expires_at)
            values(${challengeId},${entry.principal_id},'staff','staff_login',${preauthId},${entry.factor_id},${lookup},${expiresAt})`.execute(
            tx,
          );
        }
        await audit(
          tx,
          { ...serviceActor('identity'), requestId: proof.requestId },
          'identity.password.checked',
          'IdentityPreauth',
          preauthId,
          ['proof_checked'],
        );
        return {
          challengeId,
          expiresAt,
          nextAction: config.staffTotpRequired
            ? ('verify_totp' as const)
            : ('complete_password_login' as const),
        };
      });
    },
    verify: async (proof: BrowserProof, input: Schemas['StaffVerifyRequest']) => {
      requireBrowserOrigin(proof, config);
      await rateLimit(
        db,
        config.key,
        config.staffTotpRequired ? 'totp.network' : 'login.complete.network',
        proof.network,
        40,
      );
      const result = await writeTransaction(db, async (tx) => {
        await sql`select id from authorization_revision where scope_code='staff' for share`.execute(
          tx,
        );
        const preauthId = await preauth(tx, proof);
        const row = (
          await sql<{
            principal_id: string;
            factor_id: string;
            encrypted_seed: Buffer;
            key_version: string;
            last_accepted_counter: string | null;
            time: Date;
          }>`select c.principal_id,f.id as factor_id,f.encrypted_seed,f.key_version,f.last_accepted_counter,now() as time
          from identity_challenge c join identity_mfa_factor f on f.id=c.mfa_factor_id and f.principal_id=c.principal_id
          join identity_principal p on p.id=c.principal_id and p.realm='staff' and p.status='active'
          join admin_user u on u.principal_id=p.id and u.status='active'
          where c.id=${input.challengeId} and c.preauth_id=${preauthId} and c.attempts<5 and c.consumed_at is null and c.expires_at>now()
          and f.revoked_at is null and f.enrolled_at is not null for update of c,f`.execute(tx)
        ).rows[0];
        if (!row) return null;
        await sql`update identity_challenge set attempts=attempts+1 where id=${input.challengeId}`.execute(
          tx,
        );
        if (config.staffTotpRequired) {
          if (row.key_version !== config.keyVersion) throw new DomainError('ServiceUnavailable');
          const counter = verifyTotp(
            decrypt(config.encryptionKey, 'totp:' + row.principal_id, row.encrypted_seed),
            input.totp ?? '',
            row.time,
            row.last_accepted_counter,
          );
          if (counter === null) return null;
          await sql`update identity_mfa_factor set last_accepted_counter=${counter.toString()},updated_at=now(),version=version+1 where id=${row.factor_id}`.execute(
            tx,
          );
        }
        await sql`update identity_challenge set consumed_at=now() where id=${input.challengeId}`.execute(
          tx,
        );
        await sql`update identity_preauth set consumed_at=now() where id=${preauthId}`.execute(tx);
        const secret = opaque();
        const csrf = opaque();
        const sessionId = randomUUID();
        const proofStrength = config.staffTotpRequired ? 'password_totp' : 'password';
        await sql`insert into identity_session(id,principal_id,realm,token_hash,csrf_secret_hash,issued_at,absolute_expires_at,idle_expires_at,proof_strength,proof_verified_at)
          values(${sessionId},${row.principal_id},'staff',${hash(config.key, 'session', secret)},${hash(config.key, 'csrf', csrf)},now(),now()+interval '8 hours',now()+interval '20 minutes',${proofStrength},now())`.execute(
          tx,
        );
        const context = await authorize(
          tx,
          config,
          { ...proof, cookie: staffCookie + '=' + secret },
          [],
          false,
        );
        await audit(tx, context.actor, 'identity.login', 'IdentitySession', sessionId, [
          'authenticated',
        ]);
        return {
          body: sessionView(context),
          cookies: [cookieHeader('staff', secret, 28800), cookieHeader('preauth', '', 0)],
        };
      });
      if (!result) throw new DomainError('AuthenticationRequired');
      return result;
    },
    session: async (proof: BrowserProof) =>
      writeTransaction(db, async (tx) =>
        sessionView(await authorize(tx, config, proof, [], false)),
      ),
    logout: async (proof: BrowserProof) =>
      writeTransaction(db, async (tx) => {
        requireBrowserOrigin(proof, config);
        let context: StaffContext;
        try {
          context = await authorize(tx, config, proof, [], true);
        } catch (error) {
          if (error instanceof DomainError && error.code === 'AuthenticationRequired')
            return { body: { revoked: true as const }, cookies: [cookieHeader('staff', '', 0)] };
          throw error;
        }
        await sql`update identity_session set revoked_at=now() where id=${context.sessionId}`.execute(
          tx,
        );
        await audit(tx, context.actor, 'identity.logout', 'IdentitySession', context.sessionId, [
          'revoked',
        ]);
        return { body: { revoked: true as const }, cookies: [cookieHeader('staff', '', 0)] };
      }),
  };
}

export interface ProvisionStaffInput {
  identifier: string;
  displayName: string;
  password: string;
  totpSeed: Buffer;
  enrollmentCode: string;
  roles: string[];
  additionalCapabilities: string[];
  grantScope: string[];
  reason: string;
}
export async function provisionStaff(
  db: Database,
  config: SecurityConfig,
  input: ProvisionStaffInput,
): Promise<string> {
  const identifier = input.identifier.trim().toLowerCase();
  if (
    !/^[a-z0-9][a-z0-9._-]{2,63}$/.test(identifier) ||
    !input.displayName.trim() ||
    !input.reason.trim() ||
    input.totpSeed.length < 20 ||
    input.roles.some((r) => !roleTemplates[r]) ||
    [...input.additionalCapabilities, ...input.grantScope].some(
      (c) => !permissions.some((p) => p === c),
    )
  )
    throw new DomainError('ValidationError');
  const verifier = await passwordVerifier(input.password);
  return writeTransaction(db, async (tx) => {
    requiredRow(
      (
        await sql<{
          id: string;
        }>`select id from authorization_revision where scope_code='staff' for update`.execute(tx)
      ).rows[0],
    );
    let counter: bigint | null = null;
    if (config.staffTotpRequired) {
      const time = (await sql<{ time: Date }>`select now() as time`.execute(tx)).rows[0]!.time;
      counter = verifyTotp(input.totpSeed, input.enrollmentCode, time, null);
      if (counter === null) throw new DomainError('AuthenticationRequired');
    }
    const principalId = randomUUID();
    const adminId = randomUUID();
    const actor = serviceActor('staff-provisioning');
    await sql`insert into identity_principal(id,realm,status) values(${principalId},'staff','active')`.execute(
      tx,
    );
    await sql`insert into identity_identifier(id,principal_id,realm,kind,normalized_lookup_hash,encrypted_value,verified_at,normalization_version)
      values(${randomUUID()},${principalId},'staff','staff_login',${hash(config.key, 'staff-identifier-v1', identifier)},
      ${encrypt(config.encryptionKey, 'identifier:' + principalId, Buffer.from(identifier))},now(),'staff-identifier-v1')`.execute(
      tx,
    );
    await sql`insert into identity_credential(id,principal_id,kind,verifier,algorithm_version) values(${randomUUID()},${principalId},'password',${verifier},'argon2id-v19-m65536-t3-p4')`.execute(
      tx,
    );
    await sql`insert into identity_mfa_factor(id,principal_id,kind,encrypted_seed,key_version,last_accepted_counter,enrolled_at)
      values(${randomUUID()},${principalId},'totp',${encrypt(config.encryptionKey, 'totp:' + principalId, input.totpSeed)},${config.keyVersion},${counter?.toString() ?? null},now())`.execute(
      tx,
    );
    await sql`insert into admin_user(id,principal_id,principal_realm,display_name,status,created_by_service_code,updated_by_service_code)
      values(${adminId},${principalId},'staff',${input.displayName},'active','staff-provisioning','staff-provisioning')`.execute(
      tx,
    );
    for (const role of input.roles)
      await sql`insert into admin_user_role(admin_user_id,role_id,assigned_by_service_code)
      select ${adminId},id,'staff-provisioning' from admin_role where code=${role} and status='active'`.execute(
        tx,
      );
    if (input.additionalCapabilities.length) {
      const roleId = randomUUID();
      await sql`insert into admin_role(id,code,name,status,created_by_service_code,updated_by_service_code)
        values(${roleId},${'explicit-' + adminId},'Explicit operational grant','active','staff-provisioning','staff-provisioning')`.execute(
        tx,
      );
      for (const code of input.additionalCapabilities)
        await sql`insert into role_permission(role_id,permission_id,assigned_by_service_code)
        select ${roleId},id,'staff-provisioning' from permission where code=${code}`.execute(tx);
      await sql`insert into admin_user_role(admin_user_id,role_id,assigned_by_service_code) values(${adminId},${roleId},'staff-provisioning')`.execute(
        tx,
      );
    }
    for (const code of input.grantScope)
      await sql`insert into admin_grant_scope(admin_user_id,permission_id,actor_service_code)
      select ${adminId},id,'staff-provisioning' from permission where code=${code}`.execute(tx);
    await audit(
      tx,
      actor,
      'staff.provision',
      'AdminUser',
      adminId,
      [
        'identity',
        'roles',
        'grant_scope',
        config.staffTotpRequired ? 'mfa_enrolled' : 'development_password_only',
      ],
      input.reason,
    );
    return principalId;
  });
}
export async function disableStaff(
  db: Database,
  principalId: string,
  reason: string,
): Promise<void> {
  if (!/^[a-f0-9-]{36}$/.test(principalId) || !reason.trim() || reason.length > 1000)
    throw new DomainError('ValidationError');
  await writeTransaction(db, async (tx) => {
    requiredRow(
      (
        await sql<{
          id: string;
        }>`select id from authorization_revision where scope_code='staff' for update`.execute(tx)
      ).rows[0],
    );
    const row = requiredRow(
      (
        await sql<{
          id: string;
        }>`select id from admin_user where principal_id=${principalId} for update`.execute(tx)
      ).rows[0],
    );
    await sql`update identity_principal set status='disabled',version=version+1,updated_at=now() where id=${principalId} and realm='staff'`.execute(
      tx,
    );
    await sql`update admin_user set status='disabled',version=version+1,updated_at=now(),updated_by=null,updated_by_service_code='staff-provisioning' where id=${row.id}`.execute(
      tx,
    );
    await sql`update identity_session set revoked_at=now(),updated_at=now() where principal_id=${principalId} and revoked_at is null`.execute(
      tx,
    );
    await sql`update authorization_revision set version=version+1,updated_at=now() where scope_code='staff'`.execute(
      tx,
    );
    await audit(
      tx,
      serviceActor('staff-provisioning'),
      'staff.disable',
      'AdminUser',
      row.id,
      ['status', 'sessions_revoked'],
      reason,
    );
  });
}
