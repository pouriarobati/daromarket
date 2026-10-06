import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { audit, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';

type DefinitionRow = {
  id: string;
  version: string;
  kind: Schemas['ProductPresentationDefinitionKind'];
  code: string;
  name: string;
  icon_key: Schemas['ProductPresentationIconKey'];
  value_mode: Schemas['ProductPresentationValueMode'];
  status: Schemas['ProductPresentationDefinitionStatus'];
  position: number;
  created_at: Date;
  updated_at: Date;
};

function normalizeName(value: string): string {
  const result = value.trim();
  if (
    !result ||
    result.length > 80 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/.test(result)
  )
    throw new DomainError('ValidationError');
  return result;
}

function view(row: DefinitionRow): Schemas['ProductPresentationDefinitionView'] {
  return {
    id: row.id,
    version: String(row.version),
    kind: row.kind,
    code: row.code,
    name: row.name,
    iconKey: row.icon_key,
    valueMode: row.value_mode,
    status: row.status,
    position: row.position,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function rowById(tx: TransactionContext, id: string, lock = false): Promise<DefinitionRow> {
  const suffix = lock ? sql` for update` : sql``;
  return requiredRow(
    (
      await sql<DefinitionRow>`
        select id,version::text version,kind,code,name,icon_key,value_mode,status,position,created_at,updated_at
        from product_presentation_definition
        where id=${id}${suffix}
      `.execute(tx)
    ).rows[0],
  );
}

export async function listDefinitions(
  tx: TransactionContext,
  query: Record<string, unknown>,
): Promise<Schemas['ProductPresentationDefinitionPage']> {
  const kind =
    query['kind'] === 'tag' || query['kind'] === 'fact' || query['kind'] === 'marketing_label'
      ? query['kind']
      : null;
  const status =
    query['status'] === 'active' || query['status'] === 'inactive' ? query['status'] : null;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const rows = (
    await sql<DefinitionRow>`
      select id,version::text version,kind,code,name,icon_key,value_mode,status,position,created_at,updated_at
      from product_presentation_definition
      where (${kind}::text is null or kind=${kind})
        and (${status}::text is null or status=${status})
        and (${q}='' or name ilike '%' || ${q} || '%' or code ilike '%' || ${q} || '%')
      order by
        case kind when 'tag' then 1 when 'fact' then 2 else 3 end,
        position asc,name asc,id asc
      limit 500
    `.execute(tx)
  ).rows;
  return { items: rows.map(view) };
}

export async function createDefinition(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ProductPresentationDefinitionCreate'],
): Promise<Schemas['ProductPresentationDefinitionView']> {
  const id = randomUUID();
  const name = normalizeName(input.name);
  const position =
    input.position ??
    Number(
      (
        await sql<{ next_position: number }>`
          select coalesce(max(position),0)::int+10 next_position
          from product_presentation_definition where kind=${input.kind}
        `.execute(tx)
      ).rows[0]?.next_position ?? 10,
    );
  try {
    await sql`
      insert into product_presentation_definition(
        id,kind,code,name,icon_key,value_mode,status,position,created_by,updated_by
      ) values(
        ${id},${input.kind},${input.code},${name},${input.iconKey},${input.valueMode},
        'active',${position},${actor.principalId},${actor.principalId}
      )
    `.execute(tx);
  } catch (error) {
    if ((error as { code?: string }).code === '23505')
      throw new DomainError('Conflict', { reasonCode: 'PresentationDefinitionAlreadyExists' });
    throw error;
  }
  await audit(
    tx,
    actor,
    'catalog.product-presentation-definition.create',
    'ProductPresentationDefinition',
    id,
    ['kind', 'code', 'name', 'iconKey', 'valueMode', 'position'],
  );
  return view(await rowById(tx, id));
}

export async function updateDefinition(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ProductPresentationDefinitionPatch'],
): Promise<Schemas['ProductPresentationDefinitionView']> {
  const before = await rowById(tx, id, true);
  requireVersion(before.version, expected);
  const name = input.name === undefined ? before.name : normalizeName(input.name);
  const iconKey = input.iconKey ?? before.icon_key;
  const valueMode = input.valueMode ?? before.value_mode;
  const status = input.status ?? before.status;
  const position = input.position ?? before.position;
  try {
    await sql`
      update product_presentation_definition
      set name=${name},icon_key=${iconKey},value_mode=${valueMode},status=${status},position=${position},
          version=version+1,updated_at=now(),updated_by=${actor.principalId}
      where id=${id}
    `.execute(tx);
  } catch (error) {
    if ((error as { code?: string }).code === '23505')
      throw new DomainError('Conflict', { reasonCode: 'PresentationDefinitionAlreadyExists' });
    throw error;
  }
  await audit(
    tx,
    actor,
    'catalog.product-presentation-definition.update',
    'ProductPresentationDefinition',
    id,
    Object.keys(input),
  );
  return view(await rowById(tx, id));
}
