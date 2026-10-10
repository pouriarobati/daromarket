import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { canonicalJson } from '../../foundation/idempotency.js';
import { hash, opaque } from '../identity/crypto.js';
import * as pricing from '../pricing/application.js';
import * as inventory from '../inventory/application.js';
import { effectivePromotions } from '../promotion/application.js';
import { purchaseSkuFacts, type PurchaseSkuFact } from '../catalog/reads.js';
import { mediaRefs } from '../catalog/media.js';
import { mediaViews } from '../media/application.js';
import type { Schemas } from '../../foundation/records.js';
import * as checkoutPolicy from './policy.js';

type CartRow = {
  id: string;
  version: string;
  state: Schemas['CartView']['state'];
};

type ItemRow = {
  id: string;
  sku_id: string;
  quantity: number;
};

const productionCartCookieName = '__Host-daromarket_cart';
const localCartCookieName = 'dm_cart';

export function cartCookieName(publicOrigin: string): string {
  return new URL(publicOrigin).protocol === 'https:'
    ? productionCartCookieName
    : localCartCookieName;
}

export function creationToken(key: Buffer, idempotencyKey: string): string {
  return hash(key, 'cart-create-token-v1', idempotencyKey).toString('base64url');
}

export function tokenFromCookie(cookieHeader: string, publicOrigin: string): string | null {
  const expectedName = cartCookieName(publicOrigin);
  const matches: string[] = [];
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === expectedName) matches.push(rest.join('='));
  }
  if (matches.length !== 1) return null;
  return /^[A-Za-z0-9_-]{43}$/.test(matches[0]!) ? matches[0]! : null;
}

export function cartCookie(token: string, publicOrigin: string): string {
  const secure = new URL(publicOrigin).protocol === 'https:' ? '; Secure' : '';
  return cartCookieName(publicOrigin) + '=' + token + '; Path=/; HttpOnly; SameSite=Lax' + secure;
}

function tokenDigest(key: Buffer, token: string): Buffer {
  return hash(key, 'cart-token-v1', token);
}

async function cartRow(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  lock = false,
  activeOnly = true,
): Promise<CartRow> {
  const digest = tokenDigest(key, token);
  const query = lock
    ? sql<CartRow>`select id,version::text,state from cart
        where anonymous_token_hash=${digest} for update`
    : sql<CartRow>`select id,version::text,state from cart
        where anonymous_token_hash=${digest}`;
  const row = (await query.execute(tx)).rows[0];
  if (!row || (activeOnly && row.state !== 'active')) throw new DomainError('ResourceNotFound');
  return row;
}

export async function ensureAnonymousCart(
  tx: TransactionContext,
  key: Buffer,
  token: string | null,
  replacementToken: string = opaque(),
): Promise<{ token: string; created: boolean; cart: Schemas['CartView'] }> {
  if (token) {
    try {
      return { token, created: false, cart: await readCart(tx, key, token) };
    } catch (error) {
      if (!(error instanceof DomainError) || error.code !== 'ResourceNotFound') throw error;
    }
  }
  const previous = token
    ? (
        await sql<{
          state: string;
        }>`select state from cart where anonymous_token_hash=${tokenDigest(key, token)}`.execute(tx)
      ).rows[0]
    : undefined;
  const nextToken = previous ? replacementToken : (token ?? replacementToken);
  const id = randomUUID();
  await sql`insert into cart(id,anonymous_token_hash)
    values(${id},${tokenDigest(key, nextToken)}) on conflict(anonymous_token_hash) do nothing`.execute(
    tx,
  );
  return { token: nextToken, created: true, cart: await readCart(tx, key, nextToken) };
}

async function itemRows(tx: TransactionContext, cartId: string): Promise<ItemRow[]> {
  return (
    await sql<ItemRow>`select id,sku_id,quantity from cart_item
      where cart_id=${cartId} order by created_at,id`.execute(tx)
  ).rows;
}

