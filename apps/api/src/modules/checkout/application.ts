import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { canonicalJson } from '../../foundation/idempotency.js';
import type { Schemas } from '../../foundation/records.js';
import * as cart from '../cart/application.js';
import * as pricing from '../pricing/application.js';
import * as geo from '../geo/application.js';
import * as checkoutPolicy from '../cart/policy.js';
import { hash, opaque, same } from '../identity/crypto.js';
import { normalizeIranMobile } from '../../foundation/locale-input.js';
import { readSessionPrincipal } from '../customer-auth/application.js';

const quoteTtlMinutes = 10;
// Temporary bounded rollout policy: Product/Support must approve the lifetime
// before production migration. Old stateless cookies are not accepted.
const recoveryTtlSeconds = 24 * 60 * 60;
const productionRecoveryCookieName = '__Host-daromarket_checkout_recovery';
const localRecoveryCookieName = 'dm_checkout_recovery';

function recoveryCookieName(publicOrigin: string): string {
  return new URL(publicOrigin).protocol === 'https:'
    ? productionRecoveryCookieName
    : localRecoveryCookieName;
}

function recoveryDigest(key: Buffer, token: string): Buffer {
  return hash(key, 'checkout-recovery-v2', token);
}

function recoveryTokenFromCookie(cookieHeader: string, publicOrigin: string): string | null {
  const expectedName = recoveryCookieName(publicOrigin);
  const matches: string[] = [];
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === expectedName) matches.push(rest.join('='));
  }
  if (matches.length !== 1) return null;
  return /^[A-Za-z0-9_-]{43}$/.test(matches[0]!) ? matches[0]! : null;
}

export async function checkoutRecoveryCookie(
  tx: TransactionContext,
  key: Buffer,
  attemptId: string,
  publicOrigin: string,
): Promise<string> {
  // Rotate on an idempotent checkout.start replay: lost responses can recover
  // while an earlier issued capability is no longer valid. Never store plaintext.
  await sql`
    update checkout_recovery_proof
    set revoked_at=clock_timestamp(),revoked_by='checkout.start',revoke_reason='rotated'
    where attempt_id=${attemptId} and revoked_at is null
  `.execute(tx);
  const token = opaque();
  await sql`
    insert into checkout_recovery_proof(id,attempt_id,token_hash,issued_at,expires_at)
    values (
      ${randomUUID()},${attemptId},${recoveryDigest(key, token)},
      clock_timestamp(),clock_timestamp() + ${recoveryTtlSeconds} * interval '1 second'
    )
  `.execute(tx);
  const secure = new URL(publicOrigin).protocol === 'https:' ? '; Secure' : '';
  return (
    recoveryCookieName(publicOrigin) +
    '=' +
    token +
    '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    recoveryTtlSeconds +
    secure
  );
}

// A scoped operator can revoke a single checkout's proof without rotating keys,
// changing unrelated sessions or deleting the audit history.
export async function revokeCheckoutRecoveryProof(
  tx: TransactionContext,
  attemptId: string,
  actor: string,
  reason: string,
): Promise<boolean> {
  const who = requiredText(actor, 128);
  const why = requiredText(reason, 128);
  const revoked = await sql<{ id: string }>`
    update checkout_recovery_proof
    set revoked_at=clock_timestamp(),revoked_by=${who},revoke_reason=${why}
    where attempt_id=${attemptId} and revoked_at is null
    returning id
  `.execute(tx);
  return revoked.rows.length > 0;
}

function requiredText(value: string, max: number): string {
  const text = value.trim();
  if (!text || text.length > max) throw new DomainError('ValidationError');
  return text;
}

function optionalText(value: string | null | undefined, max: number): string | null {
  const text = value?.trim() ?? '';
  if (!text) return null;
  if (text.length > max) throw new DomainError('ValidationError');
  return text;
}

function email(value: string | null | undefined): string | null {
  const text = optionalText(value, 320);
  if (!text) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) throw new DomainError('ValidationError');
  return text.toLowerCase();
}

function coordinatePair(latitude: number | null, longitude: number | null) {
  if (latitude === null && longitude === null) return { latitude: null, longitude: null };
  if (
    latitude === null ||
    longitude === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  )
    throw new DomainError('ValidationError', { field: 'coordinates' });
  return { latitude, longitude };
}

function fingerprint(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value)).digest('base64url');
}

