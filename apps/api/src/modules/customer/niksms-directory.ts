import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { normalizeIranMobile } from '../../foundation/locale-input.js';
import {
  writeTransaction,
  type Database,
  type TransactionContext,
} from '../../foundation/transaction.js';

export interface ContactGroup {
  id: number;
  name: string;
}
export interface DirectoryMember {
  mobile: string;
  fullName?: string | null;
}
export interface ContactDirectory {
  listGroups(): Promise<readonly ContactGroup[]>;
  listMembers(groupId: number): Promise<readonly DirectoryMember[]>;
  createMember(groupId: number, member: DirectoryMember): Promise<void>;
}
export const directoryName = 'دارومارکت';

function isContactGroups(value: unknown): value is readonly ContactGroup[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        'id' in item &&
        typeof item.id === 'number' &&
        Number.isSafeInteger(item.id) &&
        'name' in item &&
        typeof item.name === 'string',
    )
  );
}

function isDirectoryMembers(value: unknown): value is readonly DirectoryMember[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        'mobile' in item &&
        typeof item.mobile === 'string' &&
        (!('fullName' in item) || item.fullName === null || typeof item.fullName === 'string'),
    )
  );
}

export async function ensureDirectoryMember(
  directory: ContactDirectory,
  rawPhone: string,
  rawName: string | null | undefined,
): Promise<'existing' | 'created'> {
  const mobile = normalizeIranMobile(rawPhone);
  // Do not manufacture a contact name when the customer has not provided one.
  const fullName = rawName?.trim().replace(/\s+/g, ' ') || undefined;
  if (fullName && fullName.length > 300) throw new Error('invalid_contact_name');
  const groups = await directory.listGroups();
  if (!isContactGroups(groups)) throw new Error('invalid_directory_response');
  const matches = groups.filter((group) => group.name.trim() === directoryName);
  if (matches.length !== 1 || !Number.isSafeInteger(matches[0]?.id) || matches[0]!.id <= 0)
    throw new Error('directory_not_unique_or_missing');
  const groupId = matches[0]!.id;
  const members = await directory.listMembers(groupId);
  // A complete list is required before insertion to avoid duplicates.
  if (!isDirectoryMembers(members)) throw new Error('incomplete_directory_members');
  for (const member of members) {
    if (typeof member.mobile !== 'string') throw new Error('invalid_directory_member');
    // Foreign or invalid provider contacts do not obstruct a verified Iranian number.
    try {
      if (normalizeIranMobile(member.mobile) === mobile) return 'existing';
    } catch {
      continue;
    }
  }
  await directory.createMember(groupId, fullName ? { mobile, fullName } : { mobile });
  return 'created';
}

/** Best-effort enqueue. A missing migration or queue failure must not roll back OTP login. */
export async function queueContactSync(tx: TransactionContext, customerId: string): Promise<void> {
  await sql`savepoint niksms_enqueue`.execute(tx);
  try {
    await sql`
      insert into niksms_contact_sync(customer_id) values(${customerId})
      on conflict(customer_id) do update set
        state='pending',revision=niksms_contact_sync.revision+1,attempts=0,
        next_attempt_at=now(),lease_token=null,lease_until=null,last_error_code=null,updated_at=now()
    `.execute(tx);
    await sql`release savepoint niksms_enqueue`.execute(tx);
  } catch {
    // A PostgreSQL statement error aborts its subtransaction, not the customer's login.
    await sql`rollback to savepoint niksms_enqueue`.execute(tx);
    await sql`release savepoint niksms_enqueue`.execute(tx);
    console.warn('niksms_contact_sync_enqueue_failed');
  }
}

type Claim = { customer_id: string; revision: string; lease_token: string };
type Profile = {
  phone: string | null;
  display_name: string | null;
  status: string;
  principal_status: string;
};

