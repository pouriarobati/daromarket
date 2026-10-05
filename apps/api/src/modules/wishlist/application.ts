import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import { DomainError } from '../../foundation/domain-error.js';
import { hash, opaque } from '../identity/crypto.js';

type WishlistRow = {
  id: string;
  version: string;
  customer_id: string | null;
  anonymous_token_hash: Buffer | null;
};

const productionWishlistCookie = '__Host-daromarket_wishlist';
const localWishlistCookie = 'dm_wishlist';

export function wishlistCookieName(publicOrigin: string): string {
  return new URL(publicOrigin).protocol === 'https:'
    ? productionWishlistCookie
    : localWishlistCookie;
}

export function tokenFromCookie(cookieHeader: string, publicOrigin: string): string | null {
  const expected = wishlistCookieName(publicOrigin);
  const values: string[] = [];
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === expected) values.push(rest.join('='));
  }
  if (values.length !== 1) return null;
  return /^[A-Za-z0-9_-]{43}$/.test(values[0]!) ? values[0]! : null;
}

export function wishlistCookie(token: string, publicOrigin: string): string {
  const secure = new URL(publicOrigin).protocol === 'https:' ? '; Secure' : '';
  return `${wishlistCookieName(publicOrigin)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${365 * 86400}${secure}`;
}