export async function readCart(
  tx: TransactionContext,
  key: Buffer,
  token: string,
): Promise<Schemas['CartView']> {
  const cart = await cartRow(tx, key, token);
  const rows = await itemRows(tx, cart.id);
  const skuIds = rows.map((row) => row.sku_id);
  const [facts, prices, available] = await Promise.all([
    purchaseSkuFacts(tx, skuIds),
    pricing.currentPrices(tx, skuIds),
    inventory.availableQuantities(tx, skuIds),
  ]);
  const priceBySku = new Map(prices.map((price) => [price.skuId, price]));
  const evaluatedAt =
    prices[0]?.evaluatedAt ??
    (await sql<{ now: Date }>`select now() as now`.execute(tx)).rows[0]!.now.toISOString();
  let subtotal = 0n;
  const promotions = await effectivePromotions(tx, prices, evaluatedAt);
  const issues = new Set<Schemas['CartIssueCode']>();

  const items: Schemas['CartLineView'][] = rows.map((row) => {
    const fact = facts.get(row.sku_id)!;
    const price = priceBySku.get(row.sku_id)!;
    const availableQuantity = available.get(row.sku_id) ?? 0n;
    let issue: Schemas['CartIssueCode'] | null = null;
    if (!fact.productActive) issue = 'product_inactive';
    else if (fact.effectiveSaleChannel === 'in_store_only') issue = 'in_store_only';
    else if (fact.skuStatus !== 'enabled') issue = 'sku_unavailable';
    else if (!price.selling) issue = 'unpriced';
    else if (BigInt(row.quantity) > availableQuantity) issue = 'insufficient_inventory';
    if (issue) issues.add(issue);
    const unit = promotions.get(row.sku_id)?.effectiveSelling.minor ?? price.selling?.minor ?? null;
    const lineSubtotal = unit ? (BigInt(unit) * BigInt(row.quantity)).toString() : null;
    if (lineSubtotal) subtotal += BigInt(lineSubtotal);
    return {
      id: row.id,
      skuId: row.sku_id,
      productId: fact.productId,
      title: fact.title,
      skuCode: fact.skuCode,
      quantity: row.quantity,
      unitSellingIrr: unit,
      lineSubtotalIrr: lineSubtotal,
      availableQuantity: availableQuantity.toString(),
      issue,
    };
  });

  const minimumPolicy = await checkoutPolicy.getCheckoutPolicy(tx);
  const quoteFingerprint = createHash('sha256')
    .update(
      canonicalJson({
        cartId: cart.id,
        cartVersion: cart.version,
        minimumPolicyVersion: minimumPolicy.version,
        lines: rows.map((row) => {
          const price = priceBySku.get(row.sku_id)!;
          return {
            skuId: row.sku_id,
            quantity: row.quantity,
            priceTimelineId: price.timelineId,
            priceVersion: price.version,
            priceRevisionId: price.revisionId,
            sellingIrr: price.selling?.minor ?? null,
            promotion: promotions.get(row.sku_id) ?? null,
            availableQuantity: (available.get(row.sku_id) ?? 0n).toString(),
            saleChannel: facts.get(row.sku_id)?.effectiveSaleChannel ?? 'in_store_only',
          };
        }),
      }),
    )
    .digest('base64url');
  return {
    id: cart.id,
    version: cart.version,
    state: cart.state,
    items,
    subtotalIrr: subtotal.toString(),
    minimumOrderSubtotalIrr: minimumPolicy.minimumOrderSubtotalIrr,
    quoteFingerprint,
    issues: [...issues],
    evaluatedAt,
  };
}

