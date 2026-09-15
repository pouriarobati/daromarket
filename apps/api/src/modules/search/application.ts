import { sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import type { TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requiredRow } from '../../foundation/domain-error.js';
export function normalizePersian(input: string): { primary: string; alternate: string } {
  if (
    input.length > 50000 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(input)
  )
    throw new DomainError('ValidationError');
  const primary = input
    .normalize('NFC')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x6f0 : 0x660)))
    .replace(/[A-Z]/g, (c) => c.toLowerCase())
    .replace(/\s+/gu, ' ')
    .trim();
  return { primary, alternate: primary.replaceAll('\u200c', ' ').replace(/\s+/gu, ' ').trim() };
}
export async function discoveryBarrier(tx: TransactionContext): Promise<void> {
  requiredRow(
    (
      await sql<{
        id: string;
      }>`select id from search_control where scope_code='public' for share`.execute(tx)
    ).rows[0],
  );
}
export async function projectProduct(
  tx: TransactionContext,
  input: {
    id: string;
    version: string;
    title: string;
    terms: string;
    routeId: string;
    visible: boolean;
    sourceVersions: Record<string, unknown>;
  },
): Promise<void> {
  const control = requiredRow(
    (
      await sql<{
        active_generation_id: string;
        building_generation_id: string | null;
      }>`select active_generation_id,building_generation_id from search_control where scope_code='public'`.execute(
        tx,
      )
    ).rows[0],
  );
  const title = normalizePersian(input.title),
    terms = normalizePersian(input.terms);
  await sql`insert into search_document(generation_id,resource_kind,resource_id,source_revision_vector,title_normalized,terms_normalized,terms_alternate,document_vector,route_id,visible)
    values(${control.active_generation_id},'product',${input.id},${JSON.stringify(input.sourceVersions)}::jsonb,${title.primary},${terms.primary},${terms.alternate},to_tsvector('simple',${terms.alternate}),${input.routeId},${input.visible})
    on conflict(generation_id,resource_kind,resource_id) do update set source_revision_vector=excluded.source_revision_vector,title_normalized=excluded.title_normalized,
    terms_normalized=excluded.terms_normalized,terms_alternate=excluded.terms_alternate,document_vector=excluded.document_vector,route_id=excluded.route_id,visible=excluded.visible`.execute(
    tx,
  );
  if (control.building_generation_id)
    await sql`insert into search_dirty_key(generation_id,resource_kind,resource_id,change_version)
    values(${control.building_generation_id},'product',${input.id},1) on conflict(generation_id,resource_kind,resource_id)
    do update set change_version=search_dirty_key.change_version+1,changed_at=now()`.execute(tx);
}
export async function provisionSearch(tx: TransactionContext): Promise<void> {
  const id = randomUUID();
  const exists = await sql`select id from search_control where scope_code='public'`.execute(tx);
  if (exists.rows.length) return;
  await sql`insert into search_generation(id,normalization_version,schema_version,state,activated_at) values(${id},'fa-retrieval-v1',1,'active',now())`.execute(
    tx,
  );
  await sql`insert into search_control(id,scope_code,active_generation_id) values(${randomUUID()},'public',${id})`.execute(
    tx,
  );
}