export function clearedWishlistCookie(publicOrigin: string): string {
  const secure = new URL(publicOrigin).protocol === 'https:' ? '; Secure' : '';
  return `${wishlistCookieName(publicOrigin)}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function tokenDigest(key: Buffer, token: string): Buffer {
  return hash(key, 'wishlist-token-v1', token);
}

async function customerWishlist(
  tx: TransactionContext,
  customerId: string,
  create: boolean,
): Promise<WishlistRow | null> {
  let row =
    (
      await sql<WishlistRow>`
        select id,version::text,customer_id,anonymous_token_hash
        from wishlist where customer_id=${customerId}
      `.execute(tx)
    ).rows[0] ?? null;
  if (!row && create) {
    await sql`
      insert into wishlist(id,customer_id)
      values(${randomUUID()},${customerId})
      on conflict(customer_id) where customer_id is not null do nothing
    `.execute(tx);
    row =
      (
        await sql<WishlistRow>`
          select id,version::text,customer_id,anonymous_token_hash
          from wishlist where customer_id=${customerId}
        `.execute(tx)
      ).rows[0] ?? null;
  }
  return row;
}

async function anonymousWishlist(
  tx: TransactionContext,
  key: Buffer,
  token: string | null,
  create: boolean,
): Promise<{ row: WishlistRow | null; token: string | null; created: boolean }> {
  if (token) {
    const row =
      (
        await sql<WishlistRow>`
          select id,version::text,customer_id,anonymous_token_hash
          from wishlist where anonymous_token_hash=${tokenDigest(key, token)}
        `.execute(tx)
      ).rows[0] ?? null;
    if (row) return { row, token, created: false };
  }
  if (!create) return { row: null, token, created: false };
  const nextToken = opaque();
  const digest = tokenDigest(key, nextToken);
  const id = randomUUID();
  await sql`
    insert into wishlist(id,anonymous_token_hash)
    values(${id},${digest})
  `.execute(tx);
  return {
    row: { id, version: '1', customer_id: null, anonymous_token_hash: digest },
    token: nextToken,
    created: true,
  };
}

async function ownerWishlist(
  tx: TransactionContext,
  key: Buffer,
  token: string | null,
  customerId: string | null,
  create: boolean,
): Promise<{ row: WishlistRow | null; token: string | null; created: boolean }> {
  if (customerId)
    return { row: await customerWishlist(tx, customerId, create), token, created: false };
  return anonymousWishlist(tx, key, token, create);
}

async function visibleProductIds(tx: TransactionContext, wishlistId: string): Promise<string[]> {
  return (
    await sql<{ product_id: string }>`
      select wi.product_id
      from wishlist_item wi
      join product p on p.id=wi.product_id and p.active
      join route_claim r on r.product_id=p.id and r.kind='product' and r.status='active'
      where wi.wishlist_id=${wishlistId}
      order by wi.created_at desc,wi.product_id desc
      limit 200
    `.execute(tx)
  ).rows.map((row) => row.product_id);
}

export async function readWishlist(
  tx: TransactionContext,
  key: Buffer,
  token: string | null,
  customerId: string | null,
): Promise<{ version: string; productIds: string[] }> {
  const owner = await ownerWishlist(tx, key, token, customerId, false);
  if (!owner.row) return { version: '0', productIds: [] };
  return { version: owner.row.version, productIds: await visibleProductIds(tx, owner.row.id) };
}

async function assertVisibleProduct(tx: TransactionContext, productId: string): Promise<void> {
  const visible = (
    await sql<{ value: boolean }>`
      select exists(
        select 1 from product p
        join route_claim r on r.product_id=p.id and r.kind='product' and r.status='active'
        where p.id=${productId} and p.active
      ) value
    `.execute(tx)
  ).rows[0]?.value;
  if (!visible) throw new DomainError('ResourceNotFound');
}

export async function addProduct(
  tx: TransactionContext,
  key: Buffer,
  token: string | null,
  customerId: string | null,
  productId: string,
): Promise<{ version: string; productIds: string[]; token: string | null; created: boolean }> {
  await assertVisibleProduct(tx, productId);
  const owner = await ownerWishlist(tx, key, token, customerId, true);
  if (!owner.row) throw new DomainError('ServiceUnavailable');
  const inserted = (
    await sql<{ product_id: string }>`
      insert into wishlist_item(wishlist_id,product_id)
      values(${owner.row.id},${productId})
      on conflict(wishlist_id,product_id) do nothing
      returning product_id
    `.execute(tx)
  ).rows[0];
  if (inserted)
    await sql`update wishlist set version=version+1,updated_at=now() where id=${owner.row.id}`.execute(
      tx,
    );
  const row = (
    await sql<{
      version: string;
    }>`select version::text from wishlist where id=${owner.row.id}`.execute(tx)
  ).rows[0]!;
  return {
    version: row.version,
    productIds: await visibleProductIds(tx, owner.row.id),
    token: owner.token,
    created: owner.created,
  };
}

export async function removeProduct(
  tx: TransactionContext,
  key: Buffer,
  token: string | null,
  customerId: string | null,
  productId: string,
): Promise<{ version: string; productIds: string[] }> {
  const owner = await ownerWishlist(tx, key, token, customerId, false);
  if (!owner.row) return { version: '0', productIds: [] };
  const removed = (
    await sql<{ product_id: string }>`
      delete from wishlist_item
      where wishlist_id=${owner.row.id} and product_id=${productId}
      returning product_id
    `.execute(tx)
  ).rows[0];
  if (removed)
    await sql`update wishlist set version=version+1,updated_at=now() where id=${owner.row.id}`.execute(
      tx,
    );
  const row = (
    await sql<{
      version: string;
    }>`select version::text from wishlist where id=${owner.row.id}`.execute(tx)
  ).rows[0]!;
  return { version: row.version, productIds: await visibleProductIds(tx, owner.row.id) };
}

export async function mergeAnonymousIntoCustomer(
  tx: TransactionContext,
  key: Buffer,
  token: string | null,
  customerId: string,
): Promise<boolean> {
  if (!token) return false;
  const anonymous = await anonymousWishlist(tx, key, token, false);
  if (!anonymous.row) return false;
  const customer = await customerWishlist(tx, customerId, true);
  if (!customer) throw new DomainError('ServiceUnavailable');
  const inserted = await sql`
    insert into wishlist_item(wishlist_id,product_id,created_at)
    select ${customer.id},product_id,created_at
    from wishlist_item where wishlist_id=${anonymous.row.id}
    on conflict(wishlist_id,product_id) do nothing
  `.execute(tx);
  if (Number(inserted.numAffectedRows ?? 0n) > 0)
    await sql`update wishlist set version=version+1,updated_at=now() where id=${customer.id}`.execute(
      tx,
    );
  await sql`delete from wishlist where id=${anonymous.row.id}`.execute(tx);
  return true;
}