export interface ShippingSelectionSnapshot {
  rateId: string;
  methodId: string;
  methodCode: string;
  methodName: string;
  methodDescription: string | null;
  etaMinDays: number;
  etaMaxDays: number;
  provider?:
    | {
        code: 'tapin';
        serviceCode: 'post';
        costIrr: string;
        provinceCode: number;
        cityCode: number;
        orderType: number;
        boxId: number;
        packageWeightG: number;
        registerType: number;
        contentType: number;
        payType: number;
        employeeCode: number;
        kioskId: number | null;
      }
    | {
        code: 'tapin';
        serviceCode: 'tipax';
        costIrr: string;
        provinceCode: number;
        cityCode: number;
        metadata: {
          productTypeId: 1 | 2 | 3 | 4;
          paymentType: 10 | 20;
          serviceType: 2 | 7;
          deliveryType: 10 | 20;
          pickupType: 10 | 20;
          registerType: 0 | 2;
          packageWeightG: number;
          enableLabelPrivacy: boolean;
          latitude: number;
          longitude: number;
        };
      };
}

export async function resolveCheckoutDelivery(
  tx: TransactionContext,
  attemptId: string,
  shippingIrr: string,
  taxIrr: string,
  selection?: ShippingSelectionSnapshot,
): Promise<{
  quoteId: string;
  attemptVersion: string;
  quoteFingerprint: string;
  totalIrr: string;
}> {
  const shipping = BigInt(shippingIrr);
  const tax = BigInt(taxIrr);
  if (shipping < 0n || tax < 0n) throw new DomainError('ValidationError');

  const attempt = (
    await sql<{ id: string; quote_id: string; state: string }>`
      select id,quote_id,state from checkout_attempt where id=${attemptId} for update
    `.execute(tx)
  ).rows[0];
  if (!attempt) throw new DomainError('ResourceNotFound');
  if (attempt.state !== 'open') throw new DomainError('Conflict', { reasonCode: 'CheckoutClosed' });

  const current = (
    await sql<{
      id: string;
      cart_id: string;
      cart_version: string;
      subtotal_irr: string;
      discount_irr: string;
      quote_fingerprint: string;
      address_fingerprint: string;
    }>`
      select id,cart_id,cart_version::text,subtotal_irr::text,discount_irr::text,
        quote_fingerprint,address_fingerprint
      from checkout_quote where id=${attempt.quote_id}
    `.execute(tx)
  ).rows[0];
  if (!current) throw new DomainError('ResourceNotFound');

  const subtotal = BigInt(current.subtotal_irr);
  const discount = BigInt(current.discount_irr);
  const total = subtotal - discount + shipping + tax;
  if (total < 0n) throw new DomainError('ValidationError');

  const quoteId = randomUUID();
  const now = (await sql<{ value: Date }>`select transaction_timestamp() value`.execute(tx))
    .rows[0]!.value;
  const expiresAt = new Date(now.getTime() + quoteTtlMinutes * 60 * 1000);
  const provider = selection?.provider ?? null;
  const postProvider = provider?.serviceCode === 'post' ? provider : null;
  const tipaxMetadata = provider?.serviceCode === 'tipax' ? provider.metadata : null;

  await sql`
    insert into checkout_quote(
      id,attempt_id,cart_id,cart_version,status,subtotal_irr,discount_irr,
      shipping_irr,tax_irr,total_irr,quote_fingerprint,address_fingerprint,
      shipping_rate_id,shipping_method_code,shipping_method_name,shipping_method_description,
      shipping_eta_min_days,shipping_eta_max_days,
      shipping_provider_code,shipping_provider_service_code,shipping_provider_cost_irr,
      shipping_provider_province_code,shipping_provider_city_code,shipping_provider_order_type,
      shipping_provider_box_id,shipping_provider_package_weight_g,shipping_provider_register_type,
      shipping_provider_content_type,shipping_provider_pay_type,shipping_provider_employee_code,
      shipping_provider_kiosk_id,shipping_provider_metadata,policy_version,evaluated_at,expires_at
    ) values(
      ${quoteId},${attempt.id},${current.cart_id},${current.cart_version},'ready',
      ${subtotal.toString()},${discount.toString()},${shipping.toString()},${tax.toString()},
      ${total.toString()},${current.quote_fingerprint},${current.address_fingerprint},
      ${selection?.rateId ?? null},${selection?.methodCode ?? null},${selection?.methodName ?? null},
      ${selection?.methodDescription ?? null},${selection?.etaMinDays ?? null},${selection?.etaMaxDays ?? null},
      ${provider?.code ?? null},${provider?.serviceCode ?? null},${provider?.costIrr ?? null},
      ${provider?.provinceCode ?? null},${provider?.cityCode ?? null},
      ${postProvider?.orderType ?? null},${postProvider?.boxId ?? null},
      ${postProvider?.packageWeightG ?? null},${postProvider?.registerType ?? null},
      ${postProvider?.contentType ?? null},${postProvider?.payType ?? null},
      ${postProvider?.employeeCode ?? null},${postProvider?.kioskId ?? null},
      ${tipaxMetadata ? JSON.stringify(tipaxMetadata) : null}::jsonb,
      'checkout-quote-v1',${now},${expiresAt}
    )
  `.execute(tx);

  const lines = (
    await sql<{
      position: number;
      cart_item_id: string;
      sku_id: string;
      product_id: string;
      title: string;
      sku_code: string;
      quantity: number;
      unit_selling_irr: string;
      line_subtotal_irr: string;
      price_timeline_id: string | null;
      price_timeline_version: string | null;
      inventory_available: string;
      issue: string | null;
      shipping_weight_g: number | null;
    }>`
      select position,cart_item_id,sku_id,product_id,title,sku_code,quantity,
        unit_selling_irr::text,line_subtotal_irr::text,price_timeline_id,
        price_timeline_version::text,inventory_available::text,issue,shipping_weight_g
      from checkout_quote_line where quote_id=${current.id} order by position,id
    `.execute(tx)
  ).rows;

  for (const line of lines)
    await sql`
      insert into checkout_quote_line(
        id,quote_id,position,cart_item_id,sku_id,product_id,title,sku_code,quantity,
        unit_selling_irr,line_subtotal_irr,price_timeline_id,price_timeline_version,
        inventory_available,issue,shipping_weight_g
      ) values(
        ${randomUUID()},${quoteId},${line.position},${line.cart_item_id},${line.sku_id},
        ${line.product_id},${line.title},${line.sku_code},${line.quantity},
        ${line.unit_selling_irr},${line.line_subtotal_irr},${line.price_timeline_id},
        ${line.price_timeline_version},${line.inventory_available},${line.issue},${line.shipping_weight_g}
      )
    `.execute(tx);

  await sql`
    update checkout_attempt
    set quote_id=${quoteId},shipping_method_id=${selection?.methodId ?? null},
      version=version+1,updated_at=now()
    where id=${attempt.id}
  `.execute(tx);

  const next = (
    await sql<{ version: string }>`
      select version::text from checkout_attempt where id=${attempt.id}
    `.execute(tx)
  ).rows[0]!;
  return {
    quoteId,
    attemptVersion: next.version,
    quoteFingerprint: current.quote_fingerprint,
    totalIrr: total.toString(),
  };
}