export async function withMedia(
  tx: TransactionContext,
  cart: Schemas['CartView'],
  mediaOrigin: string,
): Promise<Schemas['CartView']> {
  if (!cart.items.length) return cart;
  const productIds = [...new Set(cart.items.map((item) => item.productId))];
  const refs = await mediaRefs(tx, productIds);
  const primaryByProduct = new Map<string, (typeof refs)[number]>();
  for (const ref of refs)
    if (!primaryByProduct.has(ref.productId)) primaryByProduct.set(ref.productId, ref);
  const views = await mediaViews(
    tx,
    [...new Set([...primaryByProduct.values()].map((ref) => ref.assetId))],
    mediaOrigin,
  );
  return {
    ...cart,
    items: cart.items.map((item) => {
      const ref = primaryByProduct.get(item.productId);
      const media = ref ? views.get(ref.assetId) : undefined;
      return { ...item, media: media && ref ? { ...media, alt: ref.alt } : null };
    }),
  };
}

async function assertPurchasable(
  tx: TransactionContext,
  skuId: string,
  quantity: number,
): Promise<void> {
  const [facts, prices, available] = await Promise.all([
    purchaseSkuFacts(tx, [skuId]),
    pricing.currentPrices(tx, [skuId]),
    inventory.availableQuantities(tx, [skuId]),
  ]);
  const fact = facts.get(skuId);
  const price = prices[0];
  if (!fact || !fact.productActive || fact.skuStatus !== 'enabled')
    throw new DomainError('Conflict', { reasonCode: 'SkuNotPurchasable' });
  if (fact.effectiveSaleChannel === 'in_store_only')
    throw new DomainError('Conflict', { reasonCode: 'ProductInStoreOnly' });
  if (!price?.selling) throw new DomainError('Conflict', { reasonCode: 'SkuUnpriced' });
  if ((available.get(skuId) ?? 0n) < BigInt(quantity))
    throw new DomainError('InventoryUnavailable', { skuId });
}

async function bump(tx: TransactionContext, cartId: string): Promise<void> {
  await sql`update cart set version=version+1,updated_at=now() where id=${cartId}`.execute(tx);
}

export async function addItem(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  expectedVersion: string | undefined,
  input: Schemas['CartItemWrite'],
): Promise<Schemas['CartView']> {
  const cart = await cartRow(tx, key, token, true);
  requireVersion(cart.version, expectedVersion);
  const existing = (
    await sql<{ id: string; quantity: number }>`select id,quantity from cart_item
      where cart_id=${cart.id} and sku_id=${input.skuId} for update`.execute(tx)
  ).rows[0];
  const nextQuantity = (existing?.quantity ?? 0) + input.quantity;
  if (nextQuantity > 999) throw new DomainError('ValidationError');
  await assertPurchasable(tx, input.skuId, nextQuantity);
  if (existing)
    await sql`update cart_item set quantity=${nextQuantity},updated_at=now()
      where id=${existing.id}`.execute(tx);
  else
    await sql`insert into cart_item(id,cart_id,sku_id,quantity)
      values(${randomUUID()},${cart.id},${input.skuId},${input.quantity})`.execute(tx);
  await bump(tx, cart.id);
  return readCart(tx, key, token);
}

export type ReorderSourceLine = {
  skuId: string;
  title: string;
  quantity: number;
};

export function reorderSkipReason(input: {
  quantity: number;
  productActive: boolean | null;
  skuStatus: PurchaseSkuFact['skuStatus'] | null;
  effectiveSaleChannel: PurchaseSkuFact['effectiveSaleChannel'] | null;
  priced: boolean;
  availableQuantity: bigint;
}): Schemas['ReorderSkipReason'] | null {
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 1 || input.quantity > 999)
    return 'quantity_limit';
  if (input.productActive !== true) return 'product_unavailable';
  if (input.effectiveSaleChannel === 'in_store_only') return 'in_store_only';
  if (input.skuStatus !== 'enabled') return 'sku_unavailable';
  if (!input.priced) return 'unpriced';
  if (input.availableQuantity < BigInt(input.quantity)) return 'insufficient_inventory';
  return null;
}

