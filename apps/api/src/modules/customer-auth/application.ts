import { randomInt, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import type { Schemas } from '../../foundation/records.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import { normalizeIranMobile, normalizeOtpCode } from '../../foundation/locale-input.js';
import { hash, opaque, same } from '../identity/crypto.js';
import * as geo from '../geo/application.js';
import { queueContactSync } from '../customer/niksms-directory.js';

const challengeTtlMinutes = 5;
const sessionAbsoluteDays = 30;
const sessionIdleDays = 7;
const productionCustomerSessionCookie = '__Host-daromarket_customer';
const localCustomerSessionCookie = 'daro_customer_session';

export function customerSessionCookieName(publicOrigin: string): string {
  return new URL(publicOrigin).protocol === 'https:'
    ? productionCustomerSessionCookie
    : localCustomerSessionCookie;
}

export { normalizeIranMobile };

function cookieValue(cookie: string, name: string): string | null {
  const matches: string[] = [];
  for (const part of cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key !== name) continue;
    try {
      matches.push(decodeURIComponent(rest.join('=')));
    } catch {
      return null;
    }
  }
  return matches.length === 1 ? matches[0]! : null;
}

export function sessionTokenFromCookie(cookie: string, publicOrigin: string): string | null {
  const value = cookieValue(cookie, customerSessionCookieName(publicOrigin));
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

export function sessionCookie(token: string, publicOrigin: string): string {
  const secure = new URL(publicOrigin).protocol === 'https:' ? '; Secure' : '';
  return (
    customerSessionCookieName(publicOrigin) +
    '=' +
    encodeURIComponent(token) +
    '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    sessionAbsoluteDays * 86400 +
    secure
  );
}

export function clearedSessionCookie(publicOrigin: string): string {
  const secure = new URL(publicOrigin).protocol === 'https:' ? '; Secure' : '';
  return (
    customerSessionCookieName(publicOrigin) +
    '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' +
    secure
  );
}

export async function createOtpChallenge(
  tx: TransactionContext,
  key: Buffer,
  rawMobile: string,
): Promise<{ view: Schemas['CustomerOtpChallenge']; code: string; mobile: string }> {
  const mobile = normalizeIranMobile(rawMobile);
  const mobileHash = hash(key, 'customer-mobile-v1', mobile);
  // Serialize issuance even when no challenge row exists yet. The transaction releases the lock.
  await sql`select pg_advisory_xact_lock(${mobileHash.readBigInt64BE(0).toString()}::bigint)`.execute(
    tx,
  );
  const recent = (
    await sql<{ count: string; latest: Date | null }>`
      select count(*)::text count,max(created_at) latest
      from customer_otp_challenge
      where mobile_hash=${mobileHash} and created_at>now()-interval '1 hour'
    `.execute(tx)
  ).rows[0]!;
  if (Number(recent.count) >= 5) throw new DomainError('RateLimited');
  if (recent.latest && Date.now() - recent.latest.getTime() < 60_000)
    throw new DomainError('RateLimited');

  const id = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const codeHash = hash(key, 'customer-otp-v1:' + id, code);
  const row = (
    await sql<{ expires_at: Date }>`
      insert into customer_otp_challenge(
        id,normalized_mobile,mobile_hash,code_hash,expires_at
      ) values(
        ${id},${mobile},${mobileHash},${codeHash},
        now()+(${challengeTtlMinutes}*interval '1 minute')
      ) returning expires_at
    `.execute(tx)
  ).rows[0]!;
  return {
    view: {
      challengeId: id,
      expiresAt: row.expires_at.toISOString(),
      developmentCode: null,
    },
    code,
    mobile,
  };
}

export async function invalidateOtpChallenge(
  tx: TransactionContext,
  challengeId: string,
): Promise<void> {
  await sql`
    update customer_otp_challenge
    set consumed_at=coalesce(consumed_at,now())
    where id=${challengeId}
  `.execute(tx);
}

type SessionRow = {
  id: string;
  principal_id: string;
  absolute_expires_at: Date;
  idle_expires_at: Date;
  display_name: string | null;
  phone: string | null;
  email: string | null;
  marketing_consent: boolean;
  status: string;
  principal_status: string;
};

function accountView(row: SessionRow): Schemas['CustomerAccountView'] {
  return {
    customerId: row.principal_id,
    displayName: row.display_name,
    phone: row.phone,
    email: row.email,
    marketingConsent: row.marketing_consent,
  };
}

export async function verifyOtpChallenge(
  tx: TransactionContext,
  key: Buffer,
  challengeId: string,
  code: string,
): Promise<
  | { ok: true; account: Schemas['CustomerAccountView']; token: string; newlyRegistered: boolean }
  | { ok: false; reason: 'invalid_code' }
> {
  const normalizedCode = normalizeOtpCode(code);
  const challenge = (
    await sql<{
      normalized_mobile: string;
      mobile_hash: Buffer;
      code_hash: Buffer;
      attempts: number;
      expires_at: Date;
      consumed_at: Date | null;
    }>`
      select normalized_mobile,mobile_hash,code_hash,attempts,expires_at,consumed_at
      from customer_otp_challenge where id=${challengeId} for update
    `.execute(tx)
  ).rows[0];
  if (!challenge || challenge.consumed_at || challenge.expires_at.getTime() <= Date.now())
    throw new DomainError('AuthenticationRequired');
  if (challenge.attempts >= 5) throw new DomainError('RateLimited');

  const candidate = hash(key, 'customer-otp-v1:' + challengeId, normalizedCode);
  if (!same(candidate, challenge.code_hash)) {
    await sql`
      update customer_otp_challenge set attempts=attempts+1 where id=${challengeId}
    `.execute(tx);
    return { ok: false, reason: 'invalid_code' };
  }

  let newlyRegistered = false;
  let principalId = (
    await sql<{ principal_id: string }>`
      select principal_id from customer_mobile_identity
      where mobile_hash=${challenge.mobile_hash}
    `.execute(tx)
  ).rows[0]?.principal_id;
  if (!principalId) {
    principalId = (
      await sql<{ principal_id: string }>`
        select principal_id from customer_profile
        where phone=${challenge.normalized_mobile}
      `.execute(tx)
    ).rows[0]?.principal_id;
    if (!principalId) {
      principalId = randomUUID();
      newlyRegistered = true;
      await sql`
        insert into identity_principal(id,realm,status)
        values(${principalId},'customer','active')
      `.execute(tx);
      await sql`
        insert into customer_profile(principal_id,phone)
        values(${principalId},${challenge.normalized_mobile})
      `.execute(tx);
    }
    await sql`
      insert into customer_mobile_identity(principal_id,normalized_mobile,mobile_hash)
      values(${principalId},${challenge.normalized_mobile},${challenge.mobile_hash})
    `.execute(tx);
  }
  const profile = (
    await sql<{ status: string; principal_status: string }>`
      select p.status,ip.status principal_status
      from customer_profile p join identity_principal ip on ip.id=p.principal_id
      where p.principal_id=${principalId} for update
    `.execute(tx)
  ).rows[0]!;
  if (profile.status !== 'active' || profile.principal_status !== 'active')
    throw new DomainError('PermissionDenied');

  await sql`
    update customer_otp_challenge set consumed_at=now() where id=${challengeId}
  `.execute(tx);
  const token = opaque();
  const tokenHash = hash(key, 'customer-session-v1', token);
  await sql`
    insert into customer_session(
      id,principal_id,token_hash,absolute_expires_at,idle_expires_at
    ) values(
      ${randomUUID()},${principalId},${tokenHash},
      now()+(${sessionAbsoluteDays}*interval '1 day'),
      now()+(${sessionIdleDays}*interval '1 day')
    )
  `.execute(tx);
  const row = await loadAccount(tx, principalId);
  await queueContactSync(tx, principalId);
  return { ok: true, account: row, token, newlyRegistered };
}

async function loadAccount(
  tx: TransactionContext,
  principalId: string,
): Promise<Schemas['CustomerAccountView']> {
  const row = (
    await sql<{
      principal_id: string;
      display_name: string | null;
      phone: string | null;
      email: string | null;
      marketing_consent: boolean;
    }>`
      select principal_id,display_name,phone,email,marketing_consent
      from customer_profile where principal_id=${principalId}
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
  return {
    customerId: row.principal_id,
    displayName: row.display_name,
    phone: row.phone,
    email: row.email,
    marketingConsent: row.marketing_consent,
  };
}

export async function authenticateSession(
  tx: TransactionContext,
  key: Buffer,
  cookie: string,
  publicOrigin: string,
): Promise<Schemas['CustomerAccountView'] | null> {
  const token = sessionTokenFromCookie(cookie, publicOrigin);
  if (!token) return null;
  const tokenHash = hash(key, 'customer-session-v1', token);
  const row = (
    await sql<SessionRow>`
      select s.id,s.principal_id,s.absolute_expires_at,s.idle_expires_at,
        p.display_name,p.phone,p.email,p.marketing_consent,p.status,
        ip.status principal_status
      from customer_session s
      join customer_profile p on p.principal_id=s.principal_id
      join identity_principal ip on ip.id=s.principal_id
      where s.token_hash=${tokenHash} and s.revoked_at is null
      for update of s
    `.execute(tx)
  ).rows[0];
  if (!row) return null;
  const now = Date.now();
  if (
    row.absolute_expires_at.getTime() <= now ||
    row.idle_expires_at.getTime() <= now ||
    row.status !== 'active' ||
    row.principal_status !== 'active'
  ) {
    await sql`update customer_session set revoked_at=coalesce(revoked_at,now()) where id=${row.id}`.execute(
      tx,
    );
    return null;
  }
  await sql`
    update customer_session
    set last_seen_at=now(),
      idle_expires_at=least(absolute_expires_at,now()+(${sessionIdleDays}*interval '1 day'))
    where id=${row.id}
  `.execute(tx);
  return accountView(row);
}

/** Read-only authorization for checkout result/payment reads; never trusts a supplied customer id. */
export async function readSessionPrincipal(
  tx: TransactionContext,
  key: Buffer,
  cookie: string,
  publicOrigin: string,
): Promise<string | null> {
  const token = sessionTokenFromCookie(cookie, publicOrigin);
  if (!token) return null;
  const tokenHash = hash(key, 'customer-session-v1', token);
  const result = await sql<{ principal_id: string }>`select s.principal_id from customer_session s
    join customer_profile p on p.principal_id=s.principal_id
    join identity_principal ip on ip.id=s.principal_id
    where s.token_hash=${tokenHash} and s.revoked_at is null
      and s.absolute_expires_at>transaction_timestamp() and s.idle_expires_at>transaction_timestamp()
      and p.status='active' and ip.status='active'`.execute(tx);
  return result.rows[0]?.principal_id ?? null;
}

export async function logoutSession(
  tx: TransactionContext,
  key: Buffer,
  cookie: string,
  publicOrigin: string,
): Promise<void> {
  const token = sessionTokenFromCookie(cookie, publicOrigin);
  if (!token) return;
  const tokenHash = hash(key, 'customer-session-v1', token);
  await sql`
    update customer_session set revoked_at=coalesce(revoked_at,now())
    where token_hash=${tokenHash}
  `.execute(tx);
}

export async function listSessions(
  tx: TransactionContext,
  key: Buffer,
  cookie: string,
  publicOrigin: string,
  customerId: string,
): Promise<Schemas['CustomerSessionPage']> {
  const token = sessionTokenFromCookie(cookie, publicOrigin);
  if (!token) throw new DomainError('AuthenticationRequired');
  const currentHash = hash(key, 'customer-session-v1', token);
  const rows = (
    await sql<{
      id: string;
      token_hash: Buffer;
      issued_at: Date;
      last_seen_at: Date;
      absolute_expires_at: Date;
      idle_expires_at: Date;
    }>`
      select id,token_hash,issued_at,last_seen_at,absolute_expires_at,idle_expires_at
      from customer_session
      where principal_id=${customerId}
        and revoked_at is null
        and absolute_expires_at>now()
        and idle_expires_at>now()
      order by last_seen_at desc,id desc
      limit 100
    `.execute(tx)
  ).rows;
  return {
    items: rows.map((row) => ({
      id: row.id,
      current: same(row.token_hash, currentHash),
      issuedAt: row.issued_at.toISOString(),
      lastSeenAt: row.last_seen_at.toISOString(),
      absoluteExpiresAt: row.absolute_expires_at.toISOString(),
      idleExpiresAt: row.idle_expires_at.toISOString(),
    })),
  };
}

export async function revokeSession(
  tx: TransactionContext,
  key: Buffer,
  cookie: string,
  publicOrigin: string,
  customerId: string,
  id: string,
): Promise<Schemas['CustomerMutationAck']> {
  const token = sessionTokenFromCookie(cookie, publicOrigin);
  if (!token) throw new DomainError('AuthenticationRequired');
  const currentHash = hash(key, 'customer-session-v1', token);
  const row = (
    await sql<{ token_hash: Buffer; revoked_at: Date | null }>`
      select token_hash,revoked_at from customer_session
      where id=${id} and principal_id=${customerId}
      for update
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
  if (same(row.token_hash, currentHash))
    throw new DomainError('Conflict', { reasonCode: 'CurrentSessionUseLogout' });
  if (row.revoked_at === null)
    await sql`
      update customer_session set revoked_at=now()
      where id=${id} and principal_id=${customerId} and revoked_at is null
    `.execute(tx);
  return { ok: true };
}

export async function updateAccount(
  tx: TransactionContext,
  customerId: string,
  input: Schemas['CustomerAccountPatch'],
): Promise<Schemas['CustomerAccountView']> {
  const name = input.displayName?.trim() || null;
  const email = input.email?.trim().toLowerCase() || null;
  if (name && name.length > 300) throw new DomainError('ValidationError');
  if (email && (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    throw new DomainError('ValidationError');
  await sql`
    update customer_profile
    set display_name=${name},email=${email},marketing_consent=${input.marketingConsent},
      version=version+1,updated_at=now()
    where principal_id=${customerId}
  `.execute(tx);
  await queueContactSync(tx, customerId);
  return loadAccount(tx, customerId);
}

type AddressRow = {
  province_id: string | null;
  city_id: string | null;
  id: string;
  version: string;
  label: string | null;
  recipient_name: string;
  recipient_phone: string;
  province: string;
  city: string;
  address_line1: string;
  address_line2: string | null;
  postal_code: string | null;
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
};

function addressCoordinates(latitude: number | null, longitude: number | null) {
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

function addressView(row: AddressRow): Schemas['CustomerAddressView'] {
  return {
    id: row.id,
    version: String(row.version),
    label: row.label,
    recipientName: row.recipient_name,
    recipientPhone: row.recipient_phone,
    provinceId: row.province_id,
    cityId: row.city_id,
    province: row.province,
    city: row.city,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    postalCode: row.postal_code,
    latitude: row.latitude,
    longitude: row.longitude,
    isDefault: row.is_default,
  };
}

export async function listAddresses(tx: TransactionContext, customerId: string) {
  const rows = (
    await sql<AddressRow>`
      select id,version::text,label,recipient_name,recipient_phone,province,city,province_id,city_id,
        address_line1,address_line2,postal_code,latitude,longitude,is_default
      from customer_address
      where customer_id=${customerId} and archived_at is null
      order by is_default desc,created_at desc,id desc
    `.execute(tx)
  ).rows;
  return { items: rows.map(addressView) };
}

export async function createAddress(
  tx: TransactionContext,
  customerId: string,
  input: Schemas['CustomerAddressWrite'],
): Promise<Schemas['CustomerAddressView']> {
  const phone = normalizeIranMobile(input.recipientPhone);
  const location = await geo.resolveLocation(tx, input.provinceId, input.cityId);
  const coordinates = addressCoordinates(input.latitude, input.longitude);
  if (input.isDefault)
    await sql`update customer_address set is_default=false,version=version+1,updated_at=now()
      where customer_id=${customerId} and archived_at is null and is_default`.execute(tx);
  const id = randomUUID();
  const row = (
    await sql<AddressRow>`
      insert into customer_address(
        id,customer_id,label,recipient_name,recipient_phone,province,city,province_id,city_id,
        address_line1,address_line2,postal_code,latitude,longitude,is_default
      ) values(
        ${id},${customerId},${input.label ?? null},${input.recipientName.trim()},${phone},
        ${location.provinceName},${location.cityName},${location.provinceId},${location.cityId},${input.addressLine1.trim()},
        ${input.addressLine2?.trim() || null},${input.postalCode?.trim() || null},
        ${coordinates.latitude},${coordinates.longitude},${input.isDefault}
      )
      returning id,version::text,label,recipient_name,recipient_phone,province,city,province_id,city_id,
        address_line1,address_line2,postal_code,latitude,longitude,is_default
    `.execute(tx)
  ).rows[0]!;
  return addressView(row);
}

export async function updateAddress(
  tx: TransactionContext,
  customerId: string,
  id: string,
  expected: string | undefined,
  input: Schemas['CustomerAddressWrite'],
): Promise<Schemas['CustomerAddressView']> {
  const current = (
    await sql<{ version: string }>`
      select version::text from customer_address
      where id=${id} and customer_id=${customerId} and archived_at is null for update
    `.execute(tx)
  ).rows[0];
  if (!current) throw new DomainError('ResourceNotFound');
  requireVersion(current.version, expected);
  if (input.isDefault)
    await sql`update customer_address set is_default=false,version=version+1,updated_at=now()
      where customer_id=${customerId} and id<>${id} and archived_at is null and is_default`.execute(
      tx,
    );
  const phone = normalizeIranMobile(input.recipientPhone);
  const location = await geo.resolveLocation(tx, input.provinceId, input.cityId);
  const coordinates = addressCoordinates(input.latitude, input.longitude);
  const row = (
    await sql<AddressRow>`
      update customer_address set label=${input.label ?? null},
        recipient_name=${input.recipientName.trim()},recipient_phone=${phone},
        province=${location.provinceName},city=${location.cityName},
        province_id=${location.provinceId},city_id=${location.cityId},
        address_line1=${input.addressLine1.trim()},address_line2=${input.addressLine2?.trim() || null},
        postal_code=${input.postalCode?.trim() || null},latitude=${coordinates.latitude},
        longitude=${coordinates.longitude},is_default=${input.isDefault},version=version+1,updated_at=now()
      where id=${id}
      returning id,version::text,label,recipient_name,recipient_phone,province,city,province_id,city_id,
        address_line1,address_line2,postal_code,latitude,longitude,is_default
    `.execute(tx)
  ).rows[0]!;
  return addressView(row);
}

export async function archiveAddress(
  tx: TransactionContext,
  customerId: string,
  id: string,
  expected: string | undefined,
): Promise<{ ok: true }> {
  const current = (
    await sql<{ version: string }>`
      select version::text from customer_address
      where id=${id} and customer_id=${customerId} and archived_at is null for update
    `.execute(tx)
  ).rows[0];
  if (!current) throw new DomainError('ResourceNotFound');
  requireVersion(current.version, expected);
  await sql`
    update customer_address set archived_at=now(),is_default=false,version=version+1,updated_at=now()
    where id=${id}
  `.execute(tx);
  return { ok: true };
}

export type CustomerOrderReorderLine = {
  skuId: string;
  title: string;
  quantity: number;
};

export async function orderReorderLines(
  tx: TransactionContext,
  customerId: string,
  orderId: string,
): Promise<CustomerOrderReorderLine[]> {
  const owned = (
    await sql<{ id: string }>`
      select id from commerce_order where id=${orderId} and customer_id=${customerId}
    `.execute(tx)
  ).rows[0];
  if (!owned) throw new DomainError('ResourceNotFound');
  const rows = (
    await sql<{ sku_id: string; title: string; quantity: number }>`
      select sku_id,title,quantity
      from commerce_order_line
      where order_id=${orderId}
      order by position asc,id asc
    `.execute(tx)
  ).rows;
  return rows.map((row) => {
    if (!Number.isSafeInteger(row.quantity) || row.quantity < 1 || row.quantity > 999)
      throw new Error('Unsafe historical order quantity');
    return { skuId: row.sku_id, title: row.title, quantity: row.quantity };
  });
}

export async function accountOrders(
  tx: TransactionContext,
  customerId: string,
): Promise<Schemas['CustomerAccountOrderPage']> {
  const rows = (
    await sql<{
      id: string;
      checkout_attempt_id: string | null;
      shipping_method_code: string | null;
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
    }>`
      select o.checkout_attempt_id,o.shipping_method_code,o.id,o.order_number,o.status,o.payment_status,o.total_irr::text,o.created_at,
        s.status shipment_status,o.shipping_method_name,s.tracking_code,
        o.shipping_eta_min_days,o.shipping_eta_max_days,s.shipped_at,s.delivered_at
      from commerce_order o
      left join shipment s on s.order_id=o.id
      where o.customer_id=${customerId}
      order by o.created_at desc,o.id desc limit 100
    `.execute(tx)
  ).rows;
  return {
    items: rows.map((row) => ({
      id: row.id,
      checkoutId: row.checkout_attempt_id,
      shippingMethodCode: row.shipping_method_code,
      orderNumber: row.order_number,
      status: row.status,
      paymentStatus: row.payment_status,
      totalIrr: String(row.total_irr),
      createdAt: row.created_at.toISOString(),
      shipmentStatus: row.shipment_status,
      shippingMethodName: row.shipping_method_name,
      trackingCode: row.tracking_code,
      shippingEtaMinDays: row.shipping_eta_min_days,
      shippingEtaMaxDays: row.shipping_eta_max_days,
      shippedAt: row.shipped_at?.toISOString() ?? null,
      deliveredAt: row.delivered_at?.toISOString() ?? null,
    })),
  };
}