export async function startCheckout(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  expectedCartVersion: string | undefined,
  input: Schemas['CheckoutStartWrite'],
  customerId: string | null = null,
  refreshAttemptId?: string,
): Promise<Schemas['CheckoutAttemptView']> {
  const locked = await cart.lockOwnedCart(tx, key, token, expectedCartVersion);
  const view = await cart.readCart(tx, key, token);
  if (!view.items.length) throw new DomainError('Conflict', { reasonCode: 'EmptyCart' });
  if (view.issues.length) throw new DomainError('Conflict', { reasonCode: 'CartHasIssues' });
  await checkoutPolicy.assertMinimumSubtotal(tx, view.subtotalIrr);
  if (view.quoteFingerprint !== input.cartQuoteFingerprint)
    throw new DomainError('PreconditionFailed', {
      currentQuoteFingerprint: view.quoteFingerprint,
    });
  const guestName = requiredText(input.guestName, 200);
  const guestPhone = normalizeIranMobile(input.phone);
  const guestEmail = email(input.email);

  const location = await geo.resolveLocation(tx, input.provinceId, input.cityId);
  const coordinates = coordinatePair(input.latitude ?? null, input.longitude ?? null);
  const address = {
    provinceId: location.provinceId,
    cityId: location.cityId,
    province: location.provinceName,
    city: location.cityName,
    addressLine1: requiredText(input.addressLine1, 500),
    addressLine2: optionalText(input.addressLine2, 500),
    postalCode:
      typeof input.postalCode === 'string' && /^[0-9]{10}$/.test(input.postalCode)
        ? input.postalCode
        : (() => {
            throw new DomainError('ValidationError', { field: 'postalCode' });
          })(),
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
  };
  const addressFingerprint = fingerprint(address);
  const existing = (
    await sql<{
      id: string;
      cart_version: string;
      quote_status: 'delivery_unresolved' | 'ready' | 'expired';
      quote_expired: boolean;
      has_order: boolean;
    }>`
      select a.id,a.cart_version::text,q.status as quote_status,
        q.expires_at <= transaction_timestamp() as quote_expired,
        exists(select 1 from commerce_order o where o.checkout_attempt_id=a.id) as has_order
      from checkout_attempt a
      join checkout_quote q on q.id=a.quote_id
      where a.cart_id=${locked.id} and a.state='open'
      for update of a
    `.execute(tx)
  ).rows[0];
  if (refreshAttemptId && (!existing || existing.id !== refreshAttemptId || existing.has_order))
    throw new DomainError('Conflict', { reasonCode: 'CheckoutClosed' });
  if (existing && !refreshAttemptId) {
    // Any order-free stale attempt can be replaced, including one with selected shipping.
    // The owned cart lock serializes this with order creation. Preserve all quote history.
    if (
      !existing.has_order &&
      (existing.quote_expired || existing.cart_version !== locked.version)
    ) {
      await sql`
        update checkout_attempt
        set state='abandoned',version=version+1,updated_at=now()
        where id=${existing.id} and state='open'
      `.execute(tx);
    } else {
      return getCheckout(tx, key, token, existing.id);
    }
  }

  const attemptId = refreshAttemptId ?? randomUUID();
  const quoteId = randomUUID();
  const expiresAt = new Date(
    Date.parse(view.evaluatedAt) + quoteTtlMinutes * 60 * 1000,
  ).toISOString();
  if (!refreshAttemptId)
    await sql`insert into checkout_attempt(
    id,cart_id,cart_version,customer_id,guest_name,guest_phone,guest_email,
    province,city,province_id,city_id,address_line1,address_line2,postal_code,latitude,longitude,quote_id
  ) values(
    ${attemptId},${locked.id},${locked.version},${customerId},${guestName},${guestPhone},${guestEmail},
    ${address.province},${address.city},${address.provinceId},${address.cityId},${address.addressLine1},${address.addressLine2},
    ${address.postalCode},${address.latitude},${address.longitude},${quoteId}
  )`.execute(tx);

  await sql`insert into checkout_quote(
    id,attempt_id,cart_id,cart_version,status,subtotal_irr,discount_irr,
    quote_fingerprint,address_fingerprint,policy_version,evaluated_at,expires_at
  ) values(
    ${quoteId},${attemptId},${locked.id},${locked.version},'delivery_unresolved',
    ${view.subtotalIrr},0,${view.quoteFingerprint},${addressFingerprint},
    'checkout-quote-v1',${view.evaluatedAt},${expiresAt}
  )`.execute(tx);
  const prices = await pricing.currentPrices(
    tx,
    view.items.map((item) => item.skuId),
  );
  const priceBySku = new Map(prices.map((price) => [price.skuId, price]));
  for (const [position, item] of view.items.entries()) {
    const price = priceBySku.get(item.skuId)!;
    await sql`insert into checkout_quote_line(
      id,quote_id,position,cart_item_id,sku_id,product_id,title,sku_code,quantity,
      unit_selling_irr,line_subtotal_irr,price_timeline_id,price_timeline_version,
      inventory_available,issue,shipping_weight_g
    ) values(
      ${randomUUID()},${quoteId},${position},${item.id},${item.skuId},${item.productId},
      ${item.title},${item.skuCode},${item.quantity},${item.unitSellingIrr!},
      ${item.lineSubtotalIrr!},${price.timelineId},${price.version},
      ${item.availableQuantity},null,
      (select ceil(weight_g)::integer from sku where id=${item.skuId})
    )`.execute(tx);
  }
  if (refreshAttemptId)
    await sql`
    update checkout_attempt set quote_id=${quoteId},cart_version=${locked.version},
      shipping_method_id=null,version=version+1,updated_at=now() where id=${attemptId}
  `.execute(tx);
  return getCheckout(tx, key, token, attemptId);
}

