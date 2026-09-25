import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { TransactionContext } from './transaction.js';
import { DomainError } from './domain-error.js';
import { hash, same } from '../modules/identity/crypto.js';
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ':' + canonicalJson(v))
        .join(',') +
      '}'
    );
  return JSON.stringify(value) ?? 'null';
}
export async function idempotent<T>(
  tx: TransactionContext,
  key: Buffer,
  principal: string,
  operation: string,
  token: string,
  request: unknown,
  work: () => Promise<T>,
  status = 200,
  realm: 'staff' | 'cart' | 'customer' = 'staff',
): Promise<{ value: T; replayed: boolean }> {
  if (!/^[\x21-\x7e]{16,128}$/.test(token)) throw new DomainError('ValidationError');
  const owner = hash(key, 'owner', principal),
    keyHash = hash(key, 'idempotency', token),
    digest = hash(key, 'request', canonicalJson(request));
  const id = randomUUID();
  const created = await sql<{
    id: string;
  }>`insert into idempotency_record(id,realm,owner_scope_hash,operation_code,key_hash,request_digest,state,expires_at)
    values(${id},${realm},${owner},${operation},${keyHash},${digest},'processing',now()+interval '24 hours')
    on conflict(realm,owner_scope_hash,operation_code,key_hash) do nothing returning id`.execute(
    tx,
  );
  if (!created.rows.length) {
    const existing = (
      await sql<{
        request_digest: Buffer;
        state: string;
        response_body: T;
      }>`select request_digest,state,response_body from idempotency_record
      where realm=${realm} and owner_scope_hash=${owner} and operation_code=${operation} and key_hash=${keyHash} for update`.execute(
        tx,
      )
    ).rows[0]!;
    if (!same(existing.request_digest, digest))
      throw new DomainError('IdempotencyConflict', { operationId: operation });
    if (existing.state !== 'completed') throw new DomainError('RequestInProgress');
    return { value: existing.response_body, replayed: true };
  }
  const result = await work();
  await sql`update idempotency_record set state='completed',response_status=${status},response_body=${JSON.stringify(result)}::jsonb,updated_at=now() where id=${id}`.execute(
    tx,
  );
  return { value: result, replayed: false };
}