export async function rebuildCartFromOrder(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  lines: ReorderSourceLine[],
): Promise<Schemas['ReorderResult']> {
  if (lines.length > 100)
    throw new DomainError('Conflict', { reasonCode: 'ReorderLineLimitExceeded' });

  const grouped = new Map<string, ReorderSourceLine>();
  for (const line of lines) {
    const current = grouped.get(line.skuId);
    grouped.set(line.skuId, {
      skuId: line.skuId,
      title: current?.title ?? line.title,
      quantity: (current?.quantity ?? 0) + line.quantity,
    });
  }
  const source = [...grouped.values()];
  const skuIds = source.map((line) => line.skuId);
  const [facts, prices, available] = await Promise.all([
    purchaseSkuFacts(tx, skuIds),
    pricing.currentPrices(tx, skuIds),
    inventory.availableQuantities(tx, skuIds),
  ]);
  const pricesBySku = new Map(prices.map((price) => [price.skuId, price]));
  const skipped: Schemas['ReorderSkippedLine'][] = [];
  const eligible: ReorderSourceLine[] = [];

  for (const line of source) {
    const fact = facts.get(line.skuId);
    const reason = reorderSkipReason({
      quantity: line.quantity,
      productActive: fact?.productActive ?? null,
      skuStatus: fact?.skuStatus ?? null,
      effectiveSaleChannel: fact?.effectiveSaleChannel ?? null,
      priced: Boolean(pricesBySku.get(line.skuId)?.selling),
      availableQuantity: available.get(line.skuId) ?? 0n,
    });
    if (reason) skipped.push({ title: line.title, quantity: line.quantity, reason });
    else eligible.push(line);
  }

  if (!eligible.length) return { cart: null, addedLineCount: 0, addedUnitCount: 0, skipped };

  const ensured = await ensureAnonymousCart(tx, key, null, token);
  for (const line of eligible)
    await sql`insert into cart_item(id,cart_id,sku_id,quantity)
      values(${randomUUID()},${ensured.cart.id},${line.skuId},${line.quantity})`.execute(tx);
  await bump(tx, ensured.cart.id);
  const rebuilt = await readCart(tx, key, token);
  return {
    cart: rebuilt,
    addedLineCount: eligible.length,
    addedUnitCount: eligible.reduce((sum, line) => sum + line.quantity, 0),
    skipped,
  };
}

export async function setItemQuantity(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  itemId: string,
  expectedVersion: string | undefined,
  input: Schemas['CartQuantityWrite'],
): Promise<Schemas['CartView']> {
  const cart = await cartRow(tx, key, token, true);
  requireVersion(cart.version, expectedVersion);
  const item = (
    await sql<ItemRow>`select id,sku_id,quantity from cart_item
      where id=${itemId} and cart_id=${cart.id} for update`.execute(tx)
  ).rows[0];
  if (!item) throw new DomainError('ResourceNotFound');
  if (input.quantity === 0) await sql`delete from cart_item where id=${item.id}`.execute(tx);
  else {
    await assertPurchasable(tx, item.sku_id, input.quantity);
    await sql`update cart_item set quantity=${input.quantity},updated_at=now()
      where id=${item.id}`.execute(tx);
  }
  await bump(tx, cart.id);
  return readCart(tx, key, token);
}

export async function removeItem(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  itemId: string,
  expectedVersion: string | undefined,
): Promise<Schemas['CartView']> {
  return setItemQuantity(tx, key, token, itemId, expectedVersion, { quantity: 0 });
}

export async function lockOwnedCart(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  expectedVersion?: string,
): Promise<{ id: string; version: string }> {
  const cart = await cartRow(tx, key, token, true);
  if (expectedVersion) requireVersion(cart.version, expectedVersion);
  return { id: cart.id, version: cart.version };
}

export async function ownedCart(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  activeOnly = true,
): Promise<{ id: string; version: string }> {
  const cart = await cartRow(tx, key, token, false, activeOnly);
  return { id: cart.id, version: cart.version };
}