/** Refresh only an owned, order-free preview; never reprice an existing order. */
export async function refreshCheckout(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  expected: string | undefined,
): Promise<Schemas['CheckoutAttemptView']> {
  const owned = await cart.lockOwnedCart(tx, key, token, undefined);
  await sql`select id from checkout_attempt where id=${attemptId} and cart_id=${owned.id} for update`.execute(
    tx,
  );
  const attempt = await getCheckout(tx, key, token, attemptId);
  requireVersion(attempt.version, expected);
  if (attempt.state !== 'open') throw new DomainError('Conflict', { reasonCode: 'CheckoutClosed' });
  const saved = (
    await sql<{ province_id: string; city_id: string; customer_id: string | null }>`
    select province_id,city_id,customer_id from checkout_attempt where id=${attemptId}
  `.execute(tx)
  ).rows[0]!;
  const current = await cart.readCart(tx, key, token);
  return startCheckout(
    tx,
    key,
    token,
    owned.version,
    {
      cartQuoteFingerprint: current.quoteFingerprint,
      guestName: attempt.guestName ?? '',
      phone: attempt.phone ?? '',
      email: attempt.email,
      provinceId: saved.province_id,
      cityId: saved.city_id,
      addressLine1: attempt.address.addressLine1,
      addressLine2: attempt.address.addressLine2,
      postalCode: attempt.address.postalCode ?? '',
      latitude: attempt.address.latitude,
      longitude: attempt.address.longitude,
    },
    saved.customer_id,
    attemptId,
  );
}