async function claimBatch(
  db: Database,
  limit: number,
  allowedPhone: string | null,
): Promise<Claim[]> {
  return writeTransaction(db, async (tx) => {
    // A worker crash after the final leased attempt must not leave jobs stranded.
    await sql`
      update niksms_contact_sync
      set state='failed',lease_token=null,lease_until=null,
        last_error_code='attempts_exhausted',updated_at=now()
      where attempts>=6 and ((state='pending' and next_attempt_at<=now())
        or (state='leased' and lease_until<=now()))
        and (${allowedPhone}::text is null or exists (
          select 1 from customer_profile p
          where p.principal_id=niksms_contact_sync.customer_id and p.phone=${allowedPhone}
        ))
    `.execute(tx);
    const rows = (
      await sql<{ customer_id: string; revision: string }>`
      select customer_id,revision::text
      from niksms_contact_sync
      where ((state='pending' and next_attempt_at<=now())
          or (state='leased' and lease_until<=now()))
        and attempts<6
        and (${allowedPhone}::text is null or exists (
          select 1 from customer_profile p
          where p.principal_id=niksms_contact_sync.customer_id and p.phone=${allowedPhone}
        ))
      order by next_attempt_at,customer_id
      for update skip locked limit ${limit}
    `.execute(tx)
    ).rows;
    const claims: Claim[] = [];
    for (const row of rows) {
      const lease = randomUUID();
      await sql`
        update niksms_contact_sync
        set state='leased',lease_token=${lease},lease_until=now()+interval '90 seconds',
          attempts=attempts+1,updated_at=now()
        where customer_id=${row.customer_id}
      `.execute(tx);
      claims.push({ customer_id: row.customer_id, revision: row.revision, lease_token: lease });
    }
    return claims;
  });
}

async function finalize(
  db: Database,
  claim: Claim,
  state: 'synced' | 'waiting_profile' | 'pending' | 'failed',
  errorCode: string | null,
): Promise<void> {
  await sql`
    update niksms_contact_sync set state=${state},lease_token=null,lease_until=null,
      last_checked_at=case when ${state}='synced' then now() else last_checked_at end,
      last_error_code=${errorCode},updated_at=now(),
      next_attempt_at=case when ${state}='pending' then now()+
        (least(3600, 30*power(2,least(attempts,6))) * interval '1 second')
        else next_attempt_at end
    where customer_id=${claim.customer_id} and revision=${claim.revision}::bigint
      and lease_token=${claim.lease_token}::uuid and state='leased'
  `.execute(db);
}

export async function dispatchDirectoryContacts(
  db: Database,
  directory: ContactDirectory,
  batchSize = 8,
  allowedPhone: string | null = null,
): Promise<number> {
  if (allowedPhone !== null && !/^09[0-9]{9}$/.test(allowedPhone))
    throw new Error('niksms_invalid_test_mobile');
  const jobs = await claimBatch(db, Math.max(1, Math.min(batchSize, 25)), allowedPhone);
  for (const claim of jobs) {
    try {
      const profile = (
        await sql<Profile>`
        select p.phone,p.display_name,p.status,ip.status principal_status
        from customer_profile p join identity_principal ip on ip.id=p.principal_id
        where p.principal_id=${claim.customer_id}
      `.execute(db)
      ).rows[0];
      if (!profile || profile.status !== 'active' || profile.principal_status !== 'active') {
        await finalize(db, claim, 'failed', 'customer_inactive');
      } else if (!profile.phone) {
        await finalize(db, claim, 'waiting_profile', 'mobile_missing');
      } else {
        await ensureDirectoryMember(directory, profile.phone, profile.display_name);
        await finalize(db, claim, 'synced', null);
      }
    } catch {
      // Fixed codes only: never log provider responses or contact PII.
      const count =
        (
          await sql<{ attempts: number }>`
        select attempts from niksms_contact_sync where customer_id=${claim.customer_id}
          and revision=${claim.revision}::bigint and lease_token=${claim.lease_token}::uuid
      `.execute(db)
        ).rows[0]?.attempts ?? 6;
      await finalize(db, claim, count >= 6 ? 'failed' : 'pending', 'contact_sync_failed');
    }
  }
  return jobs.length;
}
