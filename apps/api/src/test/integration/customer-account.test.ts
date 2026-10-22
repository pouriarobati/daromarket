import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { initializeTelemetry } from '../../foundation/telemetry.js';
import { writeTransaction } from '../../foundation/transaction.js';
import {
  dispatchDirectoryContacts,
  type ContactDirectory,
} from '../../modules/customer/niksms-directory.js';
import {
  createOtpChallenge,
  verifyOtpChallenge,
  authenticateSession,
  readSessionPrincipal,
  sessionCookie,
  updateAccount,
  createAddress,
  updateAddress,
  listAddresses,
  archiveAddress,
  accountOrders,
  listSessions,
  revokeSession,
} from '../../modules/customer-auth/application.js';

await test('customer OTP session, profile and addresses', { timeout: 20000 }, async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const security = loadSecurityConfig();
  const db = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  const mobile = '0912' + String(randomInt(1_000_000, 9_999_999));
  const persian = (value: string) =>
    value.replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]!);
  const arabicIndic = (value: string) =>
    value.replace(/[0-9]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]!);
  try {
    const issued = await writeTransaction(db.db, (tx) =>
      createOtpChallenge(tx, security.key, '+۹۸' + persian(mobile.slice(1))),
    );
    assert.equal(issued.view.developmentCode, null);
    assert.match(issued.code, /^[0-9]{6}$/);

    const stored = (
      await sql<{ code_hash: Buffer }>`
        select code_hash from customer_otp_challenge where id=${issued.view.challengeId}
      `.execute(db.db)
    ).rows[0]!;
    assert.notEqual(stored.code_hash.toString('utf8'), issued.code);

    const bad = await writeTransaction(db.db, (tx) =>
      verifyOtpChallenge(tx, security.key, issued.view.challengeId, '000000'),
    );
    assert.equal(bad.ok, false);
    const attempts = (
      await sql<{ attempts: number }>`
        select attempts from customer_otp_challenge where id=${issued.view.challengeId}
      `.execute(db.db)
    ).rows[0]!.attempts;
    assert.equal(attempts, 1);

    const verified = await writeTransaction(db.db, (tx) =>
      verifyOtpChallenge(tx, security.key, issued.view.challengeId, persian(issued.code)),
    );
    assert.equal(verified.ok, true);
    if (!verified.ok) throw new Error('OTP verification did not succeed');

    // A customer with no profile name or marketing opt-in still enters the directory.
    const queued = (
      await sql<{ state: string }>`
        select state from niksms_contact_sync where customer_id=${verified.account.customerId}
      `.execute(db.db)
    ).rows[0];
    assert.equal(queued?.state, 'pending');
    const members: { mobile: string; fullName?: string | null }[] = [];
    const directory: ContactDirectory = {
      listGroups: () => Promise.resolve([{ id: 77, name: 'دارومارکت' }]),
      listMembers: () => Promise.resolve(members),
      createMember: (_groupId, member) => {
        members.push(member);
        return Promise.resolve();
      },
    };
    await sql`
      update niksms_contact_sync set next_attempt_at=now()-interval '1 day'
      where customer_id=${verified.account.customerId}
    `.execute(db.db);
    // Local guard must leave other queued customers untouched.
    assert.equal(await dispatchDirectoryContacts(db.db, directory, 25, '09129999999'), 0);
    assert.equal(members.length, 0);
    assert.equal(
      (
        await sql<{ state: string }>`
          select state from niksms_contact_sync where customer_id=${verified.account.customerId}
        `.execute(db.db)
      ).rows[0]?.state,
      'pending',
    );
    await dispatchDirectoryContacts(db.db, directory, 25, mobile);
    assert.deepEqual(
      members.filter((member) => member.mobile === mobile),
      [{ mobile }],
    );
    assert.equal(
      (
        await sql<{ state: string }>`
          select state from niksms_contact_sync where customer_id=${verified.account.customerId}
        `.execute(db.db)
      ).rows[0]?.state,
      'synced',
    );

    const cookie = sessionCookie(verified.token, security.publicOrigin);
    const authenticated = await writeTransaction(db.db, (tx) =>
      authenticateSession(tx, security.key, cookie, security.publicOrigin),
    );
    assert.equal(authenticated?.phone, mobile);
    assert.equal(
      await writeTransaction(db.db, (tx) =>
        readSessionPrincipal(tx, security.key, cookie, security.publicOrigin),
      ),
      verified.account.customerId,
    );
    assert.equal(
      await writeTransaction(db.db, (tx) =>
        readSessionPrincipal(tx, security.key, '', security.publicOrigin),
      ),
      null,
    );

    const initialSessions = await writeTransaction(db.db, (tx) =>
      listSessions(tx, security.key, cookie, security.publicOrigin, verified.account.customerId),
    );
    assert.equal(initialSessions.items.length, 1);
    assert.equal(initialSessions.items[0]?.current, true);

    const otherSessionId = randomUUID();
    await sql`
      insert into customer_session(
        id,principal_id,token_hash,issued_at,absolute_expires_at,idle_expires_at,last_seen_at
      ) values(
        ${otherSessionId},${verified.account.customerId},${randomBytes(32)},
        now()-interval '5 minutes',now()+interval '30 days',
        now()+interval '7 days',now()-interval '1 minute'
      )
    `.execute(db.db);
    const sessions = await writeTransaction(db.db, (tx) =>
      listSessions(tx, security.key, cookie, security.publicOrigin, verified.account.customerId),
    );
    assert.equal(sessions.items.length, 2);
    assert.equal(sessions.items.filter((item) => item.current).length, 1);
    assert.equal(
      sessions.items.some((item) => item.id === otherSessionId && !item.current),
      true,
    );

    assert.deepEqual(
      await writeTransaction(db.db, (tx) =>
        revokeSession(
          tx,
          security.key,
          cookie,
          security.publicOrigin,
          verified.account.customerId,
          otherSessionId,
        ),
      ),
      { ok: true },
    );
    const afterRevoke = await writeTransaction(db.db, (tx) =>
      listSessions(tx, security.key, cookie, security.publicOrigin, verified.account.customerId),
    );
    assert.equal(afterRevoke.items.length, 1);
    assert.equal(afterRevoke.items[0]?.current, true);

    const profile = await writeTransaction(db.db, (tx) =>
      updateAccount(tx, verified.account.customerId, {
        displayName: 'Customer Integration',
        email: 'customer-' + mobile + '@example.test',
        marketingConsent: true,
      }),
    );
    assert.equal(profile.displayName, 'Customer Integration');
    assert.equal(profile.marketingConsent, true);
    assert.equal(
      (
        await sql<{ state: string }>`
          select state from niksms_contact_sync where customer_id=${verified.account.customerId}
        `.execute(db.db)
      ).rows[0]?.state,
      'pending',
    );
    await sql`
      update niksms_contact_sync set next_attempt_at=now()-interval '1 day'
      where customer_id=${verified.account.customerId}
    `.execute(db.db);
    await dispatchDirectoryContacts(db.db, directory, 25);
    assert.equal(
      members.filter((member) => member.mobile === mobile).length,
      1,
      'profile updates must not create duplicate phonebook contacts',
    );

    const created = await writeTransaction(db.db, (tx) =>
      createAddress(tx, verified.account.customerId, {
        label: 'خانه',
        recipientName: 'مشتری تست',
        recipientPhone: arabicIndic(mobile),
        provinceId: '123',
        cityId: '1230001001576',
        addressLine1: 'خیابان تست',
        addressLine2: null,
        postalCode: '1234567890',
        latitude: null,
        longitude: null,
        isDefault: true,
      }),
    );
    assert.equal(created.isDefault, true);
    assert.equal(created.provinceId, '123');
    assert.equal(created.cityId, '1230001001576');
    assert.equal(created.recipientPhone, mobile);
    assert.equal(created.province, 'تهران');
    assert.equal(created.city, 'تهران');

    const updated = await writeTransaction(db.db, (tx) =>
      updateAddress(tx, verified.account.customerId, created.id, created.version, {
        ...created,
        provinceId: '123',
        cityId: '1230001001576',
        label: 'آدرس اصلی',
      }),
    );
    assert.equal(updated.label, 'آدرس اصلی');
    assert.equal(updated.cityId, created.cityId);
    assert.equal(
      (await writeTransaction(db.db, (tx) => listAddresses(tx, verified.account.customerId))).items
        .length,
      1,
    );

    assert.deepEqual(
      await writeTransaction(db.db, (tx) => accountOrders(tx, verified.account.customerId)),
      { items: [] },
    );

    await writeTransaction(db.db, (tx) =>
      archiveAddress(tx, verified.account.customerId, updated.id, updated.version),
    );
    assert.equal(
      (await writeTransaction(db.db, (tx) => listAddresses(tx, verified.account.customerId))).items
        .length,
      0,
    );
    await sql`update customer_session set revoked_at=now() where principal_id=${verified.account.customerId}`.execute(
      db.db,
    );
    assert.equal(
      await writeTransaction(db.db, (tx) =>
        readSessionPrincipal(tx, security.key, cookie, security.publicOrigin),
      ),
      null,
    );
  } finally {
    await db.close();
  }
});