export type OrderCheckoutAttempt = {
  id: string;
  version: string;
  state: 'open' | 'order_created' | 'abandoned';
  cartId: string;
  customerId: string | null;
  guestName: string | null;
  guestPhone: string | null;
  guestEmail: string | null;
  province: string;
  city: string;
  addressLine1: string;
  addressLine2: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  quoteId: string;
};

export type OrderCheckoutQuote = {
  id: string;
  status: 'delivery_unresolved' | 'ready' | 'expired';
  subtotalIrr: string;
  discountIrr: string;
  shippingIrr: string | null;
  taxIrr: string | null;
  totalIrr: string | null;
  quoteFingerprint: string;
  expiresAt: Date;
  shippingMethodCode: string | null;
  shippingMethodName: string | null;
  shippingMethodDescription: string | null;
  shippingEtaMinDays: number | null;
  shippingEtaMaxDays: number | null;
  shippingProviderCode: string | null;
  shippingProviderServiceCode: string | null;
  shippingProviderCostIrr: string | null;
  shippingProviderProvinceCode: number | null;
  shippingProviderCityCode: number | null;
  shippingProviderOrderType: number | null;
  shippingProviderBoxId: number | null;
  shippingProviderPackageWeightG: number | null;
  shippingProviderRegisterType: number | null;
  shippingProviderContentType: number | null;
  shippingProviderPayType: number | null;
  shippingProviderEmployeeCode: number | null;
  shippingProviderKioskId: number | null;
  shippingProviderMetadata: unknown;
};

export type OrderCheckoutLine = {
  skuId: string;
  productId: string;
  title: string;
  skuCode: string;
  quantity: number;
  unitSellingIrr: string;
  lineSubtotalIrr: string;
  shippingWeightG: number | null;
  position: number;
};

export async function lockOrderCheckoutAttempt(
  tx: TransactionContext,
  attemptId: string,
  cartId: string,
): Promise<OrderCheckoutAttempt> {
  const row = (
    await sql<{
      id: string;
      version: string;
      state: OrderCheckoutAttempt['state'];
      cart_id: string;
      customer_id: string | null;
      guest_name: string | null;
      guest_phone: string | null;
      guest_email: string | null;
      province: string;
      city: string;
      address_line1: string;
      address_line2: string | null;
      postal_code: string | null;
      latitude: number | null;
      longitude: number | null;
      quote_id: string;
    }>`select id,version::text,state,cart_id,customer_id,guest_name,guest_phone,guest_email,province,city,address_line1,address_line2,postal_code,latitude,longitude,quote_id from checkout_attempt where id=${attemptId} and cart_id=${cartId} for update`.execute(
      tx,
    )
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
  return {
    id: row.id,
    version: row.version,
    state: row.state,
    cartId: row.cart_id,
    customerId: row.customer_id,
    guestName: row.guest_name,
    guestPhone: row.guest_phone,
    guestEmail: row.guest_email,
    province: row.province,
    city: row.city,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    postalCode: row.postal_code,
    latitude: row.latitude,
    longitude: row.longitude,
    quoteId: row.quote_id,
  };
}

export async function getOrderCheckoutQuote(
  tx: TransactionContext,
  quoteId: string,
): Promise<OrderCheckoutQuote> {
  const row = (
    await sql<{
      id: string;
      status: OrderCheckoutQuote['status'];
      subtotal_irr: string;
      discount_irr: string;
      shipping_irr: string | null;
      tax_irr: string | null;
      total_irr: string | null;
      quote_fingerprint: string;
      expires_at: Date;
      shipping_method_code: string | null;
      shipping_method_name: string | null;
      shipping_method_description: string | null;
      shipping_eta_min_days: number | null;
      shipping_eta_max_days: number | null;
      shipping_provider_code: string | null;
      shipping_provider_service_code: string | null;
      shipping_provider_cost_irr: string | null;
      shipping_provider_province_code: number | null;
      shipping_provider_city_code: number | null;
      shipping_provider_order_type: number | null;
      shipping_provider_box_id: number | null;
      shipping_provider_package_weight_g: number | null;
      shipping_provider_register_type: number | null;
      shipping_provider_content_type: number | null;
      shipping_provider_pay_type: number | null;
      shipping_provider_employee_code: number | null;
      shipping_provider_kiosk_id: number | null;
      shipping_provider_metadata: unknown;
    }>`select
      id,status,subtotal_irr::text,discount_irr::text,shipping_irr::text,tax_irr::text,
      total_irr::text,quote_fingerprint,expires_at,shipping_method_code,shipping_method_name,
      shipping_method_description,shipping_eta_min_days,shipping_eta_max_days,
      shipping_provider_code,shipping_provider_service_code,shipping_provider_cost_irr::text,
      shipping_provider_province_code,shipping_provider_city_code,shipping_provider_order_type,shipping_provider_box_id,
      shipping_provider_package_weight_g,shipping_provider_register_type,
      shipping_provider_content_type,shipping_provider_pay_type,shipping_provider_employee_code,
      shipping_provider_kiosk_id,shipping_provider_metadata
      from checkout_quote where id=${quoteId}`.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
  return {
    id: row.id,
    status: row.status,
    subtotalIrr: row.subtotal_irr,
    discountIrr: row.discount_irr,
    shippingIrr: row.shipping_irr,
    taxIrr: row.tax_irr,
    totalIrr: row.total_irr,
    quoteFingerprint: row.quote_fingerprint,
    expiresAt: row.expires_at,
    shippingMethodCode: row.shipping_method_code,
    shippingMethodName: row.shipping_method_name,
    shippingMethodDescription: row.shipping_method_description,
    shippingEtaMinDays: row.shipping_eta_min_days,
    shippingEtaMaxDays: row.shipping_eta_max_days,
    shippingProviderCode: row.shipping_provider_code,
    shippingProviderServiceCode: row.shipping_provider_service_code,
    shippingProviderCostIrr: row.shipping_provider_cost_irr,
    shippingProviderProvinceCode: row.shipping_provider_province_code,
    shippingProviderCityCode: row.shipping_provider_city_code,
    shippingProviderOrderType: row.shipping_provider_order_type,
    shippingProviderBoxId: row.shipping_provider_box_id,
    shippingProviderPackageWeightG: row.shipping_provider_package_weight_g,
    shippingProviderRegisterType: row.shipping_provider_register_type,
    shippingProviderContentType: row.shipping_provider_content_type,
    shippingProviderPayType: row.shipping_provider_pay_type,
    shippingProviderEmployeeCode: row.shipping_provider_employee_code,
    shippingProviderKioskId: row.shipping_provider_kiosk_id,
    shippingProviderMetadata: row.shipping_provider_metadata,
  };
}

export async function listOrderCheckoutLines(
  tx: TransactionContext,
  quoteId: string,
): Promise<OrderCheckoutLine[]> {
  const rows = (
    await sql<{
      sku_id: string;
      product_id: string;
      title: string;
      sku_code: string;
      quantity: number;
      unit_selling_irr: string;
      line_subtotal_irr: string;
      shipping_weight_g: number | null;
      position: number;
    }>`select sku_id,product_id,title,sku_code,quantity,unit_selling_irr::text,
      line_subtotal_irr::text,shipping_weight_g,position
      from checkout_quote_line where quote_id=${quoteId} order by position,id`.execute(tx)
  ).rows;
  return rows.map((row) => ({
    skuId: row.sku_id,
    productId: row.product_id,
    title: row.title,
    skuCode: row.sku_code,
    quantity: row.quantity,
    unitSellingIrr: row.unit_selling_irr,
    lineSubtotalIrr: row.line_subtotal_irr,
    shippingWeightG: row.shipping_weight_g,
    position: row.position,
  }));
}

export async function completeOrderCheckout(
  tx: TransactionContext,
  attemptId: string,
  cartId: string,
  orderId: string,
): Promise<void> {
  await sql`update checkout_attempt set state='order_created',order_id=${orderId},version=version+1,updated_at=now() where id=${attemptId}`.execute(
    tx,
  );
  await sql`update cart set state='converted',converted_order_id=${orderId},version=version+1,updated_at=now() where id=${cartId}`.execute(
    tx,
  );
}

type AttemptRow = {
  id: string;
  version: string;
  state: Schemas['CheckoutAttemptView']['state'];
  cart_id: string;
  cart_version: string;
  guest_name: string | null;
  guest_phone: string | null;
  guest_email: string | null;
  province: string;
  city: string;
  address_line1: string;
  address_line2: string | null;
  postal_code: string | null;
  latitude: number | null;
  longitude: number | null;
  quote_id: string;
};

type QuoteRow = {
  id: string;
  status: Schemas['CheckoutQuoteView']['status'];
  subtotal_irr: string;
  discount_irr: string;
  shipping_irr: string | null;
  tax_irr: string | null;
  total_irr: string | null;
  quote_fingerprint: string;
  evaluated_at: Date;
  expires_at: Date;
  shipping_method_code: string | null;
  shipping_method_name: string | null;
  shipping_method_description: string | null;
  shipping_eta_min_days: number | null;
  shipping_eta_max_days: number | null;
};

export async function getCheckoutOrderResult(
  tx: TransactionContext,
  key: Buffer,
  cookieHeader: string,
  publicOrigin: string,
  attemptId: string,
): Promise<Schemas['CustomerAccountOrder']> {
  const token = recoveryTokenFromCookie(cookieHeader, publicOrigin);
  const principal = await readSessionPrincipal(tx, key, cookieHeader, publicOrigin);
  const owned = principal
    ? (
        await sql<{
          id: string;
        }>`select id from commerce_order where checkout_attempt_id=${attemptId} and customer_id=${principal}`.execute(
          tx,
        )
      ).rows.length > 0
    : false;
  const candidate = token ? recoveryDigest(key, token) : null;
  const active = (
    await sql<{ token_hash: Buffer }>`
      select token_hash from checkout_recovery_proof
      where attempt_id=${attemptId} and revoked_at is null
        and expires_at > transaction_timestamp()
    `.execute(tx)
  ).rows[0];
  if (!owned && (!active || !candidate || !same(Buffer.from(active.token_hash), candidate)))
    throw new DomainError('ResourceNotFound');

  const row = (
    await sql<{
      id: string;
      order_number: string;
      status: Schemas['CustomerAccountOrder']['status'];
      payment_status: Schemas['CustomerAccountOrder']['paymentStatus'];
      total_irr: string;
      created_at: Date;
      shipment_status: Schemas['CustomerAccountOrder']['shipmentStatus'];
      shipping_method_name: string | null;
      tracking_code: string | null;
      shipping_eta_min_days: number | null;
      shipping_eta_max_days: number | null;
      shipped_at: Date | null;
      delivered_at: Date | null;
      shipping_method_code: string | null;
      delivery_province: string | null;
      delivery_city: string | null;
      delivery_address_line1: string | null;
      delivery_address_line2: string | null;
      delivery_postal_code: string | null;
    }>`
      select o.shipping_method_code,o.delivery_province,o.delivery_city,o.delivery_address_line1,o.delivery_address_line2,o.delivery_postal_code,o.id,o.order_number,o.status,o.payment_status,o.total_irr::text,o.created_at,
        s.status shipment_status,o.shipping_method_name,s.tracking_code,
        o.shipping_eta_min_days,o.shipping_eta_max_days,s.shipped_at,s.delivered_at
      from checkout_attempt a
      join commerce_order o on o.id=a.order_id
      left join shipment s on s.order_id=o.id
      where a.id=${attemptId} and a.state='order_created' and a.order_id is not null
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
  const lines = (
    await sql<{
      title: string;
      quantity: number;
      line_total_irr: string;
    }>`select title,quantity,line_total_irr::text from commerce_order_line where order_id=${row.id} order by position,id`.execute(
      tx,
    )
  ).rows;
  const provider =
    (
      await sql<{
        provider_code: string;
      }>`select pa.provider_code from payment_attempt pa join payment p on p.id=pa.payment_id where p.order_id=${row.id} and pa.state='captured' order by pa.attempt_no desc limit 1`.execute(
        tx,
      )
    ).rows[0]?.provider_code ?? null;
  return {
    id: row.id,
    orderNumber: row.order_number,
    lines: lines.map((line) => ({
      title: line.title,
      quantity: line.quantity,
      lineTotalIrr: line.line_total_irr,
    })),
    paymentProvider: provider,
    checkoutId: attemptId,
    shippingMethodCode: row.shipping_method_code,
    deliveryAddress: {
      province: row.delivery_province,
      city: row.delivery_city,
      addressLine1: row.delivery_address_line1,
      addressLine2: row.delivery_address_line2,
      postalCode: row.delivery_postal_code,
    },
    status: row.status,
    paymentStatus: row.payment_status,
    totalIrr: row.total_irr,
    createdAt: row.created_at.toISOString(),
    shipmentStatus: row.shipment_status,
    shippingMethodName: row.shipping_method_name,
    trackingCode: row.tracking_code,
    shippingEtaMinDays: row.shipping_eta_min_days,
    shippingEtaMaxDays: row.shipping_eta_max_days,
    shippedAt: row.shipped_at?.toISOString() ?? null,
    deliveredAt: row.delivered_at?.toISOString() ?? null,
  };
}

export async function getCheckout(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
): Promise<Schemas['CheckoutAttemptView']> {
  const owned = await cart.ownedCart(tx, key, token);
  const attempt = (
    await sql<AttemptRow>`select id,version::text,state,cart_id,cart_version::text,
      guest_name,guest_phone,guest_email,province,city,address_line1,address_line2,
      postal_code,latitude,longitude,quote_id from checkout_attempt
      where id=${attemptId} and cart_id=${owned.id}`.execute(tx)
  ).rows[0];
  if (!attempt) throw new DomainError('ResourceNotFound');
  const quote = (
    await sql<QuoteRow>`select id,status,subtotal_irr::text,discount_irr::text,
      shipping_irr::text,tax_irr::text,total_irr::text,quote_fingerprint,
      evaluated_at,expires_at,shipping_method_code,shipping_method_name,shipping_method_description,
      shipping_eta_min_days,shipping_eta_max_days
      from checkout_quote where id=${attempt.quote_id}`.execute(tx)
  ).rows[0];
  if (!quote) throw new DomainError('ResourceNotFound');

  const lines = (
    await sql<{
      id: string;
      sku_id: string;
      product_id: string;
      title: string;
      sku_code: string;
      quantity: number;
      unit_selling_irr: string;
      line_subtotal_irr: string;
      inventory_available: string;
    }>`select id,sku_id,product_id,title,sku_code,quantity,unit_selling_irr::text,
      line_subtotal_irr::text,inventory_available::text
      from checkout_quote_line where quote_id=${quote.id} order by position,id`.execute(tx)
  ).rows.map((line) => ({
    id: line.id,
    skuId: line.sku_id,
    productId: line.product_id,
    title: line.title,
    skuCode: line.sku_code,
    quantity: line.quantity,
    unitSellingIrr: line.unit_selling_irr,
    lineSubtotalIrr: line.line_subtotal_irr,
    availableQuantity: line.inventory_available,
  }));

  return {
    id: attempt.id,
    version: attempt.version,
    state: attempt.state,
    cartId: attempt.cart_id,
    cartVersion: attempt.cart_version,
    guestName: attempt.guest_name,
    phone: attempt.guest_phone,
    email: attempt.guest_email,
    address: {
      province: attempt.province,
      city: attempt.city,
      addressLine1: attempt.address_line1,
      addressLine2: attempt.address_line2,
      postalCode: attempt.postal_code,
      latitude: attempt.latitude,
      longitude: attempt.longitude,
    },
    quote: {
      id: quote.id,
      status: quote.status,
      subtotalIrr: quote.subtotal_irr,
      discountIrr: quote.discount_irr,
      shippingIrr: quote.shipping_irr,
      taxIrr: quote.tax_irr,
      totalIrr: quote.total_irr,
      quoteFingerprint: quote.quote_fingerprint,
      evaluatedAt: quote.evaluated_at.toISOString(),
      expiresAt: quote.expires_at.toISOString(),
      shippingMethodCode: quote.shipping_method_code,
      shippingMethodName: quote.shipping_method_name,
      shippingMethodDescription: quote.shipping_method_description,
      shippingEtaMinDays: quote.shipping_eta_min_days,
      shippingEtaMaxDays: quote.shipping_eta_max_days,
      issues: quote.status === 'delivery_unresolved' ? ['delivery_unresolved'] : [],
      lines,
    },
  };
}