await test(
  'customer OTP HTTP route enforces dedicated network throttling',
  { timeout: 20000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const security = loadSecurityConfig();
    const telemetry = initializeTelemetry(config, 'api');
    const cleanupDb = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const { createHttpApp } = await import('../../http/app.js');
    const service = await createHttpApp(
      { ...config, trustedProxies: ['127.0.0.1/32'] },
      telemetry,
      {
        security,
        logger: createLogger(config, 'api', () => {}),
      },
    );
    const marker = String(randomInt(100, 900));
    const mobilePrefix = '0912' + marker;
    try {
      await sql`
      delete from identity_rate_limit
      where scope_code in ('customer.otp.request.network','customer.otp.request.global')
    `.execute(cleanupDb.db);
      for (let index = 0; index <= 20; index += 1) {
        const mobile = mobilePrefix + String(index).padStart(4, '0');
        const response = await service.app.inject({
          method: 'POST',
          remoteAddress: '127.0.0.1',
          url: '/api/v1/storefront/auth/otp/request',
          headers: {
            'x-forwarded-for': '192.0.2.10',
            origin: security.publicOrigin,
            'content-type': 'application/json',
            'idempotency-key': 'otp-rate-limit-integration-' + String(index).padStart(3, '0'),
          },
          payload: { mobile },
        });
        assert.equal(response.statusCode, index < 20 ? 201 : 429);
      }
      const otherClient = await service.app.inject({
        method: 'POST',
        remoteAddress: '127.0.0.1',
        url: '/api/v1/storefront/auth/otp/request',
        headers: {
          origin: security.publicOrigin,
          'content-type': 'application/json',
          'x-forwarded-for': '192.0.2.11',
          'idempotency-key': 'otp-rate-limit-integration-other-client',
        },
        payload: { mobile: mobilePrefix + '0099' },
      });
      assert.equal(
        otherClient.statusCode,
        201,
        'separate clients retain separate OTP network budgets',
      );
    } finally {
      await sql`
      delete from customer_otp_challenge where normalized_mobile like ${mobilePrefix + '%'}
    `.execute(cleanupDb.db);
      await sql`
      delete from identity_rate_limit
      where scope_code in ('customer.otp.request.network','customer.otp.request.global')
    `.execute(cleanupDb.db);
      await service.close();
      await telemetry.shutdown();
      await cleanupDb.close();
    }
  },
);

await test('concurrent OTP issuance admits one challenge per mobile cooldown', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const security = loadSecurityConfig();
  const database = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  const mobile = '0913' + String(randomInt(1_000_000, 9_999_999));
  try {
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        writeTransaction(database.db, (tx) => createOtpChallenge(tx, security.key, mobile)),
      ),
    );
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    for (const result of results)
      if (result.status === 'rejected') {
        assert.ok(result.reason instanceof DomainError);
        assert.equal(result.reason.code, 'RateLimited');
      }
    const count = await sql<{
      count: string;
    }>`select count(*)::text count from customer_otp_challenge where normalized_mobile=${mobile}`.execute(
      database.db,
    );
    assert.equal(count.rows[0]?.count, '1');
  } finally {
    await sql`delete from customer_otp_challenge where normalized_mobile=${mobile}`.execute(
      database.db,
    );
    await database.close();
  }
});
